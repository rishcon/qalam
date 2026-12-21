import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertCircle,
  BookMarked,
  BookOpen,
  Check,
  ChevronLeft,
  Download,
  FileText,
  GitBranch,
  Globe2,
  Library,
  Maximize2,
  CloudOff,
  MoreHorizontal,
  PanelLeft,
  Plus,
  Search,
  Settings,
  Sparkles,
  StickyNote,
  Users,
} from 'lucide-react';
import { useQalamStore } from '../../store/useQalamStore';
import { useSyncStore } from '../../sync/service';
import type { Book, BookSection } from '../../types/qalam';
import { exportBookToMarkdown, getTodayKey } from '../../utils/text';
import { getSortedChapters } from '../../utils/manuscript';
import {
  MenuAction,
  QBottomSheet,
  QButton,
  QContextMenu,
  QEmptyState,
  SPRING_GENTLE,
  SPRING_SNAPPY,
} from '../ui/Primitives';
import { ManuscriptSidebar } from '../editor/ManuscriptSidebar';
import { ManuscriptEditor } from '../editor/ManuscriptEditor';
import { ReadingModeView } from '../editor/ReadingModeView';
import { CharactersView } from '../characters/CharactersView';
import { StoryView } from '../story/StoryView';
import { WorldView } from '../world/WorldView';
import { NotesView } from '../notes/NotesView';
import { AIAssistantPanel } from '../ai/AIAssistantPanel';

interface BookWorkspaceProps {
  book: Book;
  isMobile: boolean;
}

const NAV_ITEMS: Array<{ id: BookSection; label: string; icon: React.ReactNode }> = [
  { id: 'manuscript', label: 'Рукопись', icon: <FileText className="w-[17px] h-[17px]" /> },
  { id: 'story', label: 'Сюжет', icon: <GitBranch className="w-[17px] h-[17px]" /> },
  { id: 'characters', label: 'Персонажи', icon: <Users className="w-[17px] h-[17px]" /> },
  { id: 'world', label: 'Мир', icon: <Globe2 className="w-[17px] h-[17px]" /> },
  { id: 'notes', label: 'Заметки', icon: <StickyNote className="w-[17px] h-[17px]" /> },
];

