import { create } from 'zustand';
import type {
  AppSettings,
  Book,
  BookSection,
  Chapter,
  Character,
  CoverStyle,
  NoteItem,
  NoteKind,
  QalamPersistedState,
  StoryEdge,
  StoryNode,
  TimelineEvent,
  WorldArticle,
  WorldConnection,
  WritingDayLog,
} from '../types/qalam';
import { createDemoBook, createDemoWritingLogs, DEFAULT_SETTINGS } from '../data/demoBook';
import { loadWorkspaceState, saveWorkspaceState } from '../db/indexedDb';
import { countWords, getTodayKey } from '../utils/text';
import { getSortedChapters, reorderChaptersInGroup, shouldCreateVersionSnapshot } from '../utils/manuscript';

export type SaveIndicatorState = 'idle' | 'saving' | 'saved';

interface QalamStore {
  hydrated: boolean;
  hasInitialized: boolean;
  books: Book[];
  writingLogs: Record<string, WritingDayLog>;
  settings: AppSettings;

  // Navigation & UI state
  activeBookId: string | null;
  activeSection: BookSection;
  activeChapterId: string | null;
  activeCharacterId: string | null;
  activeWorldArticleId: string | null;
  activeNoteId: string | null;
  sidebarOpen: boolean;
  aiDrawerOpen: boolean;
  focusMode: boolean;
  readingMode: boolean;
  searchOpen: boolean;
  settingsOpen: boolean;
  progressOpen: boolean;
  saveState: SaveIndicatorState;

  // Hydration & Persistence
  hydrate: () => Promise<void>;
  persistNow: () => Promise<void>;
  importState: (jsonText: string) => Promise<{ ok: boolean; error?: string }>;
  resetDemoData: () => void;

  // Navigation actions
  openBook: (bookId: string) => void;
  closeBook: () => void;
  setActiveSection: (section: BookSection) => void;
  setActiveChapter: (chapterId: string | null) => void;
  setActiveCharacter: (charId: string | null) => void;
  setActiveWorldArticle: (articleId: string | null) => void;
  setActiveNote: (noteId: string | null) => void;
  setSidebarOpen: (open: boolean) => void;
  setAiDrawerOpen: (open: boolean) => void;
  setFocusMode: (enabled: boolean) => void;
  setReadingMode: (enabled: boolean) => void;
  setSearchOpen: (open: boolean) => void;
  setSettingsOpen: (open: boolean) => void;
  setProgressOpen: (open: boolean) => void;

  // Book CRUD
  createBook: (payload: { title: string; subtitle?: string; author?: string; cover: CoverStyle }) => Book;
  renameBook: (bookId: string, title: string, subtitle?: string) => void;
  updateBookCover: (bookId: string, cover: CoverStyle) => void;
  duplicateBook: (bookId: string) => void;
  toggleArchiveBook: (bookId: string) => void;
  deleteBook: (bookId: string) => void;
  updateBookTarget: (bookId: string, targetWords: number) => void;
  tickBookTime: (bookId: string, seconds: number) => void;

  // Manuscript Parts & Chapters
  createPart: (bookId: string, title?: string) => void;
  renamePart: (bookId: string, partId: string, title: string) => void;
  togglePartCollapsed: (bookId: string, partId: string) => void;
  deletePart: (bookId: string, partId: string) => void;
  createChapter: (bookId: string, partId: string | null, title?: string) => Chapter;
  updateChapter: (bookId: string, chapterId: string, patch: { title?: string; content?: string }, forceSnapshot?: boolean) => void;
  deleteChapter: (bookId: string, chapterId: string) => void;
  duplicateChapter: (bookId: string, chapterId: string) => void;
  reorderChapter: (bookId: string, draggedId: string, targetId: string, targetPartId: string | null) => void;
  createManualVersion: (bookId: string, chapterId: string, label?: string) => void;
  restoreChapterVersion: (bookId: string, chapterId: string, versionId: string) => void;

