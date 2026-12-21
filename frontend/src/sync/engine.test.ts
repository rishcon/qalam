import { describe, expect, it } from 'vitest';
import type { Book, Chapter } from '../types/qalam';
import { DEFAULT_SETTINGS } from '../data/demoBook';
import { normalizeBook } from '../store/workspaceMigrations';
import { collectChanges, syncOnce, type PushChange, type PushResult, type SyncIO } from './engine';
import { EMPTY_SYNC_META, LOCAL_COPY_SUFFIX, type RemoteRecord, type SyncableState } from './records';

/** In-memory server with the same revision rules as backend/app/services/sync.py. */
class FakeServer {
  rows = new Map<string, RemoteRecord>();
  seq = 0;
  failNextPush = false;

  pull(since: number, limit = 1000) {
    const all = [...this.rows.values()].filter((r) => r.seq > since).sort((a, b) => a.seq - b.seq);
    const records = all.slice(0, limit).map((r) => structuredClone(r));
    return {
      records,
      cursor: records.length ? records[records.length - 1].seq : since,
      head: this.seq,
      has_more: all.length > records.length,
    };
  }

  push(changes: PushChange[]) {
    if (this.failNextPush) {
      this.failNextPush = false;
      throw new Error('network');
    }
    const results: PushResult[] = changes.map((c) => {
      const row = this.rows.get(c.id);
      if (!row) {
        if (c.deleted) return { id: c.id, status: 'ok', rev: 0, seq: null, current: null };
        const created: RemoteRecord = {
          id: c.id,
          type: c.type,
          book_id: c.book_id,
          rev: 1,
          seq: ++this.seq,
          deleted: false,
          data: structuredClone(c.data ?? {}),
        };
        this.rows.set(c.id, created);
        return { id: c.id, status: 'ok', rev: 1, seq: created.seq, current: null };
      }
      if (c.base_rev !== row.rev) {
        return { id: c.id, status: 'conflict', rev: row.rev, seq: row.seq, current: structuredClone(row) };
      }
      if (c.deleted && row.deleted) return { id: c.id, status: 'ok', rev: row.rev, seq: row.seq, current: null };
      row.rev += 1;
      row.seq = ++this.seq;
      row.deleted = c.deleted;
      if (!c.deleted) row.data = structuredClone(c.data ?? {});
      return { id: c.id, status: 'ok', rev: row.rev, seq: row.seq, current: null };
    });
    return { results, head: this.seq };
  }
}

class Device {
  state: SyncableState;
  constructor(
    private server: FakeServer,
    books: Book[] = []
  ) {
    this.state = { books, writingLogs: {}, settings: DEFAULT_SETTINGS, syncMeta: EMPTY_SYNC_META };
  }
  io(pageSize?: number): SyncIO {
    return {
      pull: async (since) => this.server.pull(since, pageSize),
      push: async (changes) => this.server.push(structuredClone(changes)),
      getState: () => this.state,
      setState: (patch) => {
        this.state = { ...this.state, ...patch };
      },
    };
  }
  sync(pageSize?: number) {
    return syncOnce(this.io(pageSize));
  }
  book(id = 'b1') {
    return this.state.books.find((b) => b.id === id)!;
  }
  chapter(chapterId: string, bookId = 'b1') {
    return this.book(bookId).chapters.find((c) => c.id === chapterId);
  }
  editChapter(chapterId: string, content: string, bookId = 'b1') {
    this.state = {
      ...this.state,
      books: this.state.books.map((b) =>
        b.id !== bookId
          ? b
          : { ...b, chapters: b.chapters.map((c) => (c.id === chapterId ? { ...c, content } : c)) }
      ),
    };
  }
  deleteChapter(chapterId: string, bookId = 'b1') {
    this.state = {
      ...this.state,
      books: this.state.books.map((b) =>
        b.id !== bookId ? b : { ...b, chapters: b.chapters.filter((c) => c.id !== chapterId) }
      ),
    };
  }
}

function chapter(id: string, content: string, order = 0): Chapter {
  return { id, partId: null, title: `Глава ${id}`, content, order, wordCount: 1, updatedAt: 1, versions: [] };
}

function book(id = 'b1', chapters: Chapter[] = [chapter('c1', '<p>Начало</p>')]): Book {
  return normalizeBook({ id, title: 'Книга', createdAt: 1, updatedAt: 1, chapters }, false);
}

