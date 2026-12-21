import type {
  AppSettings,
  Book,
  Chapter,
  QalamPersistedState,
  SyncMetaState,
  WritingDayLog,
} from '../types/qalam';
import { WORKSPACE_SCHEMA_VERSION } from '../types/qalam';
import { DEFAULT_SETTINGS } from '../data/demoBook';
import { sanitizeRichHtml } from '../utils/richText';
import { countWords } from '../utils/text';

const DEFAULT_WORLD_CATEGORIES = [
  'Локации',
  'Организации',
  'История',
  'Культуры',
  'Технологии',
  'Предметы',
  'Термины',
];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function arr<T>(value: unknown): T[] {
  return Array.isArray(value) ? (value as T[]) : [];
}

function str(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback;
}

function num(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

/** Allows only image URLs that cannot execute code. */
export function safeImageUrl(value: unknown): string | undefined {
  if (typeof value !== 'string' || !value) return undefined;
  const v = value.trim();
  if (/^data:image\/(png|jpe?g|gif|webp|avif);base64,/i.test(v)) return v;
  if (/^https?:\/\//i.test(v)) return v;
  if (v.startsWith('/') && !v.startsWith('//')) return v;
  return undefined;
}

export function mergeSettings(raw: unknown, fallback: AppSettings = DEFAULT_SETTINGS): AppSettings {
  const s = isRecord(raw) ? (raw as Partial<AppSettings>) : {};
  return {
    ...fallback,
    ...s,
    editor: { ...fallback.editor, ...(isRecord(s.editor) ? s.editor : {}) },
    reader: { ...fallback.reader, ...(isRecord(s.reader) ? s.reader : {}) },
  };
}

/**
 * Fills missing fields with defaults so that older or partially written data
 * never crashes the UI. When `sanitize` is true, all rich text and image URLs
 * are normalized (used for data coming from outside: imports).
 */
export function normalizeBook(raw: Record<string, unknown>, sanitize: boolean): Book {
  const now = Date.now();
  const clean = (html: unknown) => (sanitize ? sanitizeRichHtml(str(html)) : str(html, '<p></p>'));

  const chapters: Chapter[] = arr<Record<string, unknown>>(raw.chapters)
    .filter(isRecord)
    .map((c, index) => {
      const content = clean(c.content);
      return {
        id: str(c.id) || `ch-import-${index}-${now.toString(36)}`,
        partId: typeof c.partId === 'string' ? c.partId : null,
        title: str(c.title),
        content,
        order: num(c.order, index),
        wordCount: sanitize ? countWords(content) : num(c.wordCount, countWords(content)),
        updatedAt: num(c.updatedAt, now),
        versions: arr<Record<string, unknown>>(c.versions)
          .filter(isRecord)
          .map((v, vi) => {
            const vContent = clean(v.content);
            return {
              id: str(v.id) || `ver-import-${vi}`,
              createdAt: num(v.createdAt, now),
              title: str(v.title),
              content: vContent,
              wordCount: num(v.wordCount, countWords(vContent)),
              label: typeof v.label === 'string' ? v.label : undefined,
            };
          }),
      };
    });

  const cover = isRecord(raw.cover) ? raw.cover : {};
  const coverUrl = cover.kind === 'image' ? safeImageUrl(cover.url) : undefined;

  const base = raw as unknown as Book;
  return {
    ...base,
    id: str(raw.id),
    title: str(raw.title, 'Без названия'),
    subtitle: str(raw.subtitle),
    author: str(raw.author),
    status: (['draft', 'editing', 'completed', 'archived'] as const).includes(raw.status as Book['status'])
      ? (raw.status as Book['status'])
      : 'draft',
    archived: Boolean(raw.archived),
    cover: coverUrl
      ? { kind: 'image', url: coverUrl }
      : {
          kind: 'typographic',
          palette: (['obsidian', 'ivory', 'slate', 'forest', 'terracotta'] as const).includes(
            cover.palette as 'slate'
          )
            ? (cover.palette as 'slate')
            : 'slate',
        },
    targetWords: num(raw.targetWords, 30000),
    createdAt: num(raw.createdAt, now),
    updatedAt: num(raw.updatedAt, now),
    timeSpentSeconds: num(raw.timeSpentSeconds, 0),
    parts: arr(raw.parts),
    chapters,
    characters: arr<Book['characters'][number]>(raw.characters).map((ch) =>
      sanitize
        ? {
            ...ch,
            avatarUrl: safeImageUrl(ch.avatarUrl),
            gallery: arr<string>(ch.gallery)
              .map(safeImageUrl)
              .filter((u): u is string => Boolean(u)),
          }
        : ch
    ),
    storylines: arr(raw.storylines),
    storyNodes: arr(raw.storyNodes),
    storyEdges: arr(raw.storyEdges),
    timelineEvents: arr(raw.timelineEvents),
    worldCategories: arr<string>(raw.worldCategories).length
      ? arr<string>(raw.worldCategories)
      : DEFAULT_WORLD_CATEGORIES,
    worldArticles: arr<Book['worldArticles'][number]>(raw.worldArticles).map((a) =>
      sanitize ? { ...a, content: clean(a.content), coverImage: safeImageUrl(a.coverImage) } : a
    ),
    worldConnections: arr(raw.worldConnections),
    notes: arr<Book['notes'][number]>(raw.notes).map((n) =>
      sanitize ? { ...n, imageUrl: safeImageUrl(n.imageUrl) } : n
    ),
  };
}

function normalizeLogs(raw: unknown): Record<string, WritingDayLog> {
  if (!isRecord(raw)) return {};
  const out: Record<string, WritingDayLog> = {};
  for (const [key, value] of Object.entries(raw)) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(key) || !isRecord(value)) continue;
    out[key] = {
      date: key,
      wordsWritten: num(value.wordsWritten, 0),
      wordsAdded: typeof value.wordsAdded === 'number' ? value.wordsAdded : undefined,
      wordsDeleted: typeof value.wordsDeleted === 'number' ? value.wordsDeleted : undefined,
      minutesSpent: num(value.minutesSpent, 0),
    };
  }
  return out;
}

