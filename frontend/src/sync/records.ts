/**
 * Pure building blocks of record-level sync (docs/ARCHITECTURE.md, ADR-4).
 *
 * The workspace is split into records, one per synced object, under a composite key
 * `<bookId>|<type>|<itemId>` (item ids are only unique within a book). The sync state
 * remembers, per key, the server revision and a hash of the data last agreed with the
 * server; a different hash now means a local change that has to be pushed.
 *
 * Nothing here discards text: when both sides changed the same text object, the server
 * copy takes the original place and the local copy is kept next to it.
 */
import type {
  AppSettings,
  Book,
  Chapter,
  Character,
  NoteItem,
  WorldArticle,
  WritingDayLog,
} from '../types/qalam';
import { mergeSettings, normalizeBook, safeImageUrl } from '../store/workspaceMigrations';

export type SyncType =
  | 'book'
  | 'part'
  | 'chapter'
  | 'character'
  | 'storyline'
  | 'story_node'
  | 'story_edge'
  | 'timeline_event'
  | 'world_article'
  | 'world_connection'
  | 'note'
  | 'settings'
  | 'writing_log';

/** Book arrays that are synced item by item. */
export const COLLECTIONS = {
  parts: 'part',
  chapters: 'chapter',
  characters: 'character',
  storylines: 'storyline',
  storyNodes: 'story_node',
  storyEdges: 'story_edge',
  timelineEvents: 'timeline_event',
  worldArticles: 'world_article',
  worldConnections: 'world_connection',
  notes: 'note',
} as const satisfies Partial<Record<keyof Book, SyncType>>;

type CollectionKey = keyof typeof COLLECTIONS;
const COLLECTION_BY_TYPE = Object.fromEntries(
  Object.entries(COLLECTIONS).map(([k, t]) => [t, k as CollectionKey])
) as Record<string, CollectionKey>;

export const SETTINGS_KEY = 'settings';
const MAX_KEY_LENGTH = 255;
const MAX_BOOK_ID_LENGTH = 80;

export interface LocalRecord {
  key: string;
  type: SyncType;
  bookId: string | null;
  data: Record<string, unknown>;
}

/** A record as the server returns it. */
export interface RemoteRecord {
  id: string;
  type: string;
  book_id: string | null;
  rev: number;
  seq: number;
  deleted: boolean;
  data: Record<string, unknown>;
}

export interface ShadowEntry {
  rev: number;
  /** Hash of the data agreed with the server; null when the object is deleted there. */
  hash: string | null;
}

export interface SyncMeta {
  cursor: number;
  shadow: Record<string, ShadowEntry>;
  /** Items received before their book; applied once the book arrives. */
  orphans: RemoteRecord[];
}

export const EMPTY_SYNC_META: SyncMeta = { cursor: 0, shadow: {}, orphans: [] };

export interface SyncableState {
  books: Book[];
  writingLogs: Record<string, WritingDayLog>;
  settings: AppSettings;
  syncMeta: SyncMeta;
}

export const bookKey = (bookId: string) => `${bookId}|book|${bookId}`;
export const itemKey = (bookId: string, type: SyncType, id: string) => `${bookId}|${type}|${id}`;
export const logKey = (date: string) => `log|${date}`;

// ---------------------------------------------------------------------------
// Hashing

/** JSON with sorted keys: Postgres JSONB does not keep key order. */
export function stableStringify(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value) ?? 'null';
  if (Array.isArray(value)) return `[${value.map((v) => (v === undefined ? 'null' : stableStringify(v))).join(',')}]`;
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj)
    .filter((k) => obj[k] !== undefined)
    .sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${stableStringify(obj[k])}`).join(',')}}`;
}

/** cyrb53: fast 53-bit string hash; collisions are irrelevant at this scale. */
export function hashString(str: string): string {
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < str.length; i++) {
    const ch = str.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36) + ':' + str.length.toString(36);
}

export const hashData = (data: Record<string, unknown>) => hashString(stableStringify(data));

// ---------------------------------------------------------------------------
// Workspace → records

function bookMeta(book: Book): Record<string, unknown> {
  const meta: Record<string, unknown> = { ...book };
  for (const key of Object.keys(COLLECTIONS)) delete meta[key];
  return meta;
}

function itemData(type: SyncType, item: object): Record<string, unknown> {
  if (type === 'chapter') {
    // Local version snapshots stay on the device; the server keeps its own history.
    const { versions: _versions, ...rest } = item as Chapter;
    return rest as unknown as Record<string, unknown>;
  }
  return { ...(item as Record<string, unknown>) };
}

function settingsData(settings: AppSettings): Record<string, unknown> {
  // The colour theme is a per-device preference.
  const { theme: _theme, ...rest } = settings;
  return rest as unknown as Record<string, unknown>;
}

