import { describe, expect, test } from 'vitest';
import { Editor } from '@tiptap/react';
import { createManuscriptSchemaExtensions } from '../../utils/richText';
import {
  SearchExtension,
  getSearchState,
  goToMatch,
  replaceAllMatches,
  replaceCurrentMatch,
  setSearchQuery,
} from './searchExtension';

const makeEditor = (content: string) =>
  new Editor({ extensions: [...createManuscriptSchemaExtensions(), SearchExtension], content });

describe('search & replace extension', () => {
  test('replace all keeps markup intact and is a single undo step', () => {
    const editor = makeEditor('<p class="x">Анна <strong>Анна</strong> анна</p><p>Без совпадений</p>');
    setSearchQuery(editor, 'анна');
    expect(getSearchState(editor)?.results).toHaveLength(3);

    const count = replaceAllMatches(editor, 'Мария');
    expect(count).toBe(3);
    expect(editor.getHTML()).toBe('<p>Мария <strong>Мария</strong> Мария</p><p>Без совпадений</p>');
    expect(getSearchState(editor)?.results).toHaveLength(0);

    editor.commands.undo();
    expect(editor.getText()).toContain('Анна Анна анна');
    editor.destroy();
  });

  test('does not touch tag or attribute names', () => {
    const editor = makeEditor('<p>strong <strong>p</strong></p>');
    setSearchQuery(editor, 'strong');
    replaceAllMatches(editor, 'X');
    expect(editor.getHTML()).toBe('<p>X <strong>p</strong></p>');
    editor.destroy();
  });

  test('navigates and replaces the current match only', () => {
    const editor = makeEditor('<p>один два один три один</p>');
    setSearchQuery(editor, 'один');
    goToMatch(editor, 1);
    expect(getSearchState(editor)?.current).toBe(1);
    replaceCurrentMatch(editor, '1');
    expect(editor.getText()).toBe('один два 1 три один');
    expect(getSearchState(editor)?.results).toHaveLength(2);
    goToMatch(editor, -1); // wraps around to the last match
    expect(getSearchState(editor)?.current).toBe(1);
    editor.destroy();
  });
});
