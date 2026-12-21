import React, { useMemo, useState } from 'react';
import { BookOpen, Globe2, Search, StickyNote, Users } from 'lucide-react';
import { useQalamStore } from '../../store/useQalamStore';
import { makeExcerpt, stripHtml } from '../../utils/text';
import { QModal } from '../ui/Primitives';

interface GlobalSearchModalProps {
  open: boolean;
  onClose: () => void;
}

export const GlobalSearchModal: React.FC<GlobalSearchModalProps> = ({ open, onClose }) => {
  const books = useQalamStore((s) => s.books);
  const activeBookId = useQalamStore((s) => s.activeBookId);
  const openBook = useQalamStore((s) => s.openBook);
  const setActiveSection = useQalamStore((s) => s.setActiveSection);
  const setActiveChapter = useQalamStore((s) => s.setActiveChapter);
  const setActiveCharacter = useQalamStore((s) => s.setActiveCharacter);
  const setActiveWorldArticle = useQalamStore((s) => s.setActiveWorldArticle);
  const setActiveNote = useQalamStore((s) => s.setActiveNote);

  const [query, setQuery] = useState('');

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];

    const scopeBooks = activeBookId ? books.filter((b) => b.id === activeBookId) : books;
    const hits: Array<{
      id: string;
      kind: 'chapter' | 'character' | 'world' | 'note';
      bookId: string;
      title: string;
      subtitle: string;
      onSelect: () => void;
    }> = [];

    for (const book of scopeBooks) {
      for (const ch of book.chapters) {
        const plain = stripHtml(ch.content);
        if (ch.title.toLowerCase().includes(q) || plain.toLowerCase().includes(q)) {
          hits.push({
            id: `ch-${ch.id}`,
            kind: 'chapter',
            bookId: book.id,
            title: ch.title,
            subtitle: `${book.title} · ${makeExcerpt(ch.content, 70)}`,
            onSelect: () => {
              if (activeBookId !== book.id) openBook(book.id);
              setActiveSection('manuscript');
              setActiveChapter(ch.id);
              onClose();
            },
          });
        }
      }

      for (const char of book.characters) {
        if (
          char.name.toLowerCase().includes(q) ||
          char.shortDescription.toLowerCase().includes(q)
        ) {
          hits.push({
            id: `char-${char.id}`,
            kind: 'character',
            bookId: book.id,
            title: char.name,
            subtitle: `Персонаж · ${char.role}`,
            onSelect: () => {
              if (activeBookId !== book.id) openBook(book.id);
              setActiveSection('characters');
              setActiveCharacter(char.id);
              onClose();
            },
          });
        }
      }

      for (const art of book.worldArticles) {
        if (
          art.title.toLowerCase().includes(q) ||
          art.summary.toLowerCase().includes(q) ||
          stripHtml(art.content).toLowerCase().includes(q)
        ) {
          hits.push({
            id: `world-${art.id}`,
            kind: 'world',
            bookId: book.id,
            title: art.title,
            subtitle: `Мир · ${art.category}`,
            onSelect: () => {
              if (activeBookId !== book.id) openBook(book.id);
              setActiveSection('world');
              setActiveWorldArticle(art.id);
              onClose();
            },
          });
        }
      }

      for (const note of book.notes) {
        if (note.title.toLowerCase().includes(q) || note.body.toLowerCase().includes(q)) {
          hits.push({
            id: `note-${note.id}`,
            kind: 'note',
            bookId: book.id,
            title: note.title || 'Заметка',
            subtitle: `Заметка · ${note.body.slice(0, 70)}`,
            onSelect: () => {
              if (activeBookId !== book.id) openBook(book.id);
              setActiveSection('notes');
              setActiveNote(note.id);
              onClose();
            },
          });
        }
      }
    }

    return hits.slice(0, 20);
  }, [
    query,
    books,
    activeBookId,
    openBook,
    setActiveSection,
    setActiveChapter,
    setActiveCharacter,
    setActiveWorldArticle,
    setActiveNote,
    onClose,
  ]);

  const iconFor = (kind: string) => {
    switch (kind) {
      case 'chapter':
        return <BookOpen className="w-4 h-4 text-[var(--q-accent)]" />;
      case 'character':
        return <Users className="w-4 h-4 text-[var(--q-text-secondary)]" />;
      case 'world':
        return <Globe2 className="w-4 h-4 text-[var(--q-text-secondary)]" />;
      default:
        return <StickyNote className="w-4 h-4 text-[var(--q-text-secondary)]" />;
    }
  };

  return (
    <QModal open={open} onClose={onClose} title="Быстрый поиск" maxWidthClass="max-w-lg">
      <div className="space-y-4">
        <div className="relative">
          <Search className="w-4 h-4 text-[var(--q-text-secondary)] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Поиск по главам, персонажам, миру и заметкам…"
            className="w-full h-11 pl-10 pr-4 rounded-[12px] bg-[var(--q-bg)] border border-[var(--q-divider)] text-[15px] text-[var(--q-text)] focus:outline-none focus:border-[var(--q-accent)]"
          />
        </div>

        {query.trim() === '' ? (
          <p className="py-6 text-center text-[13.5px] text-[var(--q-text-secondary)]">
            Начните вводить слово или имя героя.
          </p>
        ) : results.length === 0 ? (
          <p className="py-6 text-center text-[13.5px] text-[var(--q-text-secondary)]">
            Ничего не найдено по запросу «{query}».
          </p>
        ) : (
          <div className="divide-y divide-[var(--q-divider)] border border-[var(--q-divider)] rounded-[12px] max-h-80 overflow-y-auto">
            {results.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={item.onSelect}
                className="w-full px-4 py-3 text-left flex items-start gap-3 hover:bg-[var(--q-surface-secondary)]/60 transition-colors"
              >
                <span className="mt-0.5 shrink-0">{iconFor(item.kind)}</span>
                <div className="min-w-0">
                  <p className="text-[14.5px] font-medium text-[var(--q-text)] truncate">
                    {item.title}
                  </p>
                  <p className="text-[12.5px] text-[var(--q-text-secondary)] truncate">
                    {item.subtitle}
                  </p>
                </div>
              </button>
            ))}
          </div>
        )}
      </div>
    </QModal>
  );
};