  // Characters
  createCharacter: (bookId: string, initial?: Partial<Character>) => Character;
  updateCharacter: (bookId: string, charId: string, patch: Partial<Character>) => void;
  deleteCharacter: (bookId: string, charId: string) => void;

  // Story (Freeform + Timeline)
  setStoryNodes: (bookId: string, nodes: StoryNode[]) => void;
  setStoryEdges: (bookId: string, edges: StoryEdge[]) => void;
  addStoryline: (bookId: string, name: string, color: string) => void;
  addTimelineEvent: (bookId: string, event: Omit<TimelineEvent, 'id' | 'order'>) => void;
  updateTimelineEvent: (bookId: string, eventId: string, patch: Partial<TimelineEvent>) => void;
  deleteTimelineEvent: (bookId: string, eventId: string) => void;

  // World
  addWorldCategory: (bookId: string, category: string) => void;
  createWorldArticle: (bookId: string, category: string, title?: string) => WorldArticle;
  updateWorldArticle: (bookId: string, articleId: string, patch: Partial<WorldArticle>) => void;
  deleteWorldArticle: (bookId: string, articleId: string) => void;
  addWorldConnection: (bookId: string, conn: Omit<WorldConnection, 'id'>) => void;
  deleteWorldConnection: (bookId: string, connId: string) => void;

  // Notes
  createNote: (bookId: string, kind?: NoteKind) => NoteItem;
  updateNote: (bookId: string, noteId: string, patch: Partial<NoteItem>) => void;
  deleteNote: (bookId: string, noteId: string) => void;

  // Settings
  updateSettings: (patch: Partial<AppSettings>) => void;
}

const uid = (prefix = 'id') => `${prefix}-${Math.random().toString(36).slice(2, 9)}-${Date.now().toString(36)}`;

let saveTimer: ReturnType<typeof setTimeout> | null = null;
let savedClearTimer: ReturnType<typeof setTimeout> | null = null;

function scheduleSave(get: () => QalamStore, set: (partial: Partial<QalamStore>) => void) {
  set({ saveState: 'saving' });
  if (saveTimer) clearTimeout(saveTimer);
  if (savedClearTimer) clearTimeout(savedClearTimer);
  saveTimer = setTimeout(async () => {
    const s = get();
    const payload: QalamPersistedState = {
      version: 1,
      hasInitialized: s.hasInitialized,
      books: s.books,
      writingLogs: s.writingLogs,
      settings: s.settings,
    };
    await saveWorkspaceState(payload);
    set({ saveState: 'saved' });
    savedClearTimer = setTimeout(() => {
      if (get().saveState === 'saved') {
        set({ saveState: 'idle' });
      }
    }, 1800);
  }, 320);
}