describe('sync engine', () => {
  it('copies a book from one device to another', async () => {
    const server = new FakeServer();
    const desktop = new Device(server, [book()]);
    const phone = new Device(server);

    await desktop.sync();
    await phone.sync();

    expect(phone.book().title).toBe('Книга');
    expect(phone.chapter('c1')?.content).toBe('<p>Начало</p>');
    expect(collectChanges(phone.state).changes).toEqual([]);
    expect(collectChanges(desktop.state).changes).toEqual([]);
  });

  it('carries edits both ways and settles without further changes', async () => {
    const server = new FakeServer();
    const desktop = new Device(server, [book()]);
    const phone = new Device(server);
    await desktop.sync();
    await phone.sync();

    phone.editChapter('c1', '<p>Правка с телефона</p>');
    await phone.sync();
    await desktop.sync();
    expect(desktop.chapter('c1')?.content).toBe('<p>Правка с телефона</p>');

    const seqBefore = server.seq;
    await desktop.sync();
    await phone.sync();
    expect(server.seq).toBe(seqBefore); // nothing echoes back and forth
  });

  it('keeps both texts when the same chapter was edited on two devices', async () => {
    const server = new FakeServer();
    const desktop = new Device(server, [book()]);
    const phone = new Device(server);
    await desktop.sync();
    await phone.sync();

    desktop.editChapter('c1', '<p>Текст с компьютера</p>');
    phone.editChapter('c1', '<p>Текст с телефона</p>');
    await desktop.sync();
    const report = await phone.sync();
    expect(report.conflicts).toBe(1);

    // The phone shows the server version in place and its own text as a copy.
    expect(phone.chapter('c1')?.content).toBe('<p>Текст с компьютера</p>');
    const copy = phone.book().chapters.find((c) => c.id !== 'c1');
    expect(copy?.content).toBe('<p>Текст с телефона</p>');
    expect(copy?.title).toContain(LOCAL_COPY_SUFFIX);

    // The copy reaches the desktop too: no text is lost anywhere.
    await desktop.sync();
    const desktopTexts = desktop.book().chapters.map((c) => c.content).sort();
    expect(desktopTexts).toEqual(['<p>Текст с компьютера</p>', '<p>Текст с телефона</p>']);
  });

  it('an edit wins over a deletion made on another device', async () => {
    const server = new FakeServer();
    const desktop = new Device(server, [book()]);
    const phone = new Device(server);
    await desktop.sync();
    await phone.sync();

    desktop.deleteChapter('c1');
    phone.editChapter('c1', '<p>Дописала на телефоне</p>');
    await desktop.sync();
    await phone.sync();
    await desktop.sync();

    expect(phone.chapter('c1')?.content).toBe('<p>Дописала на телефоне</p>');
    expect(desktop.chapter('c1')?.content).toBe('<p>Дописала на телефоне</p>');
  });

  it('propagates deletions of untouched objects', async () => {
    const server = new FakeServer();
    const desktop = new Device(server, [book('b1', [chapter('c1', '<p>a</p>'), chapter('c2', '<p>b</p>', 1)])]);
    const phone = new Device(server);
    await desktop.sync();
    await phone.sync();

    desktop.deleteChapter('c2');
    await desktop.sync();
    await phone.sync();
    expect(phone.chapter('c2')).toBeUndefined();
    expect(server.rows.get('b1|chapter|c2')?.deleted).toBe(true);
    expect(server.rows.get('b1|chapter|c2')?.data.content).toBe('<p>b</p>'); // kept on the server
  });

  it('merges libraries that existed on both devices before the first sync', async () => {
    const server = new FakeServer();
    const desktop = new Device(server, [book('b1')]);
    const phone = new Device(server, [book('b2', [chapter('c9', '<p>Телефон</p>')])]);
    await desktop.sync();
    await phone.sync();
    await desktop.sync();
    expect(desktop.state.books.map((b) => b.id).sort()).toEqual(['b1', 'b2']);
    expect(phone.state.books.map((b) => b.id).sort()).toEqual(['b1', 'b2']);
  });

  it('identical objects created on two devices do not produce copies', async () => {
    const server = new FakeServer();
    const desktop = new Device(server, [book()]);
    const phone = new Device(server, [book()]);
    await desktop.sync();
    await phone.sync();
    expect(phone.book().chapters).toHaveLength(1);
  });

  it('a failed push loses nothing and is retried', async () => {
    const server = new FakeServer();
    const desktop = new Device(server, [book()]);
    await desktop.sync();
    desktop.editChapter('c1', '<p>Важная правка</p>');
    server.failNextPush = true;
    await expect(desktop.sync()).rejects.toThrow();
    expect(desktop.chapter('c1')?.content).toBe('<p>Важная правка</p>');
    await desktop.sync();
    expect(server.rows.get('b1|chapter|c1')?.data.content).toBe('<p>Важная правка</p>');
  });

  it('pulls in pages', async () => {
    const server = new FakeServer();
    const chapters = Array.from({ length: 7 }, (_, i) => chapter(`c${i}`, `<p>${i}</p>`, i));
    const desktop = new Device(server, [book('b1', chapters)]);
    await desktop.sync();
    const phone = new Device(server);
    await phone.sync(2);
    expect(phone.book().chapters).toHaveLength(7);
  });

  it('keeps items that arrive before their book until the book arrives', async () => {
    const server = new FakeServer();
    const desktop = new Device(server, [book()]);
    await desktop.sync();
    // Simulate an out-of-order server: the book is newer than its chapter.
    const bookRow = server.rows.get('b1|book|b1')!;
    bookRow.seq = ++server.seq;
    const phone = new Device(server);
    await phone.sync(1);
    expect(phone.chapter('c1')?.content).toBe('<p>Начало</p>');
    expect(phone.state.syncMeta.orphans).toEqual([]);
    expect(collectChanges(phone.state).changes).toEqual([]);
  });

  it('starts over when the server database was replaced', async () => {
    const server = new FakeServer();
    const desktop = new Device(server, [book()]);
    await desktop.sync();
    desktop.editChapter('c1', '<p>После сброса сервера</p>');
    const fresh = new FakeServer();
    const moved = new Device(fresh);
    moved.state = desktop.state; // same device, new empty server
    await moved.sync();
    expect(fresh.rows.get('b1|chapter|c1')?.data.content).toBe('<p>После сброса сервера</p>');
  });

  it('writing statistics are merged, not overwritten', async () => {
    const server = new FakeServer();
    const desktop = new Device(server);
    const phone = new Device(server);
    desktop.state.writingLogs = { '2026-12-21': { date: '2026-12-21', wordsWritten: 300, minutesSpent: 20 } };
    phone.state.writingLogs = { '2026-12-21': { date: '2026-12-21', wordsWritten: 100, minutesSpent: 40 } };
    await desktop.sync();
    await phone.sync();
    await desktop.sync();
    for (const d of [desktop, phone]) {
      expect(d.state.writingLogs['2026-12-21']).toMatchObject({ wordsWritten: 300, minutesSpent: 40 });
    }
  });

  it('local version snapshots and the colour theme stay on the device', async () => {
    const server = new FakeServer();
    const withVersions = book('b1', [
      { ...chapter('c1', '<p>x</p>'), versions: [{ id: 'v1', createdAt: 1, title: 't', content: '<p>old</p>', wordCount: 1 }] },
    ]);
    const desktop = new Device(server, [withVersions]);
    desktop.state.settings = { ...DEFAULT_SETTINGS, theme: 'dark', dailyWordGoal: 900 };
    await desktop.sync();
    expect(server.rows.get('b1|chapter|c1')?.data.versions).toBeUndefined();

    const phone = new Device(server);
    phone.state.settings = { ...DEFAULT_SETTINGS, theme: 'light' };
    await phone.sync();
    expect(phone.state.settings.theme).toBe('light');
    expect(phone.state.settings.dailyWordGoal).toBe(900);
    expect(phone.chapter('c1')?.versions).toEqual([]);

    desktop.editChapter('c1', '<p>y</p>');
    await desktop.sync();
    expect(desktop.chapter('c1')?.versions).toHaveLength(1);
  });

  it('a book deleted on one device disappears on the other', async () => {
    const server = new FakeServer();
    const desktop = new Device(server, [book('b1'), book('b2', [chapter('c5', '<p>z</p>')])]);
    const phone = new Device(server);
    await desktop.sync();
    await phone.sync();
    desktop.state = { ...desktop.state, books: desktop.state.books.filter((b) => b.id !== 'b2') };
    await desktop.sync();
    await phone.sync();
    expect(phone.state.books.map((b) => b.id)).toEqual(['b1']);
    await phone.sync();
    await desktop.sync();
    expect(collectChanges(phone.state).changes).toEqual([]);
    expect(collectChanges(desktop.state).changes).toEqual([]);
  });
});
