import React, { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ChevronRight, Copy, Edit3, FolderPlus, MoreHorizontal, Plus, Trash2 } from 'lucide-react';
import { useQalamStore } from '../../store/useQalamStore';
import type { Book, Chapter, ManuscriptPart } from '../../types/qalam';
import { QButton, QContextMenu, QModal, MenuAction } from '../ui/Primitives';
import { formatWordsRu } from '../../utils/text';

interface ManuscriptSidebarProps {
  book: Book;
  onChapterPicked?: () => void;
}

export const ManuscriptSidebar: React.FC<ManuscriptSidebarProps> = ({ book, onChapterPicked }) => {
  const activeChapterId = useQalamStore((s) => s.activeChapterId);
  const setActiveChapter = useQalamStore((s) => s.setActiveChapter);
  const createPart = useQalamStore((s) => s.createPart);
  const renamePart = useQalamStore((s) => s.renamePart);
  const togglePartCollapsed = useQalamStore((s) => s.togglePartCollapsed);
  const deletePart = useQalamStore((s) => s.deletePart);
  const createChapter = useQalamStore((s) => s.createChapter);
  const updateChapter = useQalamStore((s) => s.updateChapter);
  const duplicateChapter = useQalamStore((s) => s.duplicateChapter);
  const deleteChapter = useQalamStore((s) => s.deleteChapter);
  const reorderChapter = useQalamStore((s) => s.reorderChapter);

  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [dropTargetId, setDropTargetId] = useState<string | null>(null);
  const [menuChapterId, setMenuChapterId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingText, setEditingText] = useState('');
  const [confirmDelete, setConfirmDelete] = useState<
    { kind: 'chapter'; chapter: Chapter } | { kind: 'part'; part: ManuscriptPart } | null
  >(null);

  const sortedParts = [...book.parts].sort((a, b) => a.order - b.order);
  const rootChapters = book.chapters
    .filter((c) => !c.partId)
    .sort((a, b) => a.order - b.order);

  const startRename = (id: string, current: string) => {
    setEditingId(id);
    setEditingText(current);
  };

  const commitRenamePart = (part: ManuscriptPart) => {
    if (editingText.trim()) renamePart(book.id, part.id, editingText);
    setEditingId(null);
  };

  const commitRenameChapter = (ch: Chapter) => {
    if (editingText.trim()) updateChapter(book.id, ch.id, { title: editingText.trim() });
    setEditingId(null);
  };

  const renderChapterRow = (chapter: Chapter, partId: string | null) => {
    const isActive = activeChapterId === chapter.id;
    const menuOpen = menuChapterId === chapter.id;
    const isEditing = editingId === chapter.id;

    const actions: MenuAction[] = [
      {
        id: 'rename',
        label: 'Переименовать',
        icon: <Edit3 className="w-4 h-4" />,
        onSelect: () => startRename(chapter.id, chapter.title),
      },
      {
        id: 'duplicate',
        label: 'Дублировать',
        icon: <Copy className="w-4 h-4" />,
        onSelect: () => duplicateChapter(book.id, chapter.id),
      },
      {
        id: 'delete',
        label: 'Удалить главу',
        icon: <Trash2 className="w-4 h-4" />,
        danger: true,
        dividerBefore: true,
        onSelect: () => setConfirmDelete({ kind: 'chapter', chapter }),
      },
    ];

    return (
      <div
        key={chapter.id}
        draggable={!isEditing}
        onDragStart={(e) => {
          setDraggedId(chapter.id);
          e.dataTransfer.effectAllowed = 'move';
        }}
        onDragOver={(e) => {
          e.preventDefault();
          if (draggedId && draggedId !== chapter.id) {
            setDropTargetId(chapter.id);
          }
        }}
        onDragLeave={() => {
          if (dropTargetId === chapter.id) setDropTargetId(null);
        }}
        onDrop={(e) => {
          e.preventDefault();
          if (draggedId && draggedId !== chapter.id) {
            reorderChapter(book.id, draggedId, chapter.id, partId);
          }
          setDraggedId(null);
          setDropTargetId(null);
        }}
        onDragEnd={() => {
          setDraggedId(null);
          setDropTargetId(null);
        }}
        onContextMenu={(e) => {
          e.preventDefault();
          setMenuChapterId(chapter.id);
        }}
        className={`group relative flex items-center gap-1 rounded-[9px] transition-colors ${
          dropTargetId === chapter.id ? 'ring-1 ring-[var(--q-accent)]' : ''
        } ${
          isActive
            ? 'bg-[var(--q-accent-soft)] text-[var(--q-accent)] font-medium'
            : 'text-[var(--q-text)] hover:bg-[var(--q-surface-secondary)]/70'
        }`}
      >
        {isEditing ? (
          <input
            type="text"
            autoFocus
            value={editingText}
            onChange={(e) => setEditingText(e.target.value)}
            onBlur={() => commitRenameChapter(chapter)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') commitRenameChapter(chapter);
              if (e.key === 'Escape') setEditingId(null);
            }}
            className="w-full h-9 px-3 bg-transparent text-[13.5px] text-[var(--q-text)] focus:outline-none"
          />
        ) : (
          <button
            type="button"
            onClick={() => {
              setActiveChapter(chapter.id);
              onChapterPicked?.();
            }}
            className="flex-1 min-w-0 px-3 py-2 text-left text-[13.5px] truncate min-h-[38px]"
          >
            {chapter.title || 'Без названия'}
          </button>
        )}

        {!isEditing && (
          <div className="relative pr-1">
            <button
              type="button"
              aria-label={`Действия с главой «${chapter.title}»`}
              onClick={(e) => {
                e.stopPropagation();
                setMenuChapterId(menuOpen ? null : chapter.id);
              }}
              className={`min-w-[32px] min-h-[32px] rounded-[7px] flex items-center justify-center text-[var(--q-text-secondary)] hover:text-[var(--q-text)] transition-opacity ${
                menuOpen
                  ? 'opacity-100 bg-[var(--q-surface-secondary)]'
                  : 'opacity-100 md:opacity-0 md:group-hover:opacity-100 focus-visible:opacity-100'
              }`}
            >
              <MoreHorizontal className="w-3.5 h-3.5" />
            </button>
            <QContextMenu
              open={menuOpen}
              align="left"
              onClose={() => setMenuChapterId(null)}
              actions={actions}
            />
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="flex flex-col h-full">
      <div className="flex items-center justify-between px-3 pb-2">
        <span className="text-[12px] font-medium text-[var(--q-text-secondary)]">Структура</span>
        <div className="flex items-center gap-1">
          <button
            type="button"
            title="Добавить часть"
            aria-label="Добавить часть"
            onClick={() => createPart(book.id)}
            className="min-w-[28px] min-h-[28px] rounded-[7px] flex items-center justify-center text-[var(--q-text-secondary)] hover:text-[var(--q-text)] hover:bg-[var(--q-surface-secondary)] transition-colors"
          >
            <FolderPlus className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            title="Новая глава"
            aria-label="Новая глава"
            onClick={() => {
              const firstPartId = sortedParts[0]?.id ?? null;
              createChapter(book.id, firstPartId);
              onChapterPicked?.();
            }}
            className="min-w-[28px] min-h-[28px] rounded-[7px] flex items-center justify-center text-[var(--q-text-secondary)] hover:text-[var(--q-text)] hover:bg-[var(--q-surface-secondary)] transition-colors"
          >
            <Plus className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-1.5 space-y-2 pb-6">
        {rootChapters.length > 0 && (
          <div className="space-y-0.5">{rootChapters.map((c) => renderChapterRow(c, null))}</div>
        )}

        {sortedParts.map((part) => {
          const chaptersInPart = book.chapters
            .filter((c) => c.partId === part.id)
            .sort((a, b) => a.order - b.order);
          const isEditingPart = editingId === part.id;

          return (
            <div key={part.id} className="space-y-0.5">
              <div className="group flex items-center justify-between gap-1 px-1.5 py-1 rounded-[8px] hover:bg-[var(--q-surface-secondary)]/60">
                <button
                  type="button"
                  aria-expanded={!part.collapsed}
                  onClick={() => togglePartCollapsed(book.id, part.id)}
                  className="flex items-center gap-1.5 flex-1 min-w-0 text-left min-h-[30px]"
                >
                  <ChevronRight
                    className={`w-3.5 h-3.5 text-[var(--q-text-secondary)] shrink-0 transition-transform duration-150 ${
                      part.collapsed ? '' : 'rotate-90'
                    }`}
                  />
                  {isEditingPart ? (
                    <input
                      type="text"
                      autoFocus
                      value={editingText}
                      onClick={(e) => e.stopPropagation()}
                      onChange={(e) => setEditingText(e.target.value)}
                      onBlur={() => commitRenamePart(part)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') commitRenamePart(part);
                        if (e.key === 'Escape') setEditingId(null);
                      }}
                      className="w-full bg-transparent text-[13px] font-medium text-[var(--q-text)] focus:outline-none"
                    />
                  ) : (
                    <span
                      onDoubleClick={(e) => {
                        e.stopPropagation();
                        startRename(part.id, part.title);
                      }}
                      className="text-[13px] font-medium text-[var(--q-text-secondary)] truncate"
                    >
                      {part.title}
                    </span>
                  )}
                </button>

                <div className="flex items-center gap-0.5 opacity-100 md:opacity-0 md:group-hover:opacity-100 transition-opacity">
                  <button
                    type="button"
                    aria-label={`Добавить главу в «${part.title}»`}
                    onClick={() => {
                      createChapter(book.id, part.id);
                      onChapterPicked?.();
                    }}
                    className="w-6 h-6 rounded flex items-center justify-center text-[var(--q-text-secondary)] hover:text-[var(--q-text)]"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                  {sortedParts.length > 1 && (
                    <button
                      type="button"
                      aria-label={`Удалить часть «${part.title}»`}
                      onClick={() => setConfirmDelete({ kind: 'part', part })}
                      className="w-6 h-6 rounded flex items-center justify-center text-[var(--q-text-secondary)] hover:text-[var(--q-danger)]"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  )}
                </div>
              </div>

              <AnimatePresence initial={false}>
                {!part.collapsed && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: 0.18 }}
                    className="pl-3 space-y-0.5 overflow-hidden"
                  >
                    {chaptersInPart.length === 0 ? (
                      <button
                        type="button"
                        onClick={() => {
                          createChapter(book.id, part.id);
                          onChapterPicked?.();
                        }}
                        className="w-full px-3 py-1.5 text-left text-[12.5px] text-[var(--q-text-secondary)] hover:text-[var(--q-accent)]"
                      >
                        + Добавить главу
                      </button>
                    ) : (
                      chaptersInPart.map((c) => renderChapterRow(c, part.id))
                    )}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          );
        })}
      </div>

      <QModal
        open={Boolean(confirmDelete)}
        onClose={() => setConfirmDelete(null)}
        title={confirmDelete?.kind === 'part' ? 'Удалить часть?' : 'Удалить главу?'}
        maxWidthClass="max-w-sm"
      >
        <div className="space-y-4">
          <p className="text-[14px] leading-relaxed text-[var(--q-text-secondary)]">
            {confirmDelete?.kind === 'part'
              ? `Часть «${confirmDelete.part.title}» будет удалена. Её главы не удаляются — они переместятся в начало структуры.`
              : confirmDelete?.kind === 'chapter'
                ? `Глава «${confirmDelete.chapter.title || 'Без названия'}» (${formatWordsRu(
                    confirmDelete.chapter.wordCount
                  )}) и её история версий будут удалены.`
                : ''}
          </p>
          <div className="flex justify-end gap-2.5">
            <QButton variant="ghost" onClick={() => setConfirmDelete(null)}>
              Отмена
            </QButton>
            <QButton
              variant="danger"
              onClick={() => {
                if (confirmDelete?.kind === 'chapter') deleteChapter(book.id, confirmDelete.chapter.id);
                if (confirmDelete?.kind === 'part') deletePart(book.id, confirmDelete.part.id);
                setConfirmDelete(null);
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