export function flattenWorkspace(state: Pick<SyncableState, 'books' | 'writingLogs' | 'settings'>) {
  const out = new Map<string, LocalRecord>();
  for (const book of state.books) {
    if (!book.id || book.id.length > MAX_BOOK_ID_LENGTH || book.id.includes('|')) continue;
    out.set(bookKey(book.id), { key: bookKey(book.id), type: 'book', bookId: book.id, data: bookMeta(book) });
    for (const [field, type] of Object.entries(COLLECTIONS) as [CollectionKey, SyncType][]) {
      for (const item of (book[field] ?? []) as { id?: string }[]) {
        if (!item?.id) continue;
        const key = itemKey(book.id, type, item.id);
        if (key.length > MAX_KEY_LENGTH) continue;
        out.set(key, { key, type, bookId: book.id, data: itemData(type, item) });
      }
    }
  }
  for (const [date, log] of Object.entries(state.writingLogs)) {
    out.set(logKey(date), { key: logKey(date), type: 'writing_log', bookId: null, data: { ...log } });
  }
  out.set(SETTINGS_KEY, { key: SETTINGS_KEY, type: 'settings', bookId: null, data: settingsData(state.settings) });
  return out;
}

// ---------------------------------------------------------------------------
// Applying remote records

function cleanItem(type: string, data: Record<string, unknown>): Record<string, unknown> {
  // Images are rendered with <img src>: keep only safe URLs. Rich text is sanitized at
  // render time (Tiptap schema in the editor, sanitizeRichHtml in reading mode).
  if (type === 'character') {
    const c = data as unknown as Character;
    return {
      ...data,
      avatarUrl: safeImageUrl(c.avatarUrl),
      gallery: Array.isArray(c.gallery) ? c.gallery.map(safeImageUrl).filter(Boolean) : [],
    };
  }
  if (type === 'world_article') {
    return { ...data, coverImage: safeImageUrl((data as unknown as WorldArticle).coverImage) };
  }
  if (type === 'note') {
    return { ...data, imageUrl: safeImageUrl((data as unknown as NoteItem).imageUrl) };
  }
  return data;
}

function withoutUndefined<T extends Record<string, unknown>>(obj: T): T {
  for (const k of Object.keys(obj)) if (obj[k] === undefined) delete obj[k];
  return obj;
}

/**
 * Applies remote records to a copy of the workspace. Returns the new state pieces and
 * the keys that could not be applied yet (items whose book is not present locally).
 */
export function applyRemoteRecords(
  state: Pick<SyncableState, 'books' | 'writingLogs' | 'settings'>,
  records: RemoteRecord[]
): { books: Book[]; writingLogs: Record<string, WritingDayLog>; settings: AppSettings; orphans: RemoteRecord[] } {
  let books = state.books;
  let writingLogs = state.writingLogs;
  let settings = state.settings;
  const orphans: RemoteRecord[] = [];
  const touched = new Map<string, Book>();

  const getBook = (id: string): Book | undefined => touched.get(id) ?? books.find((b) => b.id === id);
  const putBook = (book: Book) => {
    touched.set(book.id, book);
  };

  // Books first, so that items arriving in the same batch find them.
  const ordered = [...records].sort((a, b) => Number(b.type === 'book') - Number(a.type === 'book'));

  for (const r of ordered) {
    if (r.type === 'settings') {
      if (!r.deleted) settings = { ...mergeSettings(r.data, settings), theme: settings.theme };
      continue;
    }
    if (r.type === 'writing_log') {
      const date = r.id.slice(4);
      if (r.deleted) {
        const { [date]: _gone, ...rest } = writingLogs;
        writingLogs = rest;
      } else {
        writingLogs = { ...writingLogs, [date]: { ...(r.data as unknown as WritingDayLog), date } };
      }
      continue;
    }
    if (!r.book_id) continue;

    if (r.type === 'book') {
      const existing = getBook(r.book_id);
      if (r.deleted) {
        touched.delete(r.book_id);
        books = books.filter((b) => b.id !== r.book_id);
        continue;
      }
      const base = existing ?? ({ id: r.book_id } as Book);
      const merged: Record<string, unknown> = { ...base, ...r.data, id: r.book_id };
      for (const field of Object.keys(COLLECTIONS)) merged[field] = (base as unknown as Record<string, unknown>)[field];
      putBook(normalizeBook(merged, false));
      continue;
    }

    const field = COLLECTION_BY_TYPE[r.type];
    if (!field) continue;
    const book = getBook(r.book_id);
    if (!book) {
      if (!r.deleted) orphans.push(r);
      continue;
    }
    const itemId = r.id.slice(r.book_id.length + r.type.length + 2);
    const list = (book[field] ?? []) as unknown as Record<string, unknown>[];
    const index = list.findIndex((it) => it.id === itemId);
    let next: Record<string, unknown>[];
    if (r.deleted) {
      if (index < 0) continue;
      next = list.filter((_, i) => i !== index);
    } else {
      const incoming: Record<string, unknown> = withoutUndefined({ ...cleanItem(r.type, r.data), id: itemId });
      if (r.type === 'chapter') {
        // Keep this device's local version snapshots.
        incoming.versions = index >= 0 ? (list[index] as unknown as Chapter).versions ?? [] : [];
      }
      next = index >= 0 ? list.map((it, i) => (i === index ? incoming : it)) : [...list, incoming];
    }
    putBook({ ...book, [field]: next });
  }

  if (touched.size) {
    const known = new Set(books.map((b) => b.id));
    books = books.map((b) => touched.get(b.id) ?? b);
    for (const [id, book] of touched) if (!known.has(id)) books = [...books, book];
  }
  return { books, writingLogs, settings, orphans };
}

