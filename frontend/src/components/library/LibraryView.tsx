import React, { useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  Archive,
  BookOpen,
  Copy,
  Edit3,
  Image as ImageIcon,
  LayoutGrid,
  List,
  MoreHorizontal,
  Plus,
  Search,
  Settings,
  Trash2,
  Upload,
} from 'lucide-react';
import { useQalamStore } from '../../store/useQalamStore';
import type { Book, CoverStyle } from '../../types/qalam';
import { COVER_AMBER_DUSK, COVER_BEYOND_SILENCE } from '../../data/demoBook';
import { formatRelativeDateRu, formatWordsRu } from '../../utils/text';
import { getBookWordCount } from '../../utils/manuscript';
import { BookCover, TYPOGRAPHIC_PALETTES } from '../ui/BookCover';
import {
  MenuAction,
  QButton,
  QContextMenu,
  QEmptyState,
  QModal,
  QSegmentedControl,
  SPRING_SNAPPY,
} from '../ui/Primitives';

interface LibraryViewProps {
  isMobile: boolean;
}

export const LibraryView: React.FC<LibraryViewProps> = ({ isMobile }) => {
  const books = useQalamStore((s) => s.books);
  const openBook = useQalamStore((s) => s.openBook);
  const createBook = useQalamStore((s) => s.createBook);
  const renameBook = useQalamStore((s) => s.renameBook);
  const updateBookCover = useQalamStore((s) => s.updateBookCover);
  const duplicateBook = useQalamStore((s) => s.duplicateBook);
  const toggleArchiveBook = useQalamStore((s) => s.toggleArchiveBook);
  const deleteBook = useQalamStore((s) => s.deleteBook);
  const setSettingsOpen = useQalamStore((s) => s.setSettingsOpen);
  const addDemoBook = useQalamStore((s) => s.addDemoBook);

  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [filterScope, setFilterScope] = useState<'active' | 'archived'>('active');
  const [searchVisible, setSearchVisible] = useState(false);
  const [query, setQuery] = useState('');
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);

  // Modals
  const [createOpen, setCreateOpen] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newSubtitle, setNewSubtitle] = useState('');
  const [newCover, setNewCover] = useState<CoverStyle>({ kind: 'typographic', palette: 'slate' });

  const [renameTarget, setRenameTarget] = useState<Book | null>(null);
  const [renameTitle, setRenameTitle] = useState('');
  const [renameSubtitle, setRenameSubtitle] = useState('');

  const [coverTarget, setCoverTarget] = useState<Book | null>(null);
  const [editCover, setEditCover] = useState<CoverStyle>({ kind: 'typographic', palette: 'slate' });

  const [deleteTarget, setDeleteTarget] = useState<Book | null>(null);

  const longPressTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const hasArchived = books.some((b) => b.archived);

  const filteredBooks = useMemo(() => {
    return books
      .filter((b) => (filterScope === 'archived' ? b.archived : !b.archived))
      .filter((b) => {
        if (!query.trim()) return true;
        const q = query.toLowerCase();
        return (
          b.title.toLowerCase().includes(q) ||
          b.subtitle.toLowerCase().includes(q) ||
          b.author.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => b.updatedAt - a.updatedAt);
  }, [books, filterScope, query]);

  const handleUploadImage = (file: File, onReady: (cover: CoverStyle) => void) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onReady({ kind: 'image', url: reader.result });
      }
    };
    reader.readAsDataURL(file);
  };

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    const created = createBook({
      title: newTitle,
      subtitle: newSubtitle,
      cover: newCover,
    });
    setCreateOpen(false);
    setNewTitle('');
    setNewSubtitle('');
    setNewCover({ kind: 'typographic', palette: 'slate' });
    openBook(created.id);
  };

  const getBookMenuActions = (book: Book): MenuAction[] => [
    {
      id: 'open',
      label: 'Открыть',
      icon: <BookOpen className="w-4 h-4" />,
      onSelect: () => openBook(book.id),
    },
    {
      id: 'rename',
      label: 'Переименовать',
      icon: <Edit3 className="w-4 h-4" />,
      onSelect: () => {
        setRenameTarget(book);
        setRenameTitle(book.title);
        setRenameSubtitle(book.subtitle);
      },
    },
    {
      id: 'cover',
      label: 'Изменить обложку',
      icon: <ImageIcon className="w-4 h-4" />,
      onSelect: () => {
        setCoverTarget(book);
        setEditCover(book.cover);
      },
    },
    {
      id: 'duplicate',
      label: 'Дублировать',
      icon: <Copy className="w-4 h-4" />,
      onSelect: () => duplicateBook(book.id),
    },
    {
      id: 'archive',
      label: book.archived ? 'Вернуть из архива' : 'Архивировать',
      icon: <Archive className="w-4 h-4" />,
      dividerBefore: true,
      onSelect: () => toggleArchiveBook(book.id),
    },
    {
      id: 'delete',
      label: 'Удалить',
      icon: <Trash2 className="w-4 h-4" />,
      danger: true,
      onSelect: () => setDeleteTarget(book),
    },
  ];

  return (
    <div className="min-h-screen bg-[var(--q-bg)] text-[var(--q-text)] pb-24 md:pb-14">
      {/* Sticky Apple Books-style Header */}
      <header className="sticky top-0 z-30 q-glass border-x-0 border-t-0 border-b border-[var(--q-divider)] pt-safe">
        <div className="max-w-[1200px] mx-auto px-4 sm:px-8 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-4 min-w-0">
            <h1 className="text-[24px] sm:text-[26px] font-bold tracking-tight text-[var(--q-text)] whitespace-nowrap">
              Библиотека
            </h1>
            {hasArchived && (
              <div className="hidden sm:block">
                <QSegmentedControl
                  layoutId="library-scope"
                  value={filterScope}
                  onChange={setFilterScope}
                  options={[
                    { value: 'active', label: 'Книги' },
                    { value: 'archived', label: 'Архив' },
                  ]}
                />
              </div>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {!isMobile && searchVisible && (
              <motion.div
                initial={{ width: 0, opacity: 0 }}
                animate={{ width: 220, opacity: 1 }}
                exit={{ width: 0, opacity: 0 }}
                className="overflow-hidden"
              >
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Поиск по библиотеке…"
                  autoFocus
                  aria-label="Поиск по библиотеке"
                  className="w-full h-9 px-3 rounded-[10px] bg-[var(--q-surface)] border border-[var(--q-divider)] text-[13.5px] text-[var(--q-text)] placeholder:text-[var(--q-text-secondary)] focus:outline-none focus:border-[var(--q-accent)]"
                />
              </motion.div>
            )}

            <button
              type="button"
              aria-label="Поиск книг"
              onClick={() => setSearchVisible((v) => !v)}
              className="min-w-[40px] min-h-[40px] sm:min-w-[36px] sm:min-h-[36px] rounded-[10px] flex items-center justify-center text-[var(--q-text-secondary)] hover:text-[var(--q-text)] hover:bg-[var(--q-surface-secondary)] transition-colors active:scale-95"
            >
              <Search className="w-[18px] h-[18px]" />
            </button>

            <button
              type="button"
              aria-label={viewMode === 'grid' ? 'Компактный список' : 'Сетка обложек'}
              onClick={() => setViewMode((m) => (m === 'grid' ? 'list' : 'grid'))}
              className="min-w-[40px] min-h-[40px] sm:min-w-[36px] sm:min-h-[36px] rounded-[10px] flex items-center justify-center text-[var(--q-text-secondary)] hover:text-[var(--q-text)] hover:bg-[var(--q-surface-secondary)] transition-colors active:scale-95"
            >
              {viewMode === 'grid' ? (
                <List className="w-[18px] h-[18px]" />
              ) : (
                <LayoutGrid className="w-[18px] h-[18px]" />
              )}
            </button>

            <button
              type="button"
              aria-label="Настройки приложения"
              onClick={() => setSettingsOpen(true)}
              className="min-w-[40px] min-h-[40px] sm:min-w-[36px] sm:min-h-[36px] rounded-[10px] flex items-center justify-center text-[var(--q-text-secondary)] hover:text-[var(--q-text)] hover:bg-[var(--q-surface-secondary)] transition-colors active:scale-95"
            >
              <Settings className="w-[18px] h-[18px]" />
            </button>

            <QButton
              variant="primary"
              size="sm"
              onClick={() => setCreateOpen(true)}
              className="ml-1"
              aria-label="Новая книга"
            >
              <Plus className="w-4 h-4" />
              <span className="hidden sm:inline">Новая книга</span>
            </QButton>
          </div>
        </div>

        {(isMobile && searchVisible) || (isMobile && hasArchived) ? (
          <div className="px-4 pb-3 flex flex-col gap-2.5 max-w-[1200px] mx-auto">
            {isMobile && hasArchived && (
              <QSegmentedControl
                layoutId="library-scope-mobile"
                value={filterScope}
                onChange={setFilterScope}
                options={[
                  { value: 'active', label: 'Книги' },
                  { value: 'archived', label: 'Архив' },
                ]}
              />
            )}
            {isMobile && searchVisible && (
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Поиск по названию…"
                aria-label="Поиск по названию"
                className="w-full h-10 px-3.5 rounded-[11px] bg-[var(--q-surface)] border border-[var(--q-divider)] text-[15px] text-[var(--q-text)] placeholder:text-[var(--q-text-secondary)] focus:outline-none focus:border-[var(--q-accent)]"
              />
            )}
          </div>
        ) : null}
      </header>

      {/* Main Books Shelf */}
      <main className="max-w-[1200px] mx-auto px-5 sm:px-8 pt-8 sm:pt-10">
        {filteredBooks.length === 0 ? (
          <QEmptyState
            icon={<BookOpen className="w-6 h-6" />}
            title={
              filterScope === 'archived'
                ? 'В архиве пока пусто'
                : query
                  ? 'Ничего не найдено'
                  : 'Здесь будут ваши книги'
            }
            description={
              filterScope === 'archived'
                ? 'Архивированные книги скрыты с основной полки, но всегда остаются в безопасности.'
                : query
                  ? 'Попробуйте изменить запрос или очистить строку поиска.'
                  : 'Создайте первую книгу, чтобы начать работу над рукописью, персонажами и сюжетом.'
            }
            action={
              filterScope === 'active' && !query ? (
                <div className="flex flex-col items-center gap-3">
                  <QButton variant="primary" onClick={() => setCreateOpen(true)}>
                    <Plus className="w-4 h-4" />
                    Создать книгу
                  </QButton>
                  {books.length === 0 && (
                    <button
                      type="button"
                      onClick={addDemoBook}
                      className="text-[13.5px] font-medium text-[var(--q-accent)] hover:opacity-80 transition-opacity"
                    >
                      Открыть пример книги
                    </button>
                  )}
                </div>
              ) : undefined
            }
          />
        ) : viewMode === 'grid' ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-x-6 gap-y-10">
            {filteredBooks.map((book) => {
              const totalWords = getBookWordCount(book);
              const menuOpen = openMenuId === book.id;

              return (
                <div
                  key={book.id}
                  className="group relative flex flex-col"
                  onTouchStart={() => {
                    longPressTimer.current = setTimeout(() => setOpenMenuId(book.id), 520);
                  }}
                  onTouchEnd={() => {
                    if (longPressTimer.current) clearTimeout(longPressTimer.current);
                  }}
                >
                  <motion.button
                    type="button"
                    layoutId={`book-cover-${book.id}`}
                    transition={SPRING_SNAPPY}
                    onClick={() => openBook(book.id)}
                    aria-label={`Открыть книгу «${book.title}»`}
                    className="w-full text-left rounded-[10px] transition-transform duration-200 group-hover:-translate-y-1 active:scale-[0.975] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--q-accent)]"
                  >
                    <BookCover title={book.title} author={book.author} cover={book.cover} />
                  </motion.button>

                  {/* Context menu trigger on hover / mobile */}
                  <div className="absolute top-2.5 right-2.5 z-20">
                    <button
                      type="button"
                      aria-label={`Действия с книгой «${book.title}»`}
                      onClick={(e) => {
                        e.stopPropagation();
                        setOpenMenuId(menuOpen ? null : book.id);
                      }}
                      className={`min-w-[34px] min-h-[34px] rounded-full q-glass flex items-center justify-center text-[var(--q-text)] shadow-sm transition-opacity duration-150 ${
                        menuOpen
                          ? 'opacity-100'
                          : 'opacity-100 sm:opacity-0 sm:group-hover:opacity-100 focus-visible:opacity-100'
                      }`}
                    >
                      <MoreHorizontal className="w-4 h-4" />
                    </button>
                    <QContextMenu
                      open={menuOpen}
                      onClose={() => setOpenMenuId(null)}
                      actions={getBookMenuActions(book)}
                    />
                  </div>

                  <div className="mt-3 px-0.5">
                    <button
                      type="button"
                      onClick={() => openBook(book.id)}
                      className="text-left text-[15px] font-medium leading-snug text-[var(--q-text)] hover:text-[var(--q-accent)] transition-colors line-clamp-2"
                    >
                      {book.title}
                    </button>
                    <p className="mt-1 text-[12.5px] leading-snug text-[var(--q-text-secondary)] tabular-nums">
                      {formatRelativeDateRu(book.updatedAt)} · {formatWordsRu(totalWords)}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="bg-[var(--q-surface)] rounded-[16px] border border-[var(--q-divider)] divide-y divide-[var(--q-divider)] overflow-visible shadow-[var(--q-shadow-sm)]">
            {filteredBooks.map((book) => {
              const totalWords = getBookWordCount(book);
              const menuOpen = openMenuId === book.id;

              return (
                <div
                  key={book.id}
                  className="relative flex items-center justify-between gap-4 px-4 sm:px-5 py-3.5 hover:bg-[var(--q-surface-secondary)]/50 transition-colors"
                >
                  <button
                    type="button"
                    onClick={() => openBook(book.id)}
                    className="flex-1 flex items-center gap-4 min-w-0 text-left"
                  >
                    <div className="w-11 shrink-0">
                      <BookCover title={book.title} cover={book.cover} compact />
                    </div>
                    <div className="min-w-0">
                      <p className="text-[15px] font-medium text-[var(--q-text)] truncate">
                        {book.title}
                      </p>
                      <p className="mt-0.5 text-[13px] text-[var(--q-text-secondary)] tabular-nums truncate">
                        {formatRelativeDateRu(book.updatedAt)} · {formatWordsRu(totalWords)} · {book.chapters.length} гл.
                      </p>
                    </div>
                  </button>

                  <div className="relative shrink-0">
                    <button
                      type="button"
                      aria-label={`Меню книги «${book.title}»`}
                      onClick={() => setOpenMenuId(menuOpen ? null : book.id)}
                      className="min-w-[40px] min-h-[40px] rounded-[10px] flex items-center justify-center text-[var(--q-text-secondary)] hover:text-[var(--q-text)] hover:bg-[var(--q-surface-secondary)]"
                    >
                      <MoreHorizontal className="w-4 h-4" />
                    </button>
                    <QContextMenu
                      open={menuOpen}
                      onClose={() => setOpenMenuId(null)}
                      actions={getBookMenuActions(book)}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </main>

      {/* Create Book Modal */}
      <QModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Новая книга"
        subtitle="Выберите название и оформление обложки"
      >
        <form onSubmit={handleCreateSubmit} className="space-y-5">
          <div>
            <label htmlFor="new-book-title" className="block text-[13px] font-medium text-[var(--q-text-secondary)] mb-1.5">
              Название книги
            </label>
            <input
              id="new-book-title"
              type="text"
              required
              autoFocus
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="Например: Берег тишины"
              className="w-full h-11 px-3.5 rounded-[11px] bg-[var(--q-bg)] border border-[var(--q-divider)] text-[15px] text-[var(--q-text)] focus:outline-none focus:border-[var(--q-accent)]"
            />
          </div>

          <div>
            <label htmlFor="new-book-subtitle" className="block text-[13px] font-medium text-[var(--q-text-secondary)] mb-1.5">
              Подзаголовок или жанр (необязательно)
            </label>
            <input
              id="new-book-subtitle"
              type="text"
              value={newSubtitle}
              onChange={(e) => setNewSubtitle(e.target.value)}
              placeholder="Роман, сборник рассказов, заметки…"
              className="w-full h-11 px-3.5 rounded-[11px] bg-[var(--q-bg)] border border-[var(--q-divider)] text-[15px] text-[var(--q-text)] focus:outline-none focus:border-[var(--q-accent)]"
            />
          </div>

          <CoverPicker
            value={newCover}
            title={newTitle || 'Новая книга'}
            onChange={setNewCover}
            onUpload={(file) => handleUploadImage(file, setNewCover)}
          />

          <div className="flex items-center justify-end gap-2.5 pt-2">
            <QButton type="button" variant="ghost" onClick={() => setCreateOpen(false)}>
              Отмена
            </QButton>
            <QButton type="submit" variant="primary" disabled={!newTitle.trim()}>
              Создать книгу
            </QButton>
          </div>
        </form>
      </QModal>

      {/* Rename Book Modal */}
      <QModal
        open={Boolean(renameTarget)}
        onClose={() => setRenameTarget(null)}
        title="Переименовать книгу"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (renameTarget && renameTitle.trim()) {
              renameBook(renameTarget.id, renameTitle, renameSubtitle);
              setRenameTarget(null);
            }
          }}
          className="space-y-4"
        >
          <div>
            <label htmlFor="rename-book-title" className="block text-[13px] font-medium text-[var(--q-text-secondary)] mb-1.5">
              Название
            </label>
            <input
              id="rename-book-title"
              type="text"
              required
              autoFocus
              value={renameTitle}
              onChange={(e) => setRenameTitle(e.target.value)}
              className="w-full h-11 px-3.5 rounded-[11px] bg-[var(--q-bg)] border border-[var(--q-divider)] text-[15px] text-[var(--q-text)] focus:outline-none focus:border-[var(--q-accent)]"
            />
          </div>
          <div>
            <label htmlFor="rename-book-subtitle" className="block text-[13px] font-medium text-[var(--q-text-secondary)] mb-1.5">
              Подзаголовок
            </label>
            <input
              id="rename-book-subtitle"
              type="text"
              value={renameSubtitle}
              onChange={(e) => setRenameSubtitle(e.target.value)}
              className="w-full h-11 px-3.5 rounded-[11px] bg-[var(--q-bg)] border border-[var(--q-divider)] text-[15px] text-[var(--q-text)] focus:outline-none focus:border-[var(--q-accent)]"
            />
          </div>
          <div className="flex justify-end gap-2.5 pt-2">
            <QButton type="button" variant="ghost" onClick={() => setRenameTarget(null)}>
              Отмена
            </QButton>
            <QButton type="submit" variant="primary" disabled={!renameTitle.trim()}>
              Сохранить
            </QButton>
          </div>
        </form>
      </QModal>

      {/* Edit Cover Modal */}
      <QModal
        open={Boolean(coverTarget)}
        onClose={() => setCoverTarget(null)}
        title="Обложка книги"
        subtitle={coverTarget?.title}
      >
        <div className="space-y-5">
          <CoverPicker
            value={editCover}
            title={coverTarget?.title || 'Книга'}
            onChange={setEditCover}
            onUpload={(file) => handleUploadImage(file, setEditCover)}
          />
          <div className="flex justify-end gap-2.5">
            <QButton variant="ghost" onClick={() => setCoverTarget(null)}>
              Отмена
            </QButton>
            <QButton
              variant="primary"
              onClick={() => {
                if (coverTarget) {
                  updateBookCover(coverTarget.id, editCover);
                  setCoverTarget(null);
                }
              }}
            >
              Применить
            </QButton>
          </div>
        </div>
      </QModal>

      {/* Delete Confirmation Modal */}
      <QModal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Удалить книгу?"
        maxWidthClass="max-w-sm"
      >
        <div className="space-y-4">
          <p className="text-[14px] leading-relaxed text-[var(--q-text-secondary)]">
            Книга «{deleteTarget?.title}» и все её главы, персонажи и заметки будут удалены с этого устройства без возможности восстановления. Если книга может понадобиться, лучше переместите её в архив.
          </p>
          <div className="flex justify-end gap-2.5">
            <QButton variant="ghost" onClick={() => setDeleteTarget(null)}>
              Отмена
            </QButton>
            <QButton
              variant="danger"
              onClick={() => {
                if (deleteTarget) {
                  deleteBook(deleteTarget.id);
                  setDeleteTarget(null);
                }
              }}
            >
              Удалить
            </QButton>
          </div>
        </div>
      </QModal>
    </div>
  );
};

interface CoverPickerProps {
  value: CoverStyle;
  title: string;
  onChange: (cover: CoverStyle) => void;
  onUpload: (file: File) => void;
}

const CoverPicker: React.FC<CoverPickerProps> = ({ value, title, onChange, onUpload }) => {
  const fileRef = useRef<HTMLInputElement>(null);

  return (
    <div className="space-y-3">
      <p className="text-[13px] font-medium text-[var(--q-text-secondary)]">Оформление обложки</p>
      <div className="flex items-start gap-4">
        <div className="w-24 shrink-0">
          <BookCover title={title} cover={value} compact />
        </div>
        <div className="flex-1 space-y-3">
          <div className="flex flex-wrap gap-2">
            {(Object.keys(TYPOGRAPHIC_PALETTES) as Array<keyof typeof TYPOGRAPHIC_PALETTES>).map((key) => {
              const p = TYPOGRAPHIC_PALETTES[key];
              const active = value.kind === 'typographic' && value.palette === key;
              return (
                <button
                  key={key}
                  type="button"
                  title={p.label}
                  aria-label={`Типографическая обложка: ${p.label}`}
                  onClick={() => onChange({ kind: 'typographic', palette: key })}
                  style={{ backgroundColor: p.bg }}
                  className={`w-9 h-9 rounded-lg border transition-transform active:scale-95 ${
                    active
                      ? 'ring-2 ring-[var(--q-accent)] ring-offset-2 ring-offset-[var(--q-surface)] border-transparent'
                      : 'border-[var(--q-divider)]'
                  }`}
                />
              );
            })}
            <button
              type="button"
              aria-label="Фотообложка: северный берег"
              onClick={() => onChange({ kind: 'image', url: COVER_BEYOND_SILENCE })}
              className={`w-9 h-9 rounded-lg overflow-hidden border transition-transform active:scale-95 ${
                value.kind === 'image' && value.url === COVER_BEYOND_SILENCE
                  ? 'ring-2 ring-[var(--q-accent)] ring-offset-2 ring-offset-[var(--q-surface)] border-transparent'
                  : 'border-[var(--q-divider)]'
              }`}
            >
              <img src={COVER_BEYOND_SILENCE} alt="" className="w-full h-full object-cover" />
            </button>
            <button
              type="button"
              aria-label="Фотообложка: тёплый закат"
              onClick={() => onChange({ kind: 'image', url: COVER_AMBER_DUSK })}
              className={`w-9 h-9 rounded-lg overflow-hidden border transition-transform active:scale-95 ${
                value.kind === 'image' && value.url === COVER_AMBER_DUSK
                  ? 'ring-2 ring-[var(--q-accent)] ring-offset-2 ring-offset-[var(--q-surface)] border-transparent'
                  : 'border-[var(--q-divider)]'
              }`}
            >
              <img src={COVER_AMBER_DUSK} alt="" className="w-full h-full object-cover" />
            </button>
          </div>

          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) onUpload(file);
            }}
          />
          <QButton type="button" size="sm" onClick={() => fileRef.current?.click()}>
            <Upload className="w-3.5 h-3.5" />
            Загрузить своё изображение
          </QButton>
        </div>
      </div>
    </div>
  );
};
