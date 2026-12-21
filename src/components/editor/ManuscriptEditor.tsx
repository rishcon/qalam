import React, { useEffect, useRef, useState } from 'react';
import { EditorContent, useEditor } from '@tiptap/react';
import { BubbleMenu } from '@tiptap/react/menus';
import StarterKit from '@tiptap/starter-kit';
import Placeholder from '@tiptap/extension-placeholder';
import Image from '@tiptap/extension-image';
import Highlight from '@tiptap/extension-highlight';
import { AnimatePresence, motion } from 'motion/react';
import {
  Bold,
  BookOpen,
  Heading2,
  History,
  ImagePlus,
  Italic,
  List,
  Maximize2,
  Minimize2,
  Minus,
  MoreHorizontal,
  Quote,
  Redo2,
  Search,
  Sparkles,
  Underline as UnderlineIcon,
  Undo2,
  X,
} from 'lucide-react';
import { useQalamStore } from '../../store/useQalamStore';
import type { Book, Chapter } from '../../types/qalam';
import { estimateReadingMinutes, formatRelativeDateRu, formatWordsRu } from '../../utils/text';
import { QButton, QContextMenu, QModal } from '../ui/Primitives';

interface ManuscriptEditorProps {
  book: Book;
  chapter: Chapter;
  isMobile: boolean;
  onOpenAiWithSelection: (selectedText: string) => void;
  externalEditorAction?: { replaceOriginal: string; replacement: string } | null;
  onClearExternalAction?: () => void;
}