// ---------------------------------------------------------------------------
// Conflicts

export const LOCAL_COPY_SUFFIX = 'версия с этого устройства';

const newId = (prefix: string) => `${prefix}-${Math.random().toString(36).slice(2, 9)}-${Date.now().toString(36)}`;

/**
 * Both sides changed the same object. Returns the records to apply locally: the server
 * copy, plus (for text objects whose content differs) the local copy under a new id.
 * Merged records (statistics, book time) come back as `merged`: applied locally and
 * left as a pending change so the merge reaches the server.
 */
export function resolveConflict(
  local: LocalRecord | undefined,
  remote: RemoteRecord
): { apply: RemoteRecord[]; keepLocal: boolean } {
  // Local edit of something deleted elsewhere: keep the edit (it revives the object).
  if (remote.deleted) return { apply: [], keepLocal: Boolean(local) };
  // Deleted here, edited elsewhere: the edit wins.
  if (!local) return { apply: [remote], keepLocal: false };
  if (hashData(local.data) === hashData(remote.data)) return { apply: [remote], keepLocal: false };

  if (remote.type === 'writing_log') {
    const a = local.data as unknown as WritingDayLog;
    const b = remote.data as unknown as WritingDayLog;
    const max = (x?: number, y?: number) => Math.max(x ?? 0, y ?? 0);
    const merged: WritingDayLog = {
      date: a.date,
      wordsWritten: max(a.wordsWritten, b.wordsWritten),
      wordsAdded: max(a.wordsAdded, b.wordsAdded),
      wordsDeleted: max(a.wordsDeleted, b.wordsDeleted),
      minutesSpent: max(a.minutesSpent, b.minutesSpent),
    };
    return { apply: [{ ...remote, data: merged as unknown as Record<string, unknown> }], keepLocal: true };
  }

  if (remote.type === 'book') {
    const time = Math.max(Number(local.data.timeSpentSeconds) || 0, Number(remote.data.timeSpentSeconds) || 0);
    const merged = { ...remote, data: { ...remote.data, timeSpentSeconds: time } };
    return { apply: [merged], keepLocal: time !== remote.data.timeSpentSeconds };
  }

  const copy = localCopy(local, remote);
  return { apply: copy ? [remote, copy] : [remote], keepLocal: false };
}

function localCopy(local: LocalRecord, remote: RemoteRecord): RemoteRecord | null {
  const bookId = local.bookId;
  if (!bookId) return null;
  const d = local.data;
  const r = remote.data;
  let data: Record<string, unknown>;
  let prefix: string;
  switch (local.type) {
    case 'chapter':
      if (d.content === r.content) return null;
      prefix = 'ch';
      data = { ...d, title: `${String(d.title || 'Без названия')} — ${LOCAL_COPY_SUFFIX}` };
      break;
    case 'character':
      prefix = 'char';
      data = { ...d, name: `${String(d.name || 'Без имени')} — ${LOCAL_COPY_SUFFIX}` };
      break;
    case 'world_article':
      prefix = 'art';
      data = { ...d, title: `${String(d.title || 'Без названия')} — ${LOCAL_COPY_SUFFIX}` };
      break;
    case 'note':
      prefix = 'note';
      data = { ...d, title: `${String(d.title || 'Заметка')} — ${LOCAL_COPY_SUFFIX}` };
      break;
    default:
      return null;
  }
  const id = newId(prefix);
  data.id = id;
  return { id: itemKey(bookId, local.type, id), type: local.type, book_id: bookId, rev: 0, seq: 0, deleted: false, data };
}