/** Brings locally stored data of any previous schema version up to date. */
export function migrateWorkspace(stored: QalamPersistedState): QalamPersistedState {
  return {
    version: WORKSPACE_SCHEMA_VERSION,
    hasInitialized: true,
    books: arr<Record<string, unknown>>(stored.books)
      .filter(isRecord)
      .map((b) => normalizeBook(b, false)),
    writingLogs: normalizeLogs(stored.writingLogs),
    settings: mergeSettings(stored.settings),
    savedAt: stored.savedAt,
    syncMeta: normalizeSyncMeta(stored.syncMeta),
  };
}

function normalizeSyncMeta(raw: unknown): SyncMetaState {
  if (!isRecord(raw)) return { cursor: 0, shadow: {}, orphans: [] };
  const shadow: SyncMetaState['shadow'] = {};
  if (isRecord(raw.shadow)) {
    for (const [key, value] of Object.entries(raw.shadow)) {
      if (isRecord(value) && typeof value.rev === 'number') {
        shadow[key] = { rev: value.rev, hash: typeof value.hash === 'string' ? value.hash : null };
      }
    }
  }
  return {
    cursor: num(raw.cursor, 0),
    shadow,
    orphans: arr<SyncMetaState['orphans'][number]>(raw.orphans).filter(isRecord),
  };
}

export type ImportValidation =
  | { ok: true; state: QalamPersistedState }
  | { ok: false; error: string };

/** Validates and sanitizes a JSON backup before it replaces the local library. */
export function validateImportedWorkspace(
  parsed: unknown,
  currentSettings: AppSettings,
  currentLogs: Record<string, WritingDayLog>
): ImportValidation {
  if (!isRecord(parsed) || !Array.isArray(parsed.books)) {
    return { ok: false, error: 'Файл не содержит корректный список книг Qalam.' };
  }
  const books = parsed.books.filter(isRecord);
  if (books.length !== parsed.books.length) {
    return { ok: false, error: 'Файл повреждён: часть записей о книгах не распознана.' };
  }
  for (const b of books) {
    if (typeof b.id !== 'string' || !b.id || !Array.isArray(b.chapters)) {
      return { ok: false, error: 'Файл повреждён: у книги отсутствует идентификатор или список глав.' };
    }
  }
  const ids = new Set(books.map((b) => b.id as string));
  if (ids.size !== books.length) {
    return { ok: false, error: 'Файл повреждён: идентификаторы книг повторяются.' };
  }

  return {
    ok: true,
    state: {
      version: WORKSPACE_SCHEMA_VERSION,
      hasInitialized: true,
      books: books.map((b) => normalizeBook(b, true)),
      writingLogs: parsed.writingLogs ? normalizeLogs(parsed.writingLogs) : currentLogs,
      settings: parsed.settings ? mergeSettings(parsed.settings, currentSettings) : currentSettings,
    },
  };
}
