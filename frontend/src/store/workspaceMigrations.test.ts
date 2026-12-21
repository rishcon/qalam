import { describe, expect, test } from 'vitest';
import { DEFAULT_SETTINGS } from '../data/demoBook';
import { migrateWorkspace, safeImageUrl, validateImportedWorkspace } from './workspaceMigrations';
import type { QalamPersistedState } from '../types/qalam';

describe('safeImageUrl', () => {
  test('allows images and rejects scripts', () => {
    expect(safeImageUrl('data:image/png;base64,AAAA')).toBe('data:image/png;base64,AAAA');
    expect(safeImageUrl('https://example.com/a.jpg')).toBe('https://example.com/a.jpg');
    expect(safeImageUrl('/uploads/a.jpg')).toBe('/uploads/a.jpg');
    expect(safeImageUrl('javascript:alert(1)')).toBeUndefined();
    expect(safeImageUrl('data:text/html;base64,AAAA')).toBeUndefined();
    expect(safeImageUrl('//evil.example/a.jpg')).toBeUndefined();
  });
});

describe('validateImportedWorkspace', () => {
  test('rejects non-Qalam files', () => {
    expect(validateImportedWorkspace({ foo: 1 }, DEFAULT_SETTINGS, {}).ok).toBe(false);
    expect(validateImportedWorkspace([], DEFAULT_SETTINGS, {}).ok).toBe(false);
  });

  test('rejects books without ids or duplicate ids', () => {
    expect(validateImportedWorkspace({ books: [{ title: 'x', chapters: [] }] }, DEFAULT_SETTINGS, {}).ok).toBe(false);
    const dup = { books: [{ id: 'a', chapters: [] }, { id: 'a', chapters: [] }] };
    expect(validateImportedWorkspace(dup, DEFAULT_SETTINGS, {}).ok).toBe(false);
  });

  test('sanitizes chapter content and fills defaults', () => {
    const res = validateImportedWorkspace(
      {
        books: [
          {
            id: 'b1',
            title: 'Книга',
            cover: { kind: 'image', url: 'javascript:alert(1)' },
            chapters: [{ id: 'c1', title: 'Глава', content: '<p>Слово<script>x()</script> два</p>' }],
          },
        ],
      },
      DEFAULT_SETTINGS,
      {}
    );
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    const book = res.state.books[0];
    expect(book.chapters[0].content).not.toContain('script');
    expect(book.chapters[0].wordCount).toBe(2);
    expect(book.cover).toEqual({ kind: 'typographic', palette: 'slate' });
    expect(book.characters).toEqual([]);
    expect(book.worldCategories.length).toBeGreaterThan(0);
  });
});

describe('migrateWorkspace', () => {
  test('upgrades v1 data and keeps content', () => {
    const v1 = {
      version: 1,
      hasInitialized: true,
      books: [{ id: 'b', title: 'T', chapters: [{ id: 'c', title: 'Г', content: '<p>текст</p>', order: 0, wordCount: 1, versions: [] }] }],
      writingLogs: { '2026-01-01': { date: '2026-01-01', wordsWritten: 10, minutesSpent: 5 }, junk: 1 },
      settings: { theme: 'dark' },
    } as unknown as QalamPersistedState;
    const out = migrateWorkspace(v1);
    expect(out.version).toBe(2);
    expect(out.books[0].chapters[0].content).toBe('<p>текст</p>');
    expect(out.settings.theme).toBe('dark');
    expect(out.settings.editor.fontSize).toBe(DEFAULT_SETTINGS.editor.fontSize);
    expect(Object.keys(out.writingLogs)).toEqual(['2026-01-01']);
  });
});