export const BookWorkspace: React.FC<BookWorkspaceProps> = ({ book, isMobile }) => {
  const activeSection = useQalamStore((s) => s.activeSection);
  const activeChapterId = useQalamStore((s) => s.activeChapterId);
  const sidebarOpen = useQalamStore((s) => s.sidebarOpen);
  const aiDrawerOpen = useQalamStore((s) => s.aiDrawerOpen);
  const focusMode = useQalamStore((s) => s.focusMode);
  const readingMode = useQalamStore((s) => s.readingMode);
  const saveState = useQalamStore((s) => s.saveState);
  const settings = useQalamStore((s) => s.settings);
  const writingLogs = useQalamStore((s) => s.writingLogs);

  const closeBook = useQalamStore((s) => s.closeBook);
  const setActiveSection = useQalamStore((s) => s.setActiveSection);
  const setSidebarOpen = useQalamStore((s) => s.setSidebarOpen);
  const setAiDrawerOpen = useQalamStore((s) => s.setAiDrawerOpen);
  const setFocusMode = useQalamStore((s) => s.setFocusMode);
  const setReadingMode = useQalamStore((s) => s.setReadingMode);
  const setSearchOpen = useQalamStore((s) => s.setSearchOpen);
  const setSettingsOpen = useQalamStore((s) => s.setSettingsOpen);
  const setProgressOpen = useQalamStore((s) => s.setProgressOpen);
  const createChapter = useQalamStore((s) => s.createChapter);
  const tickBookTime = useQalamStore((s) => s.tickBookTime);
  const markActivity = useQalamStore((s) => s.markActivity);
  const saveError = useQalamStore((s) => s.saveError);
  const syncStatus = useSyncStore((s) => s.status);

  const [topMenuOpen, setTopMenuOpen] = useState(false);
  const [mobileChaptersOpen, setMobileChaptersOpen] = useState(false);
  const [mobileMoreOpen, setMobileMoreOpen] = useState(false);
  const [aiSelectedText, setAiSelectedText] = useState('');
  const [pendingReplacement, setPendingReplacement] = useState<{
    replaceOriginal: string;
    replacement: string;
  } | null>(null);

  // Writing time counts only while the author is actually interacting.
  useEffect(() => {
    markActivity();
    const onActivity = () => markActivity();
    window.addEventListener('keydown', onActivity);
    window.addEventListener('pointerdown', onActivity);
    window.addEventListener('wheel', onActivity, { passive: true });
    return () => {
      window.removeEventListener('keydown', onActivity);
      window.removeEventListener('pointerdown', onActivity);
      window.removeEventListener('wheel', onActivity);
    };
  }, [markActivity]);

  // Track active writing time every 30s
  useEffect(() => {
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') {
        tickBookTime(book.id, 30);
      }
    }, 30_000);
    return () => clearInterval(timer);
  }, [book.id, tickBookTime]);

  const sortedChapters = getSortedChapters(book);
  const activeChapter =
    book.chapters.find((c) => c.id === activeChapterId) ?? sortedChapters[0] ?? null;

  // Compact Progress Ring calc for top bar button
  const todayWords = writingLogs[getTodayKey()]?.wordsWritten ?? 0;
  const ringPct = Math.min(1, todayWords / Math.max(50, settings.dailyWordGoal));
  const ringR = 8;
  const ringC = 2 * Math.PI * ringR;

  const handleExportMd = () => {
    const md = exportBookToMarkdown(book);
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${book.title.replace(/[^\p{L}\p{N}]+/gu, '-').toLowerCase() || 'book'}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const topActions: MenuAction[] = [
    {
      id: 'read',
      label: 'Режим чтения',
      icon: <BookOpen className="w-4 h-4" />,
      onSelect: () => setReadingMode(true),
    },
    {
      id: 'focus',
      label: 'Режим концентрации',
      icon: <Maximize2 className="w-4 h-4" />,
      onSelect: () => setFocusMode(!focusMode),
    },
    {
      id: 'ai',
      label: 'Ассистент автора',
      icon: <Sparkles className="w-4 h-4" />,
      onSelect: () => setAiDrawerOpen(true),
    },
    {
      id: 'export',
      label: 'Экспорт в Markdown',
      icon: <Download className="w-4 h-4" />,
      dividerBefore: true,
      onSelect: handleExportMd,
    },
    {
      id: 'settings',
      label: 'Настройки',
      icon: <Settings className="w-4 h-4" />,
      onSelect: () => setSettingsOpen(true),
    },
  ];

  // On mobile inside manuscript editor, hide bottom bar to maximize writing area
  const hideMobileTabBar = isMobile && activeSection === 'manuscript' && Boolean(activeChapter);

  return (
    <div className="h-screen w-screen flex flex-col bg-[var(--q-bg)] text-[var(--q-text)] overflow-hidden">
      {/* Minimal Top Bar (Hidden in Focus Mode) */}
      <AnimatePresence initial={false}>
        {!focusMode && (
          <motion.header
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.16 }}
            className="h-[52px] px-3 sm:px-5 border-b border-[var(--q-divider)] bg-[var(--q-surface)]/85 backdrop-blur-md flex items-center justify-between gap-3 shrink-0 z-30 pt-safe"
          >
            {/* Left: Library Back + Sidebar Toggle */}
            <div className="flex items-center gap-1 sm:gap-2 min-w-0">
              <button
                type="button"
                onClick={closeBook}
                aria-label="Вернуться в библиотеку"
                className="min-h-[40px] sm:min-h-[34px] px-2 rounded-[9px] inline-flex items-center gap-1 text-[14px] font-medium text-[var(--q-accent)] hover:bg-[var(--q-accent-soft)]/50 transition-colors active:scale-95 shrink-0"
              >
                <ChevronLeft className="w-4 h-4" />
                <span className="hidden sm:inline">Библиотека</span>
              </button>

              {!isMobile && (
                <button
                  type="button"
                  aria-label={sidebarOpen ? 'Скрыть боковую панель' : 'Показать боковую панель'}
                  onClick={() => setSidebarOpen(!sidebarOpen)}
                  className={`w-8 h-8 rounded-[8px] flex items-center justify-center transition-colors ${
                    sidebarOpen
                      ? 'text-[var(--q-text)] bg-[var(--q-surface-secondary)]'
                      : 'text-[var(--q-text-secondary)] hover:text-[var(--q-text)] hover:bg-[var(--q-surface-secondary)]'
                  }`}
                >
                  <PanelLeft className="w-4 h-4" />
                </button>
              )}

              {isMobile && activeSection === 'manuscript' && (
                <button
                  type="button"
                  aria-label="Главы книги"
                  onClick={() => setMobileChaptersOpen(true)}
                  className="min-w-[44px] min-h-[44px] rounded-[10px] flex items-center justify-center text-[var(--q-text)] hover:bg-[var(--q-surface-secondary)]"
                >
                  <BookMarked className="w-4 h-4" />
                </button>
              )}
            </div>

            {/* Center: Book Title + Quiet Save Indicator */}
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="text-[14.5px] font-semibold text-[var(--q-text)] truncate max-w-[160px] sm:max-w-[300px]">
                {book.title}
              </span>
              {saveState === 'error' ? (
                <span
                  role="alert"
                  title={saveError ?? undefined}
                  className="inline-flex items-center gap-1 text-[12px] font-medium text-[var(--q-danger)]"
                >
                  <AlertCircle className="w-3 h-3" />
                  <span className="hidden sm:inline">Не сохранено · повтор…</span>
                </span>
              ) : (
                saveState !== 'idle' && (
                  <span className="hidden sm:inline-flex items-center gap-1 text-[12px] text-[var(--q-text-secondary)]">
                    {saveState === 'saved' && <Check className="w-3 h-3 text-[var(--q-success)]" />}
                    <span>{saveState === 'saving' ? 'Сохранение…' : 'Сохранено'}</span>
                  </span>
                )
              )}
              {(syncStatus === 'offline' || syncStatus === 'error') && (
                <span
                  title={
                    syncStatus === 'offline'
                      ? 'Нет связи с сервером. Изменения сохранены на устройстве и отправятся позже.'
                      : 'Не удалось синхронизировать. Повтор автоматически.'
                  }
                  className={`inline-flex items-center ${syncStatus === 'error' ? 'text-[var(--q-danger)]' : 'text-[var(--q-text-secondary)]'}`}
                >
                  <CloudOff className="w-3.5 h-3.5" aria-label="Не синхронизировано" />
                </span>
              )}
            </div>

            {/* Right: Progress Ring + Search + Context Menu */}
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                aria-label="Прогресс написания"
                title="Прогресс книги"
                onClick={() => setProgressOpen(true)}
                className="min-w-[40px] min-h-[40px] sm:min-w-[34px] sm:min-h-[34px] rounded-[9px] flex items-center justify-center hover:bg-[var(--q-surface-secondary)] transition-colors"
              >
                <svg className="w-5 h-5 -rotate-90" viewBox="0 0 20 20">
                  <circle
                    cx="10"
                    cy="10"
                    r={ringR}
                    fill="none"
                    stroke="var(--q-divider)"
                    strokeWidth="2.4"
                  />
                  <circle
                    cx="10"
                    cy="10"
                    r={ringR}
                    fill="none"
                    stroke="var(--q-accent)"
                    strokeWidth="2.4"
                    strokeLinecap="round"
                    strokeDasharray={ringC}
                    strokeDashoffset={ringC * (1 - ringPct)}
                  />
                </svg>
              </button>

              <button
                type="button"
                aria-label="Поиск по книге"
                title="Поиск (Cmd/Ctrl+K)"
                onClick={() => setSearchOpen(true)}
                className="min-w-[40px] min-h-[40px] sm:min-w-[34px] sm:min-h-[34px] rounded-[9px] flex items-center justify-center text-[var(--q-text-secondary)] hover:text-[var(--q-text)] hover:bg-[var(--q-surface-secondary)] transition-colors"
              >
                <Search className="w-4 h-4" />
              </button>

              <div className="relative">
                <button
                  type="button"
                  aria-label="Меню книги"
                  onClick={() => setTopMenuOpen((v) => !v)}
                  className="min-w-[40px] min-h-[40px] sm:min-w-[34px] sm:min-h-[34px] rounded-[9px] flex items-center justify-center text-[var(--q-text-secondary)] hover:text-[var(--q-text)] hover:bg-[var(--q-surface-secondary)] transition-colors"
                >
                  <MoreHorizontal className="w-4 h-4" />
                </button>
                <QContextMenu
                  open={topMenuOpen}
                  onClose={() => setTopMenuOpen(false)}
                  actions={topActions}
                />
              </div>
            </div>
          </motion.header>
        )}
      </AnimatePresence>

      {/* Main Content Area */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        {/* Desktop Collapsible Left Sidebar */}
        <AnimatePresence initial={false}>
          {!isMobile && !focusMode && sidebarOpen && (
            <motion.aside
              initial={{ width: 0, opacity: 0 }}
              animate={{ width: 256, opacity: 1 }}
              exit={{ width: 0, opacity: 0 }}
              transition={SPRING_GENTLE}
              className="h-full border-r border-[var(--q-divider)] bg-[var(--q-bg)] flex flex-col overflow-hidden shrink-0"
            >
              <nav aria-label="Разделы книги" className="p-2.5 space-y-0.5">
                {NAV_ITEMS.map((item) => {
                  const active = activeSection === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setActiveSection(item.id)}
                      className={`relative w-full px-3 py-2 rounded-[10px] flex items-center gap-2.5 text-[14px] font-medium transition-colors ${
                        active
                          ? 'text-[var(--q-text)]'
                          : 'text-[var(--q-text-secondary)] hover:text-[var(--q-text)] hover:bg-[var(--q-surface-secondary)]/50'
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="workspace-nav-indicator"
                          transition={SPRING_SNAPPY}
                          className="absolute inset-0 rounded-[10px] bg-[var(--q-surface)] shadow-[var(--q-shadow-sm)] border border-[var(--q-divider)]"
                        />
                      )}
                      <span
                        className={`relative z-10 ${
                          active ? 'text-[var(--q-accent)]' : 'opacity-80'
                        }`}
                      >
                        {item.icon}
                      </span>
                      <span className="relative z-10 truncate">{item.label}</span>
                    </button>
                  );
                })}
              </nav>

              {activeSection === 'manuscript' && (
                <div className="flex-1 min-h-0 pt-2 border-t border-[var(--q-divider)]">
                  <ManuscriptSidebar book={book} />
                </div>
              )}
            </motion.aside>
          )}
        </AnimatePresence>

        {/* Active Section Canvas */}
        <div className="flex-1 flex min-w-0 min-h-0 overflow-hidden">
          {activeSection === 'manuscript' &&
            (activeChapter ? (
              <ManuscriptEditor
                book={book}
                chapter={activeChapter}
                isMobile={isMobile}
                onOpenAiWithSelection={(sel) => {
                  setAiSelectedText(sel);
                  setAiDrawerOpen(true);
                }}
                externalEditorAction={pendingReplacement}
                onClearExternalAction={() => setPendingReplacement(null)}
              />
            ) : (
              <div className="flex-1 bg-[var(--q-surface)] flex items-center justify-center">
                <QEmptyState
                  icon={<FileText className="w-6 h-6" />}
                  title="Нет глав"
                  description="Создайте первую главу, чтобы начать писать рукопись."
                  action={
                    <QButton
                      variant="primary"
                      onClick={() => createChapter(book.id, book.parts[0]?.id ?? null, 'Глава 1')}
                    >
                      <Plus className="w-4 h-4" />
                      Создать главу
                    </QButton>
                  }
                />
              </div>
            ))}

          {activeSection === 'story' && <StoryView book={book} isMobile={isMobile} />}
          {activeSection === 'characters' && <CharactersView book={book} isMobile={isMobile} />}
          {activeSection === 'world' && <WorldView book={book} isMobile={isMobile} />}
          {activeSection === 'notes' && <NotesView book={book} isMobile={isMobile} />}

          {/* Optional Right AI Drawer (Desktop) or Bottom Sheet (Mobile) */}
          <AnimatePresence>
            {aiDrawerOpen && (
              <AIAssistantPanel
                open={aiDrawerOpen}
                onClose={() => setAiDrawerOpen(false)}
                isMobile={isMobile}
                book={book}
                chapter={activeChapter}
                selectedText={aiSelectedText}
                onAcceptSuggestion={(original, proposed) => {
                  setPendingReplacement({ replaceOriginal: original, replacement: proposed });
                }}
              />
            )}
          </AnimatePresence>
        </div>
      </div>

      {/* Mobile Native iOS Bottom Navigation */}
      {isMobile && !focusMode && !hideMobileTabBar && (
        <nav
          aria-label="Мобильная навигация"
          className="fixed bottom-0 inset-x-0 z-30 q-glass border-x-0 border-b-0 border-t border-[var(--q-divider)] pb-safe"
        >
          <div className="grid grid-cols-4 h-14 items-center">
            <MobileTabButton
              active={false}
              label="Книги"
              icon={<Library className="w-5 h-5" />}
              onClick={closeBook}
            />
            <MobileTabButton
              active={activeSection === 'manuscript'}
              label="Рукопись"
              icon={<FileText className="w-5 h-5" />}
              onClick={() => setActiveSection('manuscript')}
            />
            <MobileTabButton
              active={activeSection === 'notes'}
              label="Заметки"
              icon={<StickyNote className="w-5 h-5" />}
              onClick={() => setActiveSection('notes')}
            />
            <MobileTabButton
              active={
                activeSection === 'story' ||
                activeSection === 'characters' ||
                activeSection === 'world'
              }
              label="Ещё"
              icon={<MoreHorizontal className="w-5 h-5" />}
              onClick={() => setMobileMoreOpen(true)}
            />
          </div>
        </nav>
      )}

      {/* Mobile Chapters Bottom Sheet */}
      <QBottomSheet
        open={mobileChaptersOpen}
        onClose={() => setMobileChaptersOpen(false)}
        title="Главы книги"
      >
        <div className="min-h-[45vh]">
          <ManuscriptSidebar book={book} onChapterPicked={() => setMobileChaptersOpen(false)} />
        </div>
      </QBottomSheet>

      {/* Mobile "Ещё" Bottom Sheet */}
      <QBottomSheet
        open={mobileMoreOpen}
        onClose={() => setMobileMoreOpen(false)}
        title={book.title}
      >
        <div className="space-y-1.5">
          {[
            {
              id: 'story',
              label: 'Сюжет и хронология',
              icon: <GitBranch className="w-5 h-5" />,
              onClick: () => setActiveSection('story'),
            },
            {
              id: 'characters',
              label: 'Персонажи',
              icon: <Users className="w-5 h-5" />,
              onClick: () => setActiveSection('characters'),
            },
            {
              id: 'world',
              label: 'Мир книги',
              icon: <Globe2 className="w-5 h-5" />,
              onClick: () => setActiveSection('world'),
            },
            {
              id: 'read',
              label: 'Режим чтения',
              icon: <BookOpen className="w-5 h-5" />,
              onClick: () => setReadingMode(true),
            },
            {
              id: 'ai',
              label: 'Ассистент автора',
              icon: <Sparkles className="w-5 h-5" />,
              onClick: () => setAiDrawerOpen(true),
            },
            {
              id: 'settings',
              label: 'Настройки',
              icon: <Settings className="w-5 h-5" />,
              onClick: () => setSettingsOpen(true),
            },
          ].map((row) => (
            <button
              key={row.id}
              type="button"
              onClick={() => {
                row.onClick();
                setMobileMoreOpen(false);
              }}
              className="w-full min-h-[48px] px-4 rounded-[12px] flex items-center gap-3.5 text-[15.5px] font-medium text-[var(--q-text)] hover:bg-[var(--q-surface-secondary)] active:scale-[0.99] transition-all"
            >
              <span className="text-[var(--q-accent)]">{row.icon}</span>
              <span>{row.label}</span>
            </button>
          ))}
        </div>
      </QBottomSheet>

      {/* Apple Books Reading Mode Overlay */}
      <AnimatePresence>
        {readingMode && (
          <ReadingModeView
            book={book}
            initialChapterId={activeChapter?.id ?? null}
            onClose={() => setReadingMode(false)}
          />
        )}
      </AnimatePresence>
    </div>
  );
};

const MobileTabButton: React.FC<{
  active: boolean;
  label: string;
  icon: React.ReactNode;
  onClick: () => void;
}> = ({ active, label, icon, onClick }) => (
  <button
    type="button"
    onClick={onClick}
    className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 transition-colors active:scale-95 ${
      active ? 'text-[var(--q-accent)]' : 'text-[var(--q-text-secondary)]'
    }`}
  >
    {icon}
    <span className="text-[10.5px] font-medium tracking-tight">{label}</span>
  </button>
);
