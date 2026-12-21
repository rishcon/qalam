import { describe, expect, test } from 'vitest';
import { Editor } from '@tiptap/react';
import { createManuscriptSchemaExtensions, findTextRanges, sanitizeRichHtml } from './richText';

describe('sanitizeRichHtml', () => {
  test('removes scripts and event handlers', () => {
    const out = sanitizeRichHtml('<p onclick="alert(1)">Текст<script>alert(2)</script></p><img src="x" onerror="alert(3)">');
    expect(out).not.toMatch(/script|onclick|onerror|alert/);
    expect(out).toContain('Текст');
  });

  test('keeps manuscript formatting', () => {
    const html = '<h2>Заголовок</h2><p><strong>Жирный</strong> и <em>курсив</em></p><blockquote><p>Цитата</p></blockquote><hr>';
    const out = sanitizeRichHtml(html);
    expect(out).toContain('<h2>Заголовок</h2>');
    expect(out).toContain('<strong>Жирный</strong>');
    expect(out).toContain('<em>курсив</em>');
    expect(out).toContain('<blockquote>');
    expect(out).toContain('<hr>');
  });

  test('drops javascript: links', () => {
    const out = sanitizeRichHtml('<p><a href="javascript:alert(1)">ссылка</a></p>');
    expect(out).not.toContain('javascript:');
    expect(out).toContain('ссылка');
  });

  test('returns an empty paragraph for empty input', () => {
    expect(sanitizeRichHtml('')).toBe('<p></p>');
    expect(sanitizeRichHtml(null)).toBe('<p></p>');
  });
});

describe('findTextRanges', () => {
  const makeEditor = (content: string) =>
    new Editor({ extensions: createManuscriptSchemaExtensions(), content });

  test('finds matches across differently formatted text nodes', () => {
    const editor = makeEditor('<p>Старый <strong>маяк</strong> у моря. Маяк молчал.</p>');
    const ranges = findTextRanges(editor.state.doc, 'маяк');
    expect(ranges).toHaveLength(2);
    expect(editor.state.doc.textBetween(ranges[0].from, ranges[0].to)).toBe('маяк');
    expect(editor.state.doc.textBetween(ranges[1].from, ranges[1].to)).toBe('Маяк');
    editor.destroy();
  });

  test('respects case sensitivity', () => {
    const editor = makeEditor('<p>Маяк и маяк</p>');
    expect(findTextRanges(editor.state.doc, 'Маяк', { caseSensitive: true })).toHaveLength(1);
    editor.destroy();
  });

  test('matches a phrase spanning marks', () => {
    const editor = makeEditor('<p>Это <em>очень</em> важно</p>');
    const ranges = findTextRanges(editor.state.doc, 'это очень важно');
    expect(ranges).toHaveLength(1);
    editor.destroy();
  });

  test('does not match across paragraphs', () => {
    const editor = makeEditor('<p>конец</p><p>начало</p>');
    expect(findTextRanges(editor.state.doc, 'конецначало')).toHaveLength(0);
    editor.destroy();
  });
});
