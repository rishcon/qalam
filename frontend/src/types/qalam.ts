export type ThemeMode = 'light' | 'dark' | 'system';

export type BookSection = 'manuscript' | 'story' | 'characters' | 'world' | 'notes';

export type ManuscriptFont = 'literata' | 'system-serif' | 'system-sans';

export interface EditorSettings {
  fontFamily: ManuscriptFont;
  fontSize: number; // default 19
  lineHeight: number; // default 1.8
  maxWidth: number; // default 720 (between 680 and 760)
}

export interface ReaderSettings {
  fontFamily: ManuscriptFont;
  fontSize: number;
  lineHeight: number;
  maxWidth: number;
  theme: 'match' | 'paper' | 'sepia' | 'night';
}

export interface AppSettings {
  theme: ThemeMode;
  dailyWordGoal: number;
  editor: EditorSettings;
  reader: ReaderSettings;
  telegramInboxEnabled: boolean;
}

export type BookStatus = 'draft' | 'editing' | 'completed' | 'archived';

export type CoverStyle =
  | { kind: 'image'; url: string }
  | { kind: 'typographic'; palette: 'obsidian' | 'ivory' | 'slate' | 'forest' | 'terracotta' };

export interface ChapterVersion {
  id: string;
  createdAt: number;
  title: string;
  content: string;
  wordCount: number;
  label?: string;
}

export interface Chapter {
  id: string;
  partId: string | null;
  title: string;
  content: string; // HTML from Tiptap
  order: number;
  wordCount: number;
  updatedAt: number;
  versions: ChapterVersion[];
}

export interface ManuscriptPart {
  id: string;
  title: string;
  order: number;
  collapsed?: boolean;
}

export interface CharacterRelation {
  characterId: string;
  label: string;
}

export interface CharacterSections {
  biography: string;
  appearance: string;
  personality: string;
  motivation: string;
  relationshipsText: string;
  arc: string;
  appearances: string;
  notes: string;
}

export interface Character {
  id: string;
  name: string;
  role: string;
  shortDescription: string;
  avatarUrl?: string;
  sections: CharacterSections;
  gallery: string[];
  updatedAt: number;
}

export interface Storyline {
  id: string;
  name: string;
  color: string;
}

export interface StoryNodeData {
  kind: 'scene' | 'note' | 'group';
  title: string;
  body: string;
  storylineId?: string;
  chapterId?: string;
  dateLabel?: string;
  width?: number;
  height?: number;
  [key: string]: unknown;
}

export interface StoryNode {
  id: string;
  type: 'storyCard' | 'storyNote' | 'storyGroup';
  position: { x: number; y: number };
  data: StoryNodeData;
  parentId?: string;
  style?: { width?: number; height?: number };
}

export interface StoryEdge {
  id: string;
  source: string;
  target: string;
  label?: string;
}

export interface TimelineEvent {
  id: string;
  title: string;
  dateLabel: string;
  description: string;
  storylineId?: string;
  chapterId?: string;
  order: number;
}

export type DefaultWorldCategory =
  | 'Локации'
  | 'Организации'
  | 'История'
  | 'Культуры'
  | 'Технологии'
  | 'Предметы'
  | 'Термины';

export interface WorldArticle {
  id: string;
  title: string;
  category: string;
  summary: string;
  content: string; // HTML or structured rich text
  coverImage?: string;
  linkedIds: string[]; // other world articles, characters, or timeline events
  updatedAt: number;
}

export interface WorldConnection {
  id: string;
  fromId: string;
  toId: string;
  label: string;
}

export type NoteKind = 'note' | 'idea' | 'dialogue' | 'checklist' | 'link' | 'inbox';

export interface ChecklistEntry {
  id: string;
  text: string;
  done: boolean;
}

export interface NoteItem {
  id: string;
  title: string;
  kind: NoteKind;
  body: string;
  checklist: ChecklistEntry[];
  linkUrl?: string;
  imageUrl?: string;
  tags: string[];
  pinned: boolean;
  archived: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface Book {
  id: string;
  title: string;
  subtitle: string;
  author: string;
  status: BookStatus;
  archived: boolean;
  cover: CoverStyle;
  targetWords: number;
  createdAt: number;
  updatedAt: number;
  parts: ManuscriptPart[];
  chapters: Chapter[];
  characters: Character[];
  storylines: Storyline[];
  storyNodes: StoryNode[];
  storyEdges: StoryEdge[];
  timelineEvents: TimelineEvent[];
  worldCategories: string[];
  worldArticles: WorldArticle[];
  worldConnections: WorldConnection[];
  notes: NoteItem[];
  timeSpentSeconds: number;
}

export interface WritingDayLog {
  date: string; // YYYY-MM-DD
  /** Net words for the day: added minus deleted. May be negative. */
  wordsWritten: number;
  /** Words added during the day (gross). */
  wordsAdded?: number;
  /** Words removed during the day (gross). */
  wordsDeleted?: number;
  /** Active writing minutes (only counted while the author interacts with the app). */
  minutesSpent: number;
}

export interface CursorState {
  from: number;
  to: number;
  scrollTop: number;
}

/** Lightweight UI state persisted separately from the workspace. */
export interface PersistedUiState {
  activeBookId: string | null;
  sectionByBook: Record<string, BookSection>;
  chapterByBook: Record<string, string>;
  cursorByChapter: Record<string, CursorState>;
  sidebarOpen: boolean;
}

export const WORKSPACE_SCHEMA_VERSION = 2;

export interface QalamPersistedState {
  version: number;
  hasInitialized: boolean;
  books: Book[];
  writingLogs: Record<string, WritingDayLog>;
  settings: AppSettings;
  /** Wall-clock time when this state was serialized. Used to pick the newest copy. */
  savedAt?: number;
  /**
   * What the server already has (see sync/records.ts). Saved in the same record as the
   * books so that data and sync bookkeeping can never get out of step after a crash.
   */
  syncMeta?: SyncMetaState;
}

export interface SyncMetaState {
  cursor: number;
  shadow: Record<string, { rev: number; hash: string | null }>;
  orphans: {
    id: string;
    type: string;
    book_id: string | null;
    rev: number;
    seq: number;
    deleted: boolean;
    data: Record<string, unknown>;
  }[];
}
