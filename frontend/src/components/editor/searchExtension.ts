import { Extension, type Editor } from '@tiptap/react';
import { Plugin, PluginKey, TextSelection, type EditorState, type Transaction } from '@tiptap/pm/state';
import { Decoration, DecorationSet } from '@tiptap/pm/view';
import type { Node as PMNode } from '@tiptap/pm/model';
import { findTextRanges, type TextRange } from '../../utils/richText';

/**
 * In-document find & replace for the manuscript editor.
 *
 * Works on ProseMirror text, never on serialized HTML, so markup can't be
 * corrupted. "Replace all" is applied as a single transaction, which means
 * one Cmd/Ctrl+Z undoes it entirely.
 */

export interface SearchPluginState {
  query: string;
  caseSensitive: boolean;
  results: TextRange[];
  current: number;
  decorations: DecorationSet;
}

interface SearchMeta {
  query?: string;
  caseSensitive?: boolean;
  current?: number;
}

export const searchPluginKey = new PluginKey<SearchPluginState>('qalamSearch');

function buildDecorations(doc: PMNode, results: TextRange[], current: number): DecorationSet {
  if (results.length === 0) return DecorationSet.empty;
  return DecorationSet.create(
    doc,
    results.map((r, i) =>
      Decoration.inline(r.from, r.to, {
        class: i === current ? 'q-search-match q-search-match-current' : 'q-search-match',
      })
    )
  );
}

function compute(doc: PMNode, query: string, caseSensitive: boolean, current: number): SearchPluginState {
  const results = query ? findTextRanges(doc, query, { caseSensitive }) : [];
  const clamped = results.length === 0 ? 0 : Math.min(Math.max(current, 0), results.length - 1);
  return {
    query,
    caseSensitive,
    results,
    current: clamped,
    decorations: buildDecorations(doc, results, clamped),
  };
}

export const SearchExtension = Extension.create({
  name: 'qalamSearch',

  addProseMirrorPlugins() {
    return [
      new Plugin<SearchPluginState>({
        key: searchPluginKey,
        state: {
          init: () => ({
            query: '',
            caseSensitive: false,
            results: [],
            current: 0,
            decorations: DecorationSet.empty,
          }),
          apply(tr: Transaction, prev: SearchPluginState, _old: EditorState, next: EditorState) {
            const meta = tr.getMeta(searchPluginKey) as SearchMeta | undefined;
            if (meta) {
              return compute(
                next.doc,
                meta.query ?? prev.query,
                meta.caseSensitive ?? prev.caseSensitive,
                meta.current ?? prev.current
              );
            }
            if (tr.docChanged && prev.query) {
              return compute(next.doc, prev.query, prev.caseSensitive, prev.current);
            }
            return prev;
          },
        },
        props: {
          decorations(state) {
            return searchPluginKey.getState(state)?.decorations ?? DecorationSet.empty;
          },
        },
      }),
    ];
  },
});

export function getSearchState(editor: Editor | null): SearchPluginState | undefined {
  if (!editor || editor.isDestroyed) return undefined;
  return searchPluginKey.getState(editor.state);
}

export function setSearchQuery(editor: Editor, query: string, caseSensitive = false): void {
  editor.view.dispatch(editor.state.tr.setMeta(searchPluginKey, { query, caseSensitive, current: 0 }));
}

export function goToMatch(editor: Editor, index: number): void {
  const st = getSearchState(editor);
  if (!st || st.results.length === 0) return;
  const n = st.results.length;
  const i = ((index % n) + n) % n;
  const r = st.results[i];
  const tr = editor.state.tr
    .setMeta(searchPluginKey, { current: i })
    .setSelection(TextSelection.create(editor.state.doc, r.from, r.to))
    .scrollIntoView();
  editor.view.dispatch(tr);
}

export function replaceCurrentMatch(editor: Editor, replacement: string): boolean {
  const st = getSearchState(editor);
  if (!st || st.results.length === 0) return false;
  const r = st.results[st.current];
  editor.view.dispatch(editor.state.tr.insertText(replacement, r.from, r.to));
  return true;
}

export function replaceAllMatches(editor: Editor, replacement: string): number {
  const st = getSearchState(editor);
  if (!st || st.results.length === 0) return 0;
  const tr = editor.state.tr;
  // Apply from the end so earlier positions stay valid.
  for (let i = st.results.length - 1; i >= 0; i--) {
    const r = st.results[i];
    tr.insertText(replacement, r.from, r.to);
  }
  editor.view.dispatch(tr);
  return st.results.length;
}
