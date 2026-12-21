import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, test } from 'vitest';
import { useQalamStore } from './useQalamStore';
import { listSnapshots, loadWorkspaceState } from '../db/indexedDb';
import { getTodayKey } from '../utils/text';

const store = () => useQalamStore.getState();

describe('workspace store persistence', () => {
  beforeEach(async () => {
    if (!store().hydrated) await store().hydrate();
  });

  test('first launch creates an empty library without invented statistics', () => {
    expect(store().books).toEqual([]);
    expect(store().writingLogs).toEqual({});
  });

  test('chapter edits are written to IndexedDB on flush', async () => {
    const book = store().createBook({ title: 'Тест', cover: { kind: 'typographic', palette: 'slate' } });
    const chapterId = book.chapters[0].id;
    store().updateChapter(book.id, chapterId, { content: '<p>Первое слово здесь</p>' });
    await store().flushPendingSave();

    const saved = await loadWorkspaceState();
    const savedBook = saved?.books.find((b) => b.id === book.id);
    expect(savedBook?.chapters[0].content).toBe('<p>Первое слово здесь</p>');
    expect(store().saveState === 'saved' || store().saveState === 'idle').toBe(true);
  });

  test('daily log counts deletions as negative progress', async () => {
    const book = store().createBook({ title: 'Счёт', cover: { kind: 'typographic', palette: 'slate' } });
    const chapterId = book.chapters[0].id;
    const before = store().writingLogs[getTodayKey()]?.wordsWritten ?? 0;
    store().updateChapter(book.id, chapterId, { content: '<p>раз два три четыре</p>' });
    store().updateChapter(book.id, chapterId, { content: '<p>раз два</p>' });
    const log = store().writingLogs[getTodayKey()];
    expect(log.wordsWritten - before).toBe(2);
    expect(log.wordsDeleted).toBeGreaterThanOrEqual(2);
  });

  test('adding the demo book never removes existing books', () => {
    const count = store().books.length;
    store().addDemoBook();
    expect(store().books.length).toBe(count + 1);
  });

  test('import creates a safety snapshot and rejects invalid files', async () => {
    const bad = await store().importState('{"nope":true}');
    expect(bad.ok).toBe(false);
    const prevCount = store().books.length;
    const ok = await store().importState(JSON.stringify({ books: [{ id: 'imp', title: 'Импорт', chapters: [] }] }));
    expect(ok.ok).toBe(true);
    expect(store().books.map((b) => b.id)).toEqual(['imp']);
    const snaps = await listSnapshots();
    expect(snaps[0].state.books.length).toBe(prevCount);
  });

  test('opening a book restores the last chapter', () => {
    const book = store().createBook({ title: 'Память', cover: { kind: 'typographic', palette: 'slate' } });
    store().openBook(book.id);
    const second = store().createChapter(book.id, book.parts[0].id, 'Вторая');
    store().setActiveChapter(second.id);
    store().closeBook();
    store().openBook(book.id);
    expect(store().activeChapterId).toBe(second.id);
  });

  test('duplicating a chapter keeps a strict order', () => {
    const book = store().createBook({ title: 'Порядок', cover: { kind: 'typographic', palette: 'slate' } });
    const partId = book.parts[0].id;
    store().createChapter(book.id, partId, 'Г2');
    store().duplicateChapter(book.id, book.chapters[0].id);
    const chapters = store().books.find((b) => b.id === book.id)!.chapters;
    const orders = chapters.map((c) => c.order).sort();
    expect(new Set(orders).size).toBe(orders.length);
  });
});