export const useQalamStore = create<QalamStore>((set, get) => ({
  hydrated: false,
  hasInitialized: false,
  books: [],
  writingLogs: {},
  settings: DEFAULT_SETTINGS,

  activeBookId: null,
  activeSection: 'manuscript',
  activeChapterId: null,
  activeCharacterId: null,
  activeWorldArticleId: null,
  activeNoteId: null,
  sidebarOpen: true,
  aiDrawerOpen: false,
  focusMode: false,
  readingMode: false,
  searchOpen: false,
  settingsOpen: false,
  progressOpen: false,
  saveState: 'idle',

  hydrate: async () => {
    const stored = await loadWorkspaceState();
    if (stored && stored.hasInitialized) {
      set({
        hydrated: true,
        hasInitialized: true,
        books: stored.books ?? [],
        writingLogs: stored.writingLogs ?? {},
        settings: {
          ...DEFAULT_SETTINGS,
          ...(stored.settings ?? {}),
          editor: { ...DEFAULT_SETTINGS.editor, ...(stored.settings?.editor ?? {}) },
          reader: { ...DEFAULT_SETTINGS.reader, ...(stored.settings?.reader ?? {}) },
        },
      });
      return;
    }

    const demo = createDemoBook();
    const logs = createDemoWritingLogs();
    const initialState: QalamPersistedState = {
      version: 1,
      hasInitialized: true,
      books: [demo],
      writingLogs: logs,
      settings: DEFAULT_SETTINGS,
    };
    await saveWorkspaceState(initialState);
    set({
      hydrated: true,
      hasInitialized: true,
      books: [demo],
      writingLogs: logs,
      settings: DEFAULT_SETTINGS,
    });
  },

  persistNow: async () => {
    const s = get();
    await saveWorkspaceState({
      version: 1,
      hasInitialized: s.hasInitialized,
      books: s.books,
      writingLogs: s.writingLogs,
      settings: s.settings,
    });
  },

  importState: async (jsonText) => {
    try {
      const parsed = JSON.parse(jsonText) as Partial<QalamPersistedState>;
      if (!Array.isArray(parsed.books)) {
        return { ok: false, error: 'Файл не содержит корректный список книг Qalam.' };
      }
      const next: QalamPersistedState = {
        version: 1,
        hasInitialized: true,
        books: parsed.books,
        writingLogs: parsed.writingLogs ?? get().writingLogs,
        settings: parsed.settings
          ? {
              ...DEFAULT_SETTINGS,
              ...parsed.settings,
              editor: { ...DEFAULT_SETTINGS.editor, ...(parsed.settings.editor ?? {}) },
              reader: { ...DEFAULT_SETTINGS.reader, ...(parsed.settings.reader ?? {}) },
            }
          : get().settings,
      };
      await saveWorkspaceState(next);
      set({
        books: next.books,
        writingLogs: next.writingLogs,
        settings: next.settings,
        activeBookId: null,
        activeChapterId: null,
      });
      return { ok: true };
    } catch {
      return { ok: false, error: 'Не удалось прочитать JSON-файл.' };
    }
  },

  resetDemoData: () => {
    const demo = createDemoBook();
    const logs = createDemoWritingLogs();
    set({
      books: [demo],
      writingLogs: logs,
      activeBookId: null,
      activeChapterId: null,
    });
    scheduleSave(get, set);
  },

  openBook: (bookId) => {
    const book = get().books.find((b) => b.id === bookId);
    if (!book) return;
    const sorted = getSortedChapters(book);
    set({
      activeBookId: bookId,
      activeSection: 'manuscript',
      activeChapterId: sorted[0]?.id ?? null,
      activeCharacterId: book.characters[0]?.id ?? null,
      activeWorldArticleId: book.worldArticles[0]?.id ?? null,
      activeNoteId: book.notes[0]?.id ?? null,
      focusMode: false,
      readingMode: false,
      aiDrawerOpen: false,
    });
  },

  closeBook: () =>
    set({
      activeBookId: null,
      focusMode: false,
      readingMode: false,
      aiDrawerOpen: false,
    }),

  setActiveSection: (section) => set({ activeSection: section }),
  setActiveChapter: (chapterId) => set({ activeChapterId: chapterId }),
  setActiveCharacter: (charId) => set({ activeCharacterId: charId }),
  setActiveWorldArticle: (articleId) => set({ activeWorldArticleId: articleId }),
  setActiveNote: (noteId) => set({ activeNoteId: noteId }),
  setSidebarOpen: (open) => set({ sidebarOpen: open }),
  setAiDrawerOpen: (open) => set({ aiDrawerOpen: open }),
  setFocusMode: (enabled) => set({ focusMode: enabled }),
  setReadingMode: (enabled) => set({ readingMode: enabled }),
  setSearchOpen: (open) => set({ searchOpen: open }),
  setSettingsOpen: (open) => set({ settingsOpen: open }),
  setProgressOpen: (open) => set({ progressOpen: open }),

  createBook: ({ title, subtitle = '', author = '', cover }) => {
    const now = Date.now();
    const firstChapterId = uid('ch');
    const newBook: Book = {
      id: uid('book'),
      title: title.trim() || 'Новая книга',
      subtitle: subtitle.trim(),
      author: author.trim(),
      status: 'draft',
      archived: false,
      cover,
      targetWords: 30000,
      createdAt: now,
      updatedAt: now,
      timeSpentSeconds: 0,
      parts: [{ id: uid('part'), title: 'Часть I', order: 0, collapsed: false }],
      chapters: [
        {
          id: firstChapterId,
          partId: null,
          title: 'Глава 1',
          content: '<p></p>',
          order: 0,
          wordCount: 0,
          updatedAt: now,
          versions: [],
        },
      ],
      characters: [],
      storylines: [{ id: uid('sl'), name: 'Основная линия', color: '#007AFF' }],
      storyNodes: [],
      storyEdges: [],
      timelineEvents: [],
      worldCategories: ['Локации', 'Организации', 'История', 'Культуры', 'Технологии', 'Предметы', 'Термины'],
      worldArticles: [],
      worldConnections: [],
      notes: [],
    };
    // Attach first chapter to first part
    newBook.chapters[0].partId = newBook.parts[0].id;

    set((s) => ({ books: [newBook, ...s.books] }));
    scheduleSave(get, set);
    return newBook;
  },

  renameBook: (bookId, title, subtitle) => {
    set((s) => ({
      books: s.books.map((b) =>
        b.id === bookId
          ? { ...b, title: title.trim() || b.title, subtitle: subtitle ?? b.subtitle, updatedAt: Date.now() }
          : b
      ),
    }));
    scheduleSave(get, set);
  },

  updateBookCover: (bookId, cover) => {
    set((s) => ({
      books: s.books.map((b) => (b.id === bookId ? { ...b, cover, updatedAt: Date.now() } : b)),
    }));
    scheduleSave(get, set);
  },

  duplicateBook: (bookId) => {
    const orig = get().books.find((b) => b.id === bookId);
    if (!orig) return;
    const now = Date.now();
    const clone: Book = {
      ...structuredClone(orig),
      id: uid('book'),
      title: `${orig.title} (копия)`,
      createdAt: now,
      updatedAt: now,
    };
    set((s) => ({ books: [clone, ...s.books] }));
    scheduleSave(get, set);
  },

  toggleArchiveBook: (bookId) => {
    set((s) => ({
      books: s.books.map((b) =>
        b.id === bookId ? { ...b, archived: !b.archived, updatedAt: Date.now() } : b
      ),
    }));
    scheduleSave(get, set);
  },

  deleteBook: (bookId) => {
    set((s) => ({
      books: s.books.filter((b) => b.id !== bookId),
      activeBookId: s.activeBookId === bookId ? null : s.activeBookId,
    }));
    scheduleSave(get, set);
  },

  updateBookTarget: (bookId, targetWords) => {
    set((s) => ({
      books: s.books.map((b) => (b.id === bookId ? { ...b, targetWords } : b)),
    }));
    scheduleSave(get, set);
  },

  tickBookTime: (bookId, seconds) => {
    const today = getTodayKey();
    set((s) => {
      const prevLog = s.writingLogs[today] ?? { date: today, wordsWritten: 0, minutesSpent: 0 };
      return {
        books: s.books.map((b) =>
          b.id === bookId ? { ...b, timeSpentSeconds: (b.timeSpentSeconds ?? 0) + seconds } : b
        ),
        writingLogs: {
          ...s.writingLogs,
          [today]: {
            ...prevLog,
            minutesSpent: prevLog.minutesSpent + seconds / 60,
          },
        },
      };
    });
    scheduleSave(get, set);
  },

  createPart: (bookId, title) => {
    set((s) => ({
      books: s.books.map((b) => {
        if (b.id !== bookId) return b;
        const order = b.parts.length;
        return {
          ...b,
          updatedAt: Date.now(),
          parts: [
            ...b.parts,
            { id: uid('part'), title: title?.trim() || `Часть ${order + 1}`, order, collapsed: false },
          ],
        };
      }),
    }));
    scheduleSave(get, set);
  },

  renamePart: (bookId, partId, title) => {
    set((s) => ({
      books: s.books.map((b) =>
        b.id === bookId
          ? {
              ...b,
              parts: b.parts.map((p) => (p.id === partId ? { ...p, title: title.trim() || p.title } : p)),
            }
          : b
      ),
    }));
    scheduleSave(get, set);
  },

  togglePartCollapsed: (bookId, partId) => {
    set((s) => ({
      books: s.books.map((b) =>
        b.id === bookId
          ? {
              ...b,
              parts: b.parts.map((p) => (p.id === partId ? { ...p, collapsed: !p.collapsed } : p)),
            }
          : b
      ),
    }));
    scheduleSave(get, set);
  },

  deletePart: (bookId, partId) => {
    set((s) => ({
      books: s.books.map((b) =>
        b.id === bookId
          ? {
              ...b,
              parts: b.parts.filter((p) => p.id !== partId),
              chapters: b.chapters.map((c) => (c.partId === partId ? { ...c, partId: null } : c)),
            }
          : b
      ),
    }));
    scheduleSave(get, set);
  },

  createChapter: (bookId, partId, title) => {
    const now = Date.now();
    const book = get().books.find((b) => b.id === bookId);
    const sameGroupCount = book ? book.chapters.filter((c) => c.partId === partId).length : 0;
    const newChapter: Chapter = {
      id: uid('ch'),
      partId,
      title: title?.trim() || `Глава ${(book?.chapters.length ?? 0) + 1}`,
      content: '<p></p>',
      order: sameGroupCount,
      wordCount: 0,
      updatedAt: now,
      versions: [],
    };
    set((s) => ({
      books: s.books.map((b) =>
        b.id === bookId ? { ...b, updatedAt: now, chapters: [...b.chapters, newChapter] } : b
      ),
      activeChapterId: newChapter.id,
    }));
    scheduleSave(get, set);
    return newChapter;
  },

  updateChapter: (bookId, chapterId, patch, forceSnapshot = false) => {
    const now = Date.now();
    const today = getTodayKey();
    let wordDelta = 0;

    set((s) => {
      const nextBooks = s.books.map((b) => {
        if (b.id !== bookId) return b;
        return {
          ...b,
          updatedAt: now,
          chapters: b.chapters.map((c) => {
            if (c.id !== chapterId) return c;
            const nextTitle = patch.title !== undefined ? patch.title : c.title;
            const nextContent = patch.content !== undefined ? patch.content : c.content;
            const nextWords = countWords(nextContent);
            if (nextWords > c.wordCount) {
              wordDelta = nextWords - c.wordCount;
            }

            let versions = c.versions;
            if (
              patch.content !== undefined &&
              (forceSnapshot || shouldCreateVersionSnapshot(c, nextTitle, nextContent))
            ) {
              versions = [
                {
                  id: uid('ver'),
                  createdAt: now,
                  title: c.title,
                  content: c.content,
                  wordCount: c.wordCount,
                },
                ...c.versions,
              ].slice(0, 25);
            }

            return {
              ...c,
              title: nextTitle,
              content: nextContent,
              wordCount: nextWords,
              updatedAt: now,
              versions,
            };
          }),
        };
      });

      const prevLog = s.writingLogs[today] ?? { date: today, wordsWritten: 0, minutesSpent: 0 };
      const nextLogs =
        wordDelta > 0
          ? {
              ...s.writingLogs,
              [today]: {
                ...prevLog,
                wordsWritten: prevLog.wordsWritten + wordDelta,
              },
            }
          : s.writingLogs;

      return { books: nextBooks, writingLogs: nextLogs };
    });

    scheduleSave(get, set);
  },

  deleteChapter: (bookId, chapterId) => {
    set((s) => {
      const book = s.books.find((b) => b.id === bookId);
      const remaining = book ? book.chapters.filter((c) => c.id !== chapterId) : [];
      return {
        books: s.books.map((b) =>
          b.id === bookId ? { ...b, updatedAt: Date.now(), chapters: remaining } : b
        ),
        activeChapterId:
          s.activeChapterId === chapterId ? (remaining[0]?.id ?? null) : s.activeChapterId,
      };
    });
    scheduleSave(get, set);
  },

  duplicateChapter: (bookId, chapterId) => {
    const now = Date.now();
    let createdId: string | null = null;
    set((s) => ({
      books: s.books.map((b) => {
        if (b.id !== bookId) return b;
        const orig = b.chapters.find((c) => c.id === chapterId);
        if (!orig) return b;
        createdId = uid('ch');
        const copy: Chapter = {
          ...structuredClone(orig),
          id: createdId,
          title: `${orig.title} (копия)`,
          order: orig.order + 1,
          updatedAt: now,
        };
        return { ...b, updatedAt: now, chapters: [...b.chapters, copy] };
      }),
      ...(createdId ? { activeChapterId: createdId } : {}),
    }));
    scheduleSave(get, set);
  },

  reorderChapter: (bookId, draggedId, targetId, targetPartId) => {
    set((s) => ({
      books: s.books.map((b) =>
        b.id === bookId
          ? {
              ...b,
              updatedAt: Date.now(),
              chapters: reorderChaptersInGroup(b.chapters, draggedId, targetId, targetPartId),
            }
          : b
      ),
    }));
    scheduleSave(get, set);
  },

  createManualVersion: (bookId, chapterId, label) => {
    const now = Date.now();
    set((s) => ({
      books: s.books.map((b) =>
        b.id === bookId
          ? {
              ...b,
              chapters: b.chapters.map((c) =>
                c.id === chapterId
                  ? {
                      ...c,
                      versions: [
                        {
                          id: uid('ver'),
                          createdAt: now,
                          title: c.title,
                          content: c.content,
                          wordCount: c.wordCount,
                          label: label?.trim() || 'Сохранённая версия',
                        },
                        ...c.versions,
                      ].slice(0, 30),
                    }
                  : c
              ),
            }
          : b
      ),
    }));
    scheduleSave(get, set);
  },

  restoreChapterVersion: (bookId, chapterId, versionId) => {
    const now = Date.now();
    set((s) => ({
      books: s.books.map((b) =>
        b.id === bookId
          ? {
              ...b,
              updatedAt: now,
              chapters: b.chapters.map((c) => {
                if (c.id !== chapterId) return c;
                const ver = c.versions.find((v) => v.id === versionId);
                if (!ver) return c;
                return {
                  ...c,
                  title: ver.title,
                  content: ver.content,
                  wordCount: ver.wordCount,
                  updatedAt: now,
                  versions: [
                    {
                      id: uid('ver'),
                      createdAt: now,
                      title: c.title,
                      content: c.content,
                      wordCount: c.wordCount,
                      label: 'Перед восстановлением',
                    },
                    ...c.versions,
                  ].slice(0, 30),
                };
              }),
            }
          : b
      ),
    }));
    scheduleSave(get, set);
  },

  createCharacter: (bookId, initial = {}) => {
    const now = Date.now();
    const char: Character = {
      id: uid('char'),
      name: initial.name?.trim() || 'Новый персонаж',
      role: initial.role?.trim() || 'Роль в истории',
      shortDescription: initial.shortDescription?.trim() || 'Короткое описание характера или роли.',
      avatarUrl: initial.avatarUrl,
      gallery: initial.avatarUrl ? [initial.avatarUrl] : [],
      updatedAt: now,
      sections: {
        biography: '',
        appearance: '',
        personality: '',
        motivation: '',
        relationshipsText: '',
        arc: '',
        appearances: '',
        notes: '',
        ...(initial.sections ?? {}),
      },
    };
    set((s) => ({
      books: s.books.map((b) =>
        b.id === bookId ? { ...b, updatedAt: now, characters: [...b.characters, char] } : b
      ),
      activeCharacterId: char.id,
    }));
    scheduleSave(get, set);
    return char;
  },

  updateCharacter: (bookId, charId, patch) => {
    const now = Date.now();
    set((s) => ({
      books: s.books.map((b) =>
        b.id === bookId
          ? {
              ...b,
              updatedAt: now,
              characters: b.characters.map((ch) =>
                ch.id === charId
                  ? {
                      ...ch,
                      ...patch,
                      sections: patch.sections ? { ...ch.sections, ...patch.sections } : ch.sections,
                      updatedAt: now,
                    }
                  : ch
              ),
            }
          : b
      ),
    }));
    scheduleSave(get, set);
  },

  deleteCharacter: (bookId, charId) => {
    set((s) => {
      const book = s.books.find((b) => b.id === bookId);
      const remaining = book ? book.characters.filter((c) => c.id !== charId) : [];
      return {
        books: s.books.map((b) =>
          b.id === bookId ? { ...b, updatedAt: Date.now(), characters: remaining } : b
        ),
        activeCharacterId:
          s.activeCharacterId === charId ? (remaining[0]?.id ?? null) : s.activeCharacterId,
      };
    });
    scheduleSave(get, set);
  },

  setStoryNodes: (bookId, nodes) => {
    set((s) => ({
      books: s.books.map((b) => (b.id === bookId ? { ...b, storyNodes: nodes, updatedAt: Date.now() } : b)),
    }));
    scheduleSave(get, set);
  },

  setStoryEdges: (bookId, edges) => {
    set((s) => ({
      books: s.books.map((b) => (b.id === bookId ? { ...b, storyEdges: edges, updatedAt: Date.now() } : b)),
    }));
    scheduleSave(get, set);
  },

  addStoryline: (bookId, name, color) => {
    set((s) => ({
      books: s.books.map((b) =>
        b.id === bookId
          ? { ...b, storylines: [...b.storylines, { id: uid('sl'), name: name.trim() || 'Сюжетная линия', color }] }
          : b
      ),
    }));
    scheduleSave(get, set);
  },

  addTimelineEvent: (bookId, event) => {
    set((s) => ({
      books: s.books.map((b) =>
        b.id === bookId
          ? {
              ...b,
              updatedAt: Date.now(),
              timelineEvents: [
                ...b.timelineEvents,
                { ...event, id: uid('tl'), order: b.timelineEvents.length },
              ],
            }
          : b
      ),
    }));
    scheduleSave(get, set);
  },

  updateTimelineEvent: (bookId, eventId, patch) => {
    set((s) => ({
      books: s.books.map((b) =>
        b.id === bookId
          ? {
              ...b,
              timelineEvents: b.timelineEvents.map((ev) => (ev.id === eventId ? { ...ev, ...patch } : ev)),
            }
          : b
      ),
    }));
    scheduleSave(get, set);
  },

  deleteTimelineEvent: (bookId, eventId) => {
    set((s) => ({
      books: s.books.map((b) =>
        b.id === bookId
          ? { ...b, timelineEvents: b.timelineEvents.filter((ev) => ev.id !== eventId) }
          : b
      ),
    }));
    scheduleSave(get, set);
  },

  addWorldCategory: (bookId, category) => {
    const clean = category.trim();
    if (!clean) return;
    set((s) => ({
      books: s.books.map((b) =>
        b.id === bookId && !b.worldCategories.includes(clean)
          ? { ...b, worldCategories: [...b.worldCategories, clean] }
          : b
      ),
    }));
    scheduleSave(get, set);
  },

  createWorldArticle: (bookId, category, title) => {
    const now = Date.now();
    const article: WorldArticle = {
      id: uid('wa'),
      title: title?.trim() || 'Новая статья',
      category,
      summary: '',
      content: '<p></p>',
      linkedIds: [],
      updatedAt: now,
    };
    set((s) => ({
      books: s.books.map((b) =>
        b.id === bookId ? { ...b, updatedAt: now, worldArticles: [article, ...b.worldArticles] } : b
      ),
      activeWorldArticleId: article.id,
    }));
    scheduleSave(get, set);
    return article;
  },

  updateWorldArticle: (bookId, articleId, patch) => {
    const now = Date.now();
    set((s) => ({
      books: s.books.map((b) =>
        b.id === bookId
          ? {
              ...b,
              updatedAt: now,
              worldArticles: b.worldArticles.map((a) =>
                a.id === articleId ? { ...a, ...patch, updatedAt: now } : a
              ),
            }
          : b
      ),
    }));
    scheduleSave(get, set);
  },

  deleteWorldArticle: (bookId, articleId) => {
    set((s) => {
      const book = s.books.find((b) => b.id === bookId);
      const remaining = book ? book.worldArticles.filter((a) => a.id !== articleId) : [];
      return {
        books: s.books.map((b) =>
          b.id === bookId
            ? {
                ...b,
                worldArticles: remaining,
                worldConnections: b.worldConnections.filter(
                  (c) => c.fromId !== articleId && c.toId !== articleId
                ),
              }
            : b
        ),
        activeWorldArticleId:
          s.activeWorldArticleId === articleId ? (remaining[0]?.id ?? null) : s.activeWorldArticleId,
      };
    });
    scheduleSave(get, set);
  },

  addWorldConnection: (bookId, conn) => {
    set((s) => ({
      books: s.books.map((b) =>
        b.id === bookId
          ? { ...b, worldConnections: [...b.worldConnections, { ...conn, id: uid('wc') }] }
          : b
      ),
    }));
    scheduleSave(get, set);
  },

  deleteWorldConnection: (bookId, connId) => {
    set((s) => ({
      books: s.books.map((b) =>
        b.id === bookId
          ? { ...b, worldConnections: b.worldConnections.filter((c) => c.id !== connId) }
          : b
      ),
    }));
    scheduleSave(get, set);
  },

  createNote: (bookId, kind = 'note') => {
    const now = Date.now();
    const note: NoteItem = {
      id: uid('note'),
      title: '',
      kind,
      body: '',
      checklist: kind === 'checklist' ? [{ id: uid('chk'), text: '', done: false }] : [],
      tags: [],
      pinned: false,
      archived: false,
      createdAt: now,
      updatedAt: now,
    };
    set((s) => ({
      books: s.books.map((b) =>
        b.id === bookId ? { ...b, updatedAt: now, notes: [note, ...b.notes] } : b
      ),
      activeNoteId: note.id,
    }));
    scheduleSave(get, set);
    return note;
  },

  updateNote: (bookId, noteId, patch) => {
    const now = Date.now();
    set((s) => ({
      books: s.books.map((b) =>
        b.id === bookId
          ? {
              ...b,
              updatedAt: now,
              notes: b.notes.map((n) => (n.id === noteId ? { ...n, ...patch, updatedAt: now } : n)),
            }
          : b
      ),
    }));
    scheduleSave(get, set);
  },

  deleteNote: (bookId, noteId) => {
    set((s) => {
      const book = s.books.find((b) => b.id === bookId);
      const remaining = book ? book.notes.filter((n) => n.id !== noteId) : [];
      return {
        books: s.books.map((b) =>
          b.id === bookId ? { ...b, updatedAt: Date.now(), notes: remaining } : b
        ),
        activeNoteId: s.activeNoteId === noteId ? (remaining[0]?.id ?? null) : s.activeNoteId,
      };
    });
    scheduleSave(get, set);
  },

  updateSettings: (patch) => {
    set((s) => ({
      settings: {
        ...s.settings,
        ...patch,
        editor: patch.editor ? { ...s.settings.editor, ...patch.editor } : s.settings.editor,
        reader: patch.reader ? { ...s.settings.reader, ...patch.reader } : s.settings.reader,
      },
    }));
    scheduleSave(get, set);
  },
}));
