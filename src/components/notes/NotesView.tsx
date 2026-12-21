import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Archive,
  ArrowLeft,
  CheckSquare,
  ExternalLink,
  ImagePlus,
  Inbox,
  Pin,
  Plus,
  Square,
  StickyNote,
  Trash2,
} from 'lucide-react';
import { useQalamStore } from '../../store/useQalamStore';
import type { Book, NoteItem, NoteKind } from '../../types/qalam';
import { formatRelativeDateRu } from '../../utils/text';
import { QButton, QEmptyState } from '../ui/Primitives';

interface NotesViewProps {
  book: Book;
  isMobile: boolean;
}

const NOTE_KIND_LABELS: Record<NoteKind, string> = {
  note: 'Заметка',
  idea: 'Сюжетная идея',
  dialogue: 'Диалог',
  checklist: 'Чек-лист',
  link: 'Ссылка',
  inbox: 'Входящие',
};

export const NotesView: React.FC<NotesViewProps> = ({ book, isMobile }) => {
  const activeNoteId = useQalamStore((s) => s.activeNoteId);
  const setActiveNote = useQalamStore((s) => s.setActiveNote);
  const createNote = useQalamStore((s) => s.createNote);
  const updateNote = useQalamStore((s) => s.updateNote);
  const deleteNote = useQalamStore((s) => s.deleteNote);

  const [filter, setFilter] = useState<'all' | 'pinned' | 'inbox' | 'archived'>('all');
  const [tagDraft, setTagDraft] = useState('');
  const [mobileShowDetail, setMobileShowDetail] = useState(false);

  const bodyRef = useRef<HTMLTextAreaElement>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const focusNextNoteRef = useRef<string | null>(null);

  const filteredNotes = useMemo(() => {
    return book.notes
      .filter((n) => {
        if (filter === 'archived') return n.archived;
        if (n.archived) return false;
        if (filter === 'pinned') return n.pinned;
        if (filter === 'inbox') return n.kind === 'inbox';
        return true;
      })
      .sort((a, b) => {
        if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
        return b.updatedAt - a.updatedAt;
      });
  }, [book.notes, filter]);

  const activeNote: NoteItem | null =
    book.notes.find((n) => n.id === activeNoteId) ?? filteredNotes[0] ?? null;

  // Smooth cursor focus when creating a brand new note
  useEffect(() => {
    if (activeNote && focusNextNoteRef.current === activeNote.id) {
      focusNextNoteRef.current = null;
      requestAnimationFrame(() => {
        bodyRef.current?.focus();
      });
    }
  }, [activeNote]);

  const handleQuickCreate = (kind: NoteKind = filter === 'inbox' ? 'inbox' : 'note') => {
    const created = createNote(book.id, kind);
    focusNextNoteRef.current = created.id;
    setMobileShowDetail(true);
  };

  const handleImageUpload = (file: File) => {
    if (!activeNote) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        updateNote(book.id, activeNote.id, { imageUrl: reader.result });
      }
    };
    reader.readAsDataURL(file);
  };

  const showList = !isMobile || !mobileShowDetail;
  const showDetail = !isMobile || mobileShowDetail;

  return (
    <div className="flex-1 flex flex-col h-full bg-[var(--q-bg)] overflow-hidden">
      {/* Top Filter & Quick Capture Bar */}
      <div className="px-4 sm:px-6 py-3 border-b border-[var(--q-divider)] bg-[var(--q-surface)]/80 backdrop-blur-md flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-1 overflow-x-auto">
          {(
            [
              { id: 'all', label: 'Все' },
              { id: 'pinned', label: 'Закреплённые' },
              { id: 'inbox', label: 'Входящие' },
              { id: 'archived', label: 'Архив' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`px-3 py-1.5 rounded-[9px] text-[13px] font-medium whitespace-nowrap shrink-0 transition-colors ${
                filter === tab.id
                  ? 'bg-[var(--q-accent-soft)] text-[var(--q-accent)]'
                  : 'text-[var(--q-text-secondary)] hover:text-[var(--q-text)] hover:bg-[var(--q-surface-secondary)]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <QButton variant="primary" size="sm" onClick={() => handleQuickCreate()}>
          <Plus className="w-3.5 h-3.5" />
          Новая заметка
        </QButton>
      </div>

      <div className="flex-1 flex overflow-hidden">
        {showList && (
          <aside className="w-full md:w-80 border-r border-[var(--q-divider)] bg-[var(--q-surface)] flex flex-col overflow-hidden shrink-0">
            {filter === 'inbox' && (
              <div className="px-4 py-3 border-b border-[var(--q-divider)] bg-[var(--q-bg)]/50 text-[12.5px] text-[var(--q-text-secondary)] flex items-start gap-2">
                <Inbox className="w-4 h-4 shrink-0 mt-0.5 text-[var(--q-accent)]" />
                <span>Раздел «Входящие» для быстрых мыслей и будущей интеграции с Telegram.</span>
              </div>
            )}

            <div className="flex-1 overflow-y-auto divide-y divide-[var(--q-divider)] pb-24">
              {filteredNotes.length === 0 ? (
                <div className="p-6 text-center text-[13.5px] text-[var(--q-text-secondary)]">
                  Заметок пока нет.
                </div>
              ) : (
                filteredNotes.map((n) => {
                  const isActive = activeNote?.id === n.id;
                  return (
                    <button
                      key={n.id}
                      type="button"
                      onClick={() => {
                        setActiveNote(n.id);
                        setMobileShowDetail(true);
                      }}
                      className={`w-full px-4 py-3.5 text-left transition-colors ${
                        isActive
                          ? 'bg-[var(--q-accent-soft)]/60'
                          : 'hover:bg-[var(--q-surface-secondary)]/50'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11.5px] text-[var(--q-text-secondary)]">
                          {NOTE_KIND_LABELS[n.kind]}
                        </span>
                        {n.pinned && <Pin className="w-3 h-3 text-[var(--q-accent)]" />}
                      </div>
                      <p className="mt-0.5 text-[15px] font-medium text-[var(--q-text)] truncate">
                        {n.title || n.body.split('\n')[0] || 'Новая заметка'}
                      </p>
                      <p className="mt-1 text-[12.5px] text-[var(--q-text-secondary)] truncate">
                        {formatRelativeDateRu(n.updatedAt)}
                        {n.tags.length > 0 ? ` · ${n.tags.map((t) => `#${t}`).join(' ')}` : ''}
                      </p>
                    </button>
                  );
                })
              )}
            </div>
          </aside>
        )}

        {showDetail && (
          <main className="flex-1 overflow-y-auto bg-[var(--q-surface)] px-5 sm:px-12 py-7 pb-28">
            {!activeNote ? (
              <QEmptyState
                icon={<StickyNote className="w-6 h-6" />}
                title="Быстрые заметки и идеи"
                description="Записывайте диалоги, чек-листы и случайные мысли без лишних форм."
                action={
                  <QButton variant="primary" onClick={() => handleQuickCreate()}>
                    <Plus className="w-4 h-4" />
                    Записать мысль
                  </QButton>
                }
              />
            ) : (
              <div className="max-w-2xl mx-auto">
                {/* Note Action Header */}
                <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
                  <div className="flex items-center gap-2">
                    {isMobile && (
                      <button
                        type="button"
                        onClick={() => setMobileShowDetail(false)}
                        className="inline-flex items-center gap-1 text-[14px] font-medium text-[var(--q-accent)] mr-1"
                      >
                        <ArrowLeft className="w-4 h-4" />
                        Заметки
                      </button>
                    )}
                    <select
                      aria-label="Тип заметки"
                      value={activeNote.kind}
                      onChange={(e) => {
                        const kind = e.target.value as NoteKind;
                        updateNote(book.id, activeNote.id, {
                          kind,
                          checklist:
                            kind === 'checklist' && activeNote.checklist.length === 0
                              ? [{ id: `chk-${Date.now()}`, text: '', done: false }]
                              : activeNote.checklist,
                        });
                      }}
                      className="h-8 px-2.5 rounded-[8px] bg-[var(--q-bg)] border border-[var(--q-divider)] text-[13px] text-[var(--q-text)] focus:outline-none"
                    >
                      {(Object.keys(NOTE_KIND_LABELS) as NoteKind[]).map((k) => (
                        <option key={k} value={k}>
                          {NOTE_KIND_LABELS[k]}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      title={activeNote.pinned ? 'Открепить' : 'Закрепить'}
                      aria-label={activeNote.pinned ? 'Открепить заметку' : 'Закрепить заметку'}
                      onClick={() =>
                        updateNote(book.id, activeNote.id, { pinned: !activeNote.pinned })
                      }
                      className={`w-9 h-9 rounded-[9px] flex items-center justify-center transition-colors ${
                        activeNote.pinned
                          ? 'bg-[var(--q-accent-soft)] text-[var(--q-accent)]'
                          : 'text-[var(--q-text-secondary)] hover:bg-[var(--q-surface-secondary)]'
                      }`}
                    >
                      <Pin className="w-4 h-4" />
                    </button>

                    <button
                      type="button"
                      title="Прикрепить изображение"
                      aria-label="Прикрепить изображение"
                      onClick={() => imageInputRef.current?.click()}
                      className="w-9 h-9 rounded-[9px] flex items-center justify-center text-[var(--q-text-secondary)] hover:bg-[var(--q-surface-secondary)]"
                    >
                      <ImagePlus className="w-4 h-4" />
                    </button>
                    <input
                      ref={imageInputRef}
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) handleImageUpload(f);
                      }}
                    />

                    <button
                      type="button"
                      title={activeNote.archived ? 'Вернуть из архива' : 'Архивировать'}
                      aria-label={activeNote.archived ? 'Вернуть из архива' : 'Архивировать'}
                      onClick={() =>
                        updateNote(book.id, activeNote.id, { archived: !activeNote.archived })
                      }
                      className="w-9 h-9 rounded-[9px] flex items-center justify-center text-[var(--q-text-secondary)] hover:bg-[var(--q-surface-secondary)]"
                    >
                      <Archive className="w-4 h-4" />
                    </button>

                    <button
                      type="button"
                      title="Удалить заметку"
                      aria-label="Удалить заметку"
                      onClick={() => {
                        deleteNote(book.id, activeNote.id);
                        setMobileShowDetail(false);
                      }}
                      className="w-9 h-9 rounded-[9px] flex items-center justify-center text-[var(--q-text-secondary)] hover:text-[var(--q-danger)] hover:bg-[var(--q-danger)]/10"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Note Title */}
                <input
                  type="text"
                  value={activeNote.title}
                  onChange={(e) =>
                    updateNote(book.id, activeNote.id, { title: e.target.value })
                  }
                  placeholder="Заголовок заметки"
                  className="w-full bg-transparent text-[24px] font-semibold tracking-tight text-[var(--q-text)] placeholder:text-[var(--q-text-secondary)]/50 focus:outline-none mb-3"
                />

                {/* Optional Link field */}
                {activeNote.kind === 'link' && (
                  <div className="mb-4 flex items-center gap-2">
                    <input
                      type="url"
                      value={activeNote.linkUrl || ''}
                      onChange={(e) =>
                        updateNote(book.id, activeNote.id, { linkUrl: e.target.value })
                      }
                      placeholder="https://…"
                      className="flex-1 h-9 px-3 rounded-[9px] bg-[var(--q-bg)] border border-[var(--q-divider)] text-[14px] text-[var(--q-text)] focus:outline-none focus:border-[var(--q-accent)]"
                    />
                    {activeNote.linkUrl && (
                      <a
                        href={activeNote.linkUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="w-9 h-9 rounded-[9px] border border-[var(--q-divider)] flex items-center justify-center text-[var(--q-accent)]"
                      >
                        <ExternalLink className="w-4 h-4" />
                      </a>
                    )}
                  </div>
                )}

                {activeNote.imageUrl && (
                  <div className="mb-5 relative rounded-[14px] overflow-hidden bg-[var(--q-surface-secondary)]">
                    <img
                      src={activeNote.imageUrl}
                      alt=""
                      referrerPolicy="no-referrer"
                      className="max-h-72 w-full object-cover"
                    />
                    <button
                      type="button"
                      onClick={() => updateNote(book.id, activeNote.id, { imageUrl: undefined })}
                      className="absolute top-2.5 right-2.5 px-2.5 py-1 rounded-[8px] q-glass text-[12px] font-medium"
                    >
                      Убрать фото
                    </button>
                  </div>
                )}

                {/* Note Body */}
                <textarea
                  ref={bodyRef}
                  rows={activeNote.kind === 'checklist' ? 3 : 10}
                  value={activeNote.body}
                  onChange={(e) =>
                    updateNote(book.id, activeNote.id, { body: e.target.value })
                  }
                  placeholder="Запишите мысль, фрагмент диалога или идею…"
                  className="w-full bg-transparent text-[16.5px] leading-[1.7] font-manuscript text-[var(--q-text)] placeholder:text-[var(--q-text-secondary)]/55 focus:outline-none resize-none"
                />

                {/* Checklist Section */}
                {(activeNote.kind === 'checklist' || activeNote.checklist.length > 0) && (
                  <div className="mt-4 space-y-2 border-t border-[var(--q-divider)] pt-4">
                    {activeNote.checklist.map((item) => (
                      <div key={item.id} className="flex items-center gap-2.5">
                        <button
                          type="button"
                          aria-label={item.done ? 'Снять отметку' : 'Отметить выполненным'}
                          onClick={() =>
                            updateNote(book.id, activeNote.id, {
                              checklist: activeNote.checklist.map((c) =>
                                c.id === item.id ? { ...c, done: !c.done } : c
                              ),
                            })
                          }
                          className="text-[var(--q-accent)] shrink-0"
                        >
                          {item.done ? (
                            <CheckSquare className="w-5 h-5" />
                          ) : (
                            <Square className="w-5 h-5 text-[var(--q-text-secondary)]" />
                          )}
                        </button>
                        <input
                          type="text"
                          value={item.text}
                          onChange={(e) =>
                            updateNote(book.id, activeNote.id, {
                              checklist: activeNote.checklist.map((c) =>
                                c.id === item.id ? { ...c, text: e.target.value } : c
                              ),
                            })
                          }
                          placeholder="Пункт списка…"
                          className={`flex-1 bg-transparent text-[15px] focus:outline-none ${
                            item.done
                              ? 'line-through text-[var(--q-text-secondary)]'
                              : 'text-[var(--q-text)]'
                          }`}
                        />
                        <button
                          type="button"
                          aria-label="Удалить пункт"
                          onClick={() =>
                            updateNote(book.id, activeNote.id, {
                              checklist: activeNote.checklist.filter((c) => c.id !== item.id),
                            })
                          }
                          className="text-[var(--q-text-secondary)] hover:text-[var(--q-danger)] p-1"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                    <button
                      type="button"
                      onClick={() =>
                        updateNote(book.id, activeNote.id, {
                          checklist: [
                            ...activeNote.checklist,
                            { id: `chk-${Date.now()}`, text: '', done: false },
                          ],
                        })
                      }
                      className="text-[13.5px] font-medium text-[var(--q-accent)] pt-1"
                    >
                      + Добавить пункт
                    </button>
                  </div>
                )}

                {/* Quiet Tags Row (unboxed text) */}
                <div className="mt-8 pt-4 border-t border-[var(--q-divider)] flex flex-wrap items-center gap-3 text-[13px] text-[var(--q-text-secondary)]">
                  {activeNote.tags.map((tag) => (
                    <button
                      key={tag}
                      type="button"
                      title="Нажмите, чтобы убрать тег"
                      onClick={() =>
                        updateNote(book.id, activeNote.id, {
                          tags: activeNote.tags.filter((t) => t !== tag),
                        })
                      }
                      className="hover:text-[var(--q-danger)] transition-colors"
                    >
                      #{tag}
                    </button>
                  ))}
                  <input
                    type="text"
                    value={tagDraft}
                    onChange={(e) => setTagDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && tagDraft.trim()) {
                        e.preventDefault();
                        const clean = tagDraft.trim().replace(/^#/, '');
                        if (!activeNote.tags.includes(clean)) {
                          updateNote(book.id, activeNote.id, {
                            tags: [...activeNote.tags, clean],
                          });
                        }
                        setTagDraft('');
                      }
                    }}
                    placeholder="+ тег (Enter)"
                    className="bg-transparent text-[13px] text-[var(--q-text)] placeholder:text-[var(--q-text-secondary)] focus:outline-none w-28"
                  />
                </div>
              </div>
            )}
          </main>
        )}
      </div>
    </div>
  );
};