export const ManuscriptEditor: React.FC<ManuscriptEditorProps> = ({
  book,
  chapter,
  isMobile,
  onOpenAiWithSelection,
  externalEditorAction,
  onClearExternalAction,
}) => {
  const settings = useQalamStore((s) => s.settings);
  const focusMode = useQalamStore((s) => s.focusMode);
  const setFocusMode = useQalamStore((s) => s.setFocusMode);
  const setReadingMode = useQalamStore((s) => s.setReadingMode);
  const setAiDrawerOpen = useQalamStore((s) => s.setAiDrawerOpen);
  const updateChapter = useQalamStore((s) => s.updateChapter);
  const createManualVersion = useQalamStore((s) => s.createManualVersion);
  const restoreChapterVersion = useQalamStore((s) => s.restoreChapterVersion);

  const [titleDraft, setTitleDraft] = useState(chapter.title);
  const [findOpen, setFindOpen] = useState(false);
  const [findQuery, setFindQuery] = useState('');
  const [replaceQuery, setReplaceQuery] = useState('');
  const [findFeedback, setFindFeedback] = useState<string | null>(null);
  const [versionsOpen, setVersionsOpen] = useState(false);
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const [focusHoverTop, setFocusHoverTop] = useState(false);
  const [versionLabel, setVersionLabel] = useState('');

  const imageInputRef = useRef<HTMLInputElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const lastChapterIdRef = useRef<string>(chapter.id);

  // Sync title when chapter switches
  useEffect(() => {
    setTitleDraft(chapter.title);
  }, [chapter.id, chapter.title]);

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: { levels: [1, 2, 3] },
      }),
      Placeholder.configure({
        placeholder: 'Начните писать…',
      }),
      Image.configure({
        inline: false,
        allowBase64: true,
      }),
      Highlight.configure({ multicolor: false }),
    ],
    content: chapter.content || '<p></p>',
    editorProps: {
      attributes: {
        class: 'q-prosemirror',
      },
    },
    onUpdate: ({ editor: ed }) => {
      const html = ed.getHTML();
      updateChapter(book.id, chapter.id, { content: html });
    },
  });

  // Update Tiptap content only when switching to another chapter or restoring a version
  useEffect(() => {
    if (!editor) return;
    if (lastChapterIdRef.current !== chapter.id) {
      lastChapterIdRef.current = chapter.id;
      editor.commands.setContent(chapter.content || '<p></p>', { emitUpdate: false });
      return;
    }
    // If chapter.content was updated externally (e.g. version restore), sync if editor isn't focused
    if (!editor.isFocused && editor.getHTML() !== chapter.content) {
      editor.commands.setContent(chapter.content || '<p></p>', { emitUpdate: false });
    }
  }, [chapter.id, chapter.content, editor]);

  // Handle accepted AI replacement
  useEffect(() => {
    if (!editor || !externalEditorAction) return;
    const { replaceOriginal, replacement } = externalEditorAction;
    const currentText = editor.getText();
    const { from, to } = editor.state.selection;
    const selected = editor.state.doc.textBetween(from, to, '\n');

    if (selected && selected.trim() === replaceOriginal.trim()) {
      editor.chain().focus().insertContentAt({ from, to }, replacement).run();
    } else if (currentText.includes(replaceOriginal)) {
      const html = editor.getHTML().replace(replaceOriginal, replacement);
      editor.commands.setContent(html, { emitUpdate: true });
    } else {
      editor.chain().focus().insertContent(`\n${replacement}`).run();
    }
    onClearExternalAction?.();
  }, [externalEditorAction, editor, onClearExternalAction]);

  // Keyboard shortcuts: Cmd/Ctrl+F for in-chapter find, Esc to exit focus mode
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        setFindOpen(true);
      }
      if (e.key === 'Escape' && focusMode) {
        setFocusMode(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [focusMode, setFocusMode]);

  const handleInsertImage = (file: File) => {
    if (!editor) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        editor.chain().focus().setImage({ src: reader.result }).run();
      }
    };
    reader.readAsDataURL(file);
  };

  const countMatches = (q: string): number => {
    if (!editor || !q.trim()) return 0;
    const text = editor.getText().toLowerCase();
    const needle = q.toLowerCase();
    let count = 0;
    let idx = 0;
    while ((idx = text.indexOf(needle, idx)) !== -1) {
      count++;
      idx += needle.length;
    }
    return count;
  };

  const handleReplaceAll = () => {
    if (!editor || !findQuery) return;
    const currentHtml = editor.getHTML();
    const escaped = findQuery.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(escaped, 'gi');
    const nextHtml = currentHtml.replace(regex, replaceQuery);
    if (nextHtml !== currentHtml) {
      editor.commands.setContent(nextHtml, { emitUpdate: true });
      setFindFeedback('Замены применены');
    } else {
      setFindFeedback('Совпадений не найдено');
    }
    setTimeout(() => setFindFeedback(null), 2000);
  };

  const fontClass =
    settings.editor.fontFamily === 'literata'
      ? 'font-manuscript'
      : settings.editor.fontFamily === 'system-serif'
        ? 'font-system-serif'
        : 'font-ui';

  const wordCount = chapter.wordCount;
  const readingMinutes = estimateReadingMinutes(wordCount);
  const matchCount = countMatches(findQuery);

  return (
    <div
      className="relative flex-1 flex flex-col h-full bg-[var(--q-surface)] overflow-hidden"
      onMouseMove={(e) => {
        if (focusMode) {
          setFocusHoverTop(e.clientY < 64);
        }
      }}
    >
      {/* Minimal Editor Top Controls (Hidden in Focus Mode unless hovered at top) */}
      <AnimatePresence>
        {(!focusMode || focusHoverTop) && (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.16 }}
            className={`${
              focusMode ? 'fixed top-3 left-1/2 -translate-x-1/2 z-40 rounded-[14px] q-glass shadow-[var(--q-shadow-md)] px-3' : 'border-b border-[var(--q-divider)] px-4 sm:px-6'
            } h-11 flex items-center justify-between gap-3 shrink-0`}
          >
            <div className="flex items-center gap-1">
              <button
                type="button"
                aria-label="Отменить"
                title="Отменить (Cmd/Ctrl+Z)"
                disabled={!editor?.can().undo()}
                onClick={() => editor?.chain().focus().undo().run()}
                className="w-8 h-8 rounded-[8px] flex items-center justify-center text-[var(--q-text-secondary)] hover:text-[var(--q-text)] hover:bg-[var(--q-surface-secondary)] disabled:opacity-35 transition-colors"
              >
                <Undo2 className="w-4 h-4" />
              </button>
              <button
                type="button"
                aria-label="Повторить"
                title="Повторить"
                disabled={!editor?.can().redo()}
                onClick={() => editor?.chain().focus().redo().run()}
                className="w-8 h-8 rounded-[8px] flex items-center justify-center text-[var(--q-text-secondary)] hover:text-[var(--q-text)] hover:bg-[var(--q-surface-secondary)] disabled:opacity-35 transition-colors"
              >
                <Redo2 className="w-4 h-4" />
              </button>
            </div>

            <div className="flex items-center gap-1">
              <button
                type="button"
                aria-label="Поиск по главе"
                title="Поиск по тексту (Cmd/Ctrl+F)"
                onClick={() => setFindOpen((v) => !v)}
                className={`w-8 h-8 rounded-[8px] flex items-center justify-center transition-colors ${
                  findOpen
                    ? 'bg-[var(--q-accent-soft)] text-[var(--q-accent)]'
                    : 'text-[var(--q-text-secondary)] hover:text-[var(--q-text)] hover:bg-[var(--q-surface-secondary)]'
                }`}
              >
                <Search className="w-4 h-4" />
              </button>

              <button
                type="button"
                aria-label="История версий"
                title="История версий"
                onClick={() => setVersionsOpen(true)}
                className="w-8 h-8 rounded-[8px] flex items-center justify-center text-[var(--q-text-secondary)] hover:text-[var(--q-text)] hover:bg-[var(--q-surface-secondary)] transition-colors"
              >
                <History className="w-4 h-4" />
              </button>

              <button
                type="button"
                aria-label="Режим чтения"
                title="Режим чтения"
                onClick={() => setReadingMode(true)}
                className="w-8 h-8 rounded-[8px] flex items-center justify-center text-[var(--q-text-secondary)] hover:text-[var(--q-text)] hover:bg-[var(--q-surface-secondary)] transition-colors"
              >
                <BookOpen className="w-4 h-4" />
              </button>

              <button
                type="button"
                aria-label={focusMode ? 'Выйти из режима концентрации' : 'Режим концентрации'}
                title={focusMode ? 'Выйти из концентрации (Esc)' : 'Режим концентрации'}
                onClick={() => setFocusMode(!focusMode)}
                className="w-8 h-8 rounded-[8px] flex items-center justify-center text-[var(--q-text-secondary)] hover:text-[var(--q-text)] hover:bg-[var(--q-surface-secondary)] transition-colors"
              >
                {focusMode ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
              </button>

              <div className="relative">
                <button
                  type="button"
                  aria-label="Дополнительные инструменты редактора"
                  onClick={() => setMoreMenuOpen((v) => !v)}
                  className="w-8 h-8 rounded-[8px] flex items-center justify-center text-[var(--q-text-secondary)] hover:text-[var(--q-text)] hover:bg-[var(--q-surface-secondary)] transition-colors"
                >
                  <MoreHorizontal className="w-4 h-4" />
                </button>
                <QContextMenu
                  open={moreMenuOpen}
                  onClose={() => setMoreMenuOpen(false)}
                  actions={[
                    {
                      id: 'ai',
                      label: 'Ассистент автора',
                      icon: <Sparkles className="w-4 h-4" />,
                      onSelect: () => setAiDrawerOpen(true),
                    },
                    {
                      id: 'divider',
                      label: 'Вставить разделитель',
                      icon: <Minus className="w-4 h-4" />,
                      onSelect: () => editor?.chain().focus().setHorizontalRule().run(),
                    },
                    {
                      id: 'image',
                      label: 'Вставить изображение',
                      icon: <ImagePlus className="w-4 h-4" />,
                      onSelect: () => imageInputRef.current?.click(),
                    },
                    {
                      id: 'list',
                      label: 'Маркированный список',
                      icon: <List className="w-4 h-4" />,
                      onSelect: () => editor?.chain().focus().toggleBulletList().run(),
                    },
                  ]}
                />
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <input
        ref={imageInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) handleInsertImage(f);
        }}
      />

      {/* Find & Replace inline bar */}
      <AnimatePresence>
        {findOpen && !focusMode && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="border-b border-[var(--q-divider)] bg-[var(--q-bg)]/60 overflow-hidden"
          >
            <div className="max-w-[760px] mx-auto px-4 py-2.5 flex flex-wrap items-center gap-2">
              <input
                type="text"
                autoFocus
                value={findQuery}
                onChange={(e) => setFindQuery(e.target.value)}
                placeholder="Найти в главе…"
                className="h-8 px-2.5 rounded-[8px] bg-[var(--q-surface)] border border-[var(--q-divider)] text-[13px] text-[var(--q-text)] focus:outline-none focus:border-[var(--q-accent)] flex-1 min-w-[140px]"
              />
              <input
                type="text"
                value={replaceQuery}
                onChange={(e) => setReplaceQuery(e.target.value)}
                placeholder="Заменить на…"
                className="h-8 px-2.5 rounded-[8px] bg-[var(--q-surface)] border border-[var(--q-divider)] text-[13px] text-[var(--q-text)] focus:outline-none focus:border-[var(--q-accent)] flex-1 min-w-[140px]"
              />
              {findQuery && (
                <span className="text-[12px] text-[var(--q-text-secondary)] tabular-nums px-1">
                  {matchCount} совп.
                </span>
              )}
              <QButton size="sm" onClick={handleReplaceAll} disabled={!findQuery}>
                Заменить все
              </QButton>
              {findFeedback && (
                <span className="text-[12px] text-[var(--q-accent)]">{findFeedback}</span>
              )}
              <button
                type="button"
                aria-label="Закрыть поиск"
                onClick={() => setFindOpen(false)}
                className="w-8 h-8 rounded-[8px] flex items-center justify-center text-[var(--q-text-secondary)] hover:text-[var(--q-text)]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main Sheet Scroll Area */}
      <div ref={scrollRef} className="flex-1 overflow-y-auto px-5 sm:px-10 pt-10 sm:pt-14 pb-28">
        <div style={{ maxWidth: `${settings.editor.maxWidth}px` }} className="mx-auto">
          <textarea
            rows={1}
            value={titleDraft}
            onChange={(e) => {
              setTitleDraft(e.target.value);
              updateChapter(book.id, chapter.id, { title: e.target.value });
              e.target.style.height = 'auto';
              e.target.style.height = `${e.target.scrollHeight}px`;
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                editor?.chain().focus().run();
              }
            }}
            ref={(el) => {
              if (el) {
                el.style.height = 'auto';
                el.style.height = `${el.scrollHeight}px`;
              }
            }}
            placeholder="Название главы"
            aria-label="Название главы"
            className={`w-full bg-transparent border-none focus:outline-none resize-none overflow-hidden text-[26px] sm:text-[32px] font-semibold tracking-tight leading-[1.25] text-[var(--q-text)] placeholder:text-[var(--q-text-secondary)]/50 mb-7 ${fontClass}`}
          />

          {/* Floating iOS-style Selection Bubble Menu */}
          {editor && (
            <BubbleMenu
              editor={editor}
              options={{ placement: 'top', offset: 8 }}
              className="q-glass rounded-[12px] shadow-[var(--q-shadow-md)] px-1.5 py-1 flex items-center gap-0.5"
            >
              <BubbleBtn
                active={editor.isActive('bold')}
                label="Жирный"
                onClick={() => editor.chain().focus().toggleBold().run()}
              >
                <Bold className="w-3.5 h-3.5" />
              </BubbleBtn>
              <BubbleBtn
                active={editor.isActive('italic')}
                label="Курсив"
                onClick={() => editor.chain().focus().toggleItalic().run()}
              >
                <Italic className="w-3.5 h-3.5" />
              </BubbleBtn>
              <BubbleBtn
                active={editor.isActive('underline')}
                label="Подчёркнутый"
                onClick={() => editor.chain().focus().toggleUnderline().run()}
              >
                <UnderlineIcon className="w-3.5 h-3.5" />
              </BubbleBtn>
              <div className="w-px h-4 bg-[var(--q-divider)] mx-1" />
              <BubbleBtn
                active={editor.isActive('heading', { level: 2 })}
                label="Подзаголовок"
                onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}
              >
                <Heading2 className="w-3.5 h-3.5" />
              </BubbleBtn>
              <BubbleBtn
                active={editor.isActive('blockquote')}
                label="Цитата"
                onClick={() => editor.chain().focus().toggleBlockquote().run()}
              >
                <Quote className="w-3.5 h-3.5" />
              </BubbleBtn>
              <div className="w-px h-4 bg-[var(--q-divider)] mx-1" />
              <BubbleBtn
                active={false}
                label="Улучшить с ассистентом"
                onClick={() => {
                  const { from, to } = editor.state.selection;
                  const text = editor.state.doc.textBetween(from, to, '\n');
                  onOpenAiWithSelection(text);
                }}
              >
                <Sparkles className="w-3.5 h-3.5 text-[var(--q-accent)]" />
              </BubbleBtn>
            </BubbleMenu>
          )}

          {/* Prose Content */}
          <div
            style={{
              fontSize: `${isMobile ? Math.min(settings.editor.fontSize, 18) : settings.editor.fontSize}px`,
              lineHeight: settings.editor.lineHeight,
            }}
            className={`${fontClass} text-[var(--q-text)] min-h-[55vh]`}
          >
            <EditorContent editor={editor} />
          </div>
        </div>
      </div>

      {/* Subtle Bottom Word Count */}
      {!focusMode && (
        <div className="px-6 py-2.5 flex items-center justify-between text-[12px] text-[var(--q-text-secondary)] border-t border-[var(--q-divider)]/60 bg-[var(--q-surface)] shrink-0 tabular-nums">
          <span>
            {formatWordsRu(wordCount)} · ~{readingMinutes} мин чтения
          </span>
          <span className="hidden sm:inline">Cmd/Ctrl+K — поиск · Cmd/Ctrl+F — по главе</span>
        </div>
      )}

      {/* Version History Modal */}
      <QModal
        open={versionsOpen}
        onClose={() => setVersionsOpen(false)}
        title="История версий"
        subtitle={chapter.title}
      >
        <div className="space-y-4">
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={versionLabel}
              onChange={(e) => setVersionLabel(e.target.value)}
              placeholder="Название снимка (необязательно)"
              className="flex-1 h-9 px-3 rounded-[9px] bg-[var(--q-bg)] border border-[var(--q-divider)] text-[13.5px] text-[var(--q-text)] focus:outline-none focus:border-[var(--q-accent)]"
            />
            <QButton
              variant="primary"
              size="sm"
              onClick={() => {
                createManualVersion(book.id, chapter.id, versionLabel);
                setVersionLabel('');
              }}
            >
              Сохранить версию
            </QButton>
          </div>

          {chapter.versions.length === 0 ? (
            <p className="py-6 text-center text-[14px] text-[var(--q-text-secondary)]">
              Снимки версий создаются автоматически при значительных изменениях текста или вручную по кнопке выше.
            </p>
          ) : (
            <div className="divide-y divide-[var(--q-divider)] border border-[var(--q-divider)] rounded-[12px]">
              {chapter.versions.map((ver) => (
                <div key={ver.id} className="p-3.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-[14px] font-medium text-[var(--q-text)] truncate">
                      {ver.label || ver.title || 'Автосохранение'}
                    </p>
                    <p className="text-[12.5px] text-[var(--q-text-secondary)] tabular-nums">
                      {formatRelativeDateRu(ver.createdAt)} · {formatWordsRu(ver.wordCount)}
                    </p>
                  </div>
                  <QButton
                    size="sm"
                    onClick={() => {
                      restoreChapterVersion(book.id, chapter.id, ver.id);
                      setVersionsOpen(false);
                    }}
                  >
                    Восстановить
                  </QButton>
                </div>
              ))}
            </div>
          )}
        </div>
      </QModal>
    </div>
  );
};

const BubbleBtn: React.FC<{
  active: boolean;
  label: string;
  onClick: () => void;
  children: React.ReactNode;
}> = ({ active, label, onClick, children }) => (
  <button
    type="button"
    title={label}
    aria-label={label}
    onMouseDown={(e) => {
      e.preventDefault();
      onClick();
    }}
    className={`w-8 h-8 rounded-[8px] flex items-center justify-center transition-colors ${
      active
        ? 'bg-[var(--q-accent)] text-white'
        : 'text-[var(--q-text)] hover:bg-[var(--q-surface-secondary)]'
    }`}
  >
    {children}
  </button>
);
