import { generateHTML, generateJSON, type Extensions } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Image from '@tiptap/extension-image';
import Highlight from '@tiptap/extension-highlight';
import type { Node as PMNode } from '@tiptap/pm/model';

/**
 * Schema-level extensions shared by the manuscript editor, the reading mode,
 * import sanitizing and export. Anything that is not representable in this
 * schema (scripts, event handlers, unknown tags) is dropped on parse.
 */
export function createManuscriptSchemaExtensions(): Extensions {
  return [
    StarterKit.configure({
      heading: { levels: [1, 2, 3] },
      link: { openOnClick: false, autolink: true },
    }),
    Image.configure({ inline: false, allowBase64: true }),
    Highlight.configure({ multicolor: false }),
  ];
}

let cachedExtensions: Extensions | null = null;
function schemaExtensions(): Extensions {
  if (!cachedExtensions) cachedExtensions = createManuscriptSchemaExtensions();
  return cachedExtensions;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Normalizes untrusted HTML through the editor schema. Returns safe HTML
 * containing only known nodes and marks. Falls back to escaped plain text.
 */
export function sanitizeRichHtml(html: string | null | undefined): string {
  if (!html || !html.trim()) return '<p></p>';
  try {
    const ext = schemaExtensions();
    return generateHTML(generateJSON(html, ext), ext);
  } catch {
    const plain = html.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
    return `<p>${escapeHtml(plain)}</p>`;
  }
}

export interface TextRange {
  from: number;
  to: number;
}

/**
 * Finds all occurrences of `query` in the document text. Matches are searched
 * inside each textblock (paragraph, heading…), so a match can span several
 * text nodes with different marks but never crosses a block boundary.
 * Returned positions are ProseMirror document positions.
 */
export function findTextRanges(
  doc: PMNode,
  query: string,
  options: { caseSensitive?: boolean } = {}
): TextRange[] {
  if (!query) return [];
  const needle = options.caseSensitive ? query : query.toLocaleLowerCase('ru-RU');
  const results: TextRange[] = [];

  doc.descendants((node, pos) => {
    if (!node.isTextblock) return true;

    // Build the block text and a map from text offset to document position.
    let text = '';
    const positions: number[] = [];
    node.forEach((child, offset) => {
      if (child.isText && child.text) {
        const start = pos + 1 + offset;
        for (let i = 0; i < child.text.length; i++) positions.push(start + i);
        text += child.text;
      } else {
        // Non-text inline node (image, hard break): acts as a separator.
        positions.push(pos + 1 + offset);
        text += '\uFFFC';
      }
    });

    const haystack = options.caseSensitive ? text : text.toLocaleLowerCase('ru-RU');
    let idx = haystack.indexOf(needle);
    while (idx !== -1) {
      const from = positions[idx];
      const to = positions[idx + needle.length - 1] + 1;
      results.push({ from, to });
      idx = haystack.indexOf(needle, idx + needle.length);
    }
    return false;
  });

  return results;
}

/** Normalizes whitespace for tolerant comparisons of user-visible text. */
export function normalizeForMatch(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}
