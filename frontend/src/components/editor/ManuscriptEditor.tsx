import React, { useEffect, useRef, useState } from 'react';
import { EditorContent, useEditor, useEditorState } from '@tiptap/react';
import { BubbleMenu } from '@tiptap/react/menus';
import Placeholder from '@tiptap/extension-placeholder';
import { EditorState, TextSelection } from '@tiptap/pm/state';
import { AnimatePresence, motion } from 'motion/react';
import {
  Bold,
  BookOpen,
  ChevronDown,
  ChevronUp,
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
import { createManuscriptSchemaExtensions, findTextRanges, normalizeForMatch } from '../../utils/richText';
import { QButton, QContextMenu, QModal } from '../ui/Primitives';
import {
  SearchExtension,
  getSearchState,
  goToMatch,
  replaceAllMatches,
  replaceCurrentMatch,
  setSearchQuery,
} from './searchExtension';

interface ManuscriptEditorProps {
  book: Book;
  chapter: Chapter;
  isMobile: boolean;
  onOpenAiWithSelection: (selectedText: string) => void;
  externalEditorAction?: { replaceOriginal: string; replacement: string } | null;
  onClearExternalAction?: (applied: boolean) => void;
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
  const saveCursor = useQalamStore((s) => s.saveCursor);

  const [titleDraft, setTitleDraft] = useState(chapter.title);
  const [findOpen, setFindOpen] = useState(false);
  const [findQuery, setFindQuery] = useState('');
  const [replaceQuery, setReplaceQuery] = useState('');
  const [findFeedback, setFindFeedback] = useState<string | null>(null);
  const [caseSensitive, setCaseSensitive] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const searchParamsRef = useRef({ open: false, query: '', caseSensitive: false });
  searchParamsRef.current = { open: findOpen, query: findQuery, caseSensitive };
  const [versionsOpen, setVersionsOpen] = useState(false);
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const [focusHoverTop, setFocusHoverTop] = useState(false);
  const [versionLabel, setVersionLabel] = useState('');

  const imageInputRef = useRef<HTMLInputElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const lastChapterIdRef = useRef<string>(chapter.id);
  // Refs keep editor callbacks pointed at the current book/chapter. The editor
  // instance outlives chapter switches, so closures must never capture ids.
  const bookIdRef = useRef(book.id);
  const chapterIdRef = useRef(chapter.id);
  bookIdRef.current = book.id;
  chapterIdRef.current = chapter.id;
  /** Chapter HTML the editor last loaded or emitted; anything else in the store is external. */
  const knownContentRef = useRef(chapter.content);
  const cursorTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const rememberCursor = () => {
    if (cursorTimerRef.current) clearTimeout(cursorTimerRef.current);
    cursorTimerRef.current = setTimeout(() => {
      const ed = editorRef.current;
      if (!ed || ed.isDestroyed) return;
      const { from, to } = ed.state.selection;
      saveCursor(chapterIdRef.current, { from, to, scrollTop: scrollRef.current?.scrollTop ?? 0 });
    }, 400);
  };

  // Sync title when chapter switches
  useEffect(() => {
    setTitleDraft(chapter.title);
  }, [chapter.id, chapter.title]);

  const editor = useEditor({
    extensions: [
      ...createManuscriptSchemaExtensions(),
      Placeholder.configure({
        placeholder: 'Начните писать…',
      }),
      SearchExtension,
    ],
    content: chapter.content || '<p></p>',
    editorProps: {
      attributes: {
        class: 'q-prosemirror',
        spellcheck: 'true',
        lang: 'ru',
      },
    },
    onUpdate: ({ editor: ed }) => {
      const html = ed.getHTML();
      knownContentRef.current = html;
      updateChapter(bookIdRef.current, chapterIdRef.current, { content: html });
      rememberCursor();
    },
    onSelectionUpdate: () => rememberCursor(),
  });
  const editorRef = useRef(editor);
  editorRef.current = editor;

  const searchInfo = useEditorState({
    editor,
    selector: ({ editor: ed }) => {
      const st = getSearchState(ed);
      return {
        total: st?.results.length ?? 0,
        current: st?.current ?? 0,
        canUndo: ed?.can().undo() ?? false,
        canRedo: ed?.can().redo() ?? false,
      };
    },
  });

  // Restore cursor and scroll position for the chapter.
  const restoreCursor = (chapterId: string) => {
    const ed = editorRef.current;
    if (!ed || ed.isDestroyed) return;
    const saved = useQalamStore.getState().cursorByChapter[chapterId];
    requestAnimationFrame(() => {
      if (ed.isDestroyed) return;
      if (saved) {
        const max = ed.state.doc.content.size;
        const from = Math.min(Math.max(saved.from, 1), max);
        const to = Math.min(Math.max(saved.to, from), max);
        try {
          ed.view.dispatch(ed.state.tr.setSelection(TextSelection.create(ed.state.doc, from, to)));
        } catch {
          // Position no longer valid (content changed elsewhere): ignore.
        }
        if (scrollRef.current) scrollRef.current.scrollTop = saved.scrollTop;
      } else if (scrollRef.current) {
        scrollRef.current.scrollTop = 0;
      }
    });
  };

  useEffect(() => {
    if (editor) restoreCursor(chapter.id);
    // Only on editor creation; chapter switches are handled below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editor]);

  // Update Tiptap content only when switching to another chapter or restoring a version
  useEffect(() => {
    if (!editor) return;
    if (lastChapterIdRef.current !== chapter.id) {
      lastChapterIdRef.current = chapter.id;
      knownContentRef.current = chapter.content;
      editor.commands.setContent(chapter.content || '<p></p>', { emitUpdate: false });
      // A fresh chapter must not inherit the undo history of the previous one.
      // (reconfigure() would keep plugin state, so a new EditorState is created.)
      const current = editor.view.state;
      editor.view.updateState(
        EditorState.create({ schema: current.schema, doc: current.doc, plugins: current.plugins })
      );
      const sp = searchParamsRef.current;
      if (sp.open && sp.query) setSearchQuery(editor, sp.query, sp.caseSensitive);
      restoreCursor(chapter.id);
      return;
    }
    // If chapter.content was updated externally (e.g. version restore), sync if editor isn't focused
    if (!editor.isFocused && editor.getHTML() !== chapter.content) {
      editor.commands.setContent(chapter.content || '<p></p>', { emitUpdate: false });
    }
  }, [chapter.id, chapter.content, editor]);

  // Text changed outside the editor (sync from another device, version restore) must
  // reach the editor before the next keystroke, or that keystroke would write the old
  // text back. A store subscription runs synchronously inside the store update, so
  // there is no gap, unlike an effect after render. Sync only replaces a chapter that
  // has no unsent local edits, so nothing typed here is lost.
  useEffect(() => {
    if (!editor) return;
    return useQalamStore.subscribe((state) => {
      if (editor.isDestroyed) return;
      const current = state.books
        .find((b) => b.id === bookIdRef.current)
        ?.chapters.find((c) => c.id === chapterIdRef.current);
      if (!current || current.content === knownContentRef.current) return;
      knownContentRef.current = current.content;
      if (editor.getHTML() === current.content) return;
      const { from, to } = editor.state.selection;
      editor
        .chain()
        .setMeta('addToHistory', false)
        .setContent(current.content || '<p></p>', { emitUpdate: false })
        .run();
      const max = editor.state.doc.content.size;
      try {
        editor.commands.setTextSelection({ from: Math.min(from, max), to: Math.min(to, max) });
      } catch {
        // Selection no longer valid: keep the default.
      }
    });
  }, [editor]);

  // Apply an accepted AI suggestion. The original fragment must still be present
  // verbatim; otherwise nothing is changed and the author is told why.
  useEffect(() => {
    if (!editor || !externalEditorAction) return;
    const { replaceOriginal, replacement } = externalEditorAction;
    const { from, to } = editor.state.selection;
    const selected = editor.state.doc.textBetween(from, to, '\n');

    let range: { from: number; to: number } | null = null;
    if (selected && normalizeForMatch(selected) === normalizeForMatch(replaceOriginal)) {
      range = { from, to };
    } else {
      const matches = findTextRanges(editor.state.doc, replaceOriginal.trim(), { caseSensitive: true });
      if (matches.length === 1) range = matches[0];
    }

    if (range) {
      editor.chain().focus().insertContentAt(range, replacement).run();
      setNotice('Правка применена. Отменить: Cmd/Ctrl+Z');
    } else {
      setNotice('Фрагмент изменился или встречается несколько раз — правка не применена');
    }
    onClearExternalAction?.(Boolean(range));
  }, [externalEditorAction, editor, onClearExternalAction]);

  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(null), 4000);
    return () => clearTimeout(t);
  }, [notice]);

  // Keep search results in sync with the query field.
  useEffect(() => {
    if (!editor) return;
    setSearchQuery(editor, findOpen ? findQuery : '', caseSensitive);
  }, [editor, findOpen, findQuery, caseSensitive]);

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

  const flashFeedback = (text: string) => {
    setFindFeedback(text);
    setTimeout(() => setFindFeedback(null), 2000);
  };

  const handleReplaceAll = () => {
    if (!editor || !findQuery) return;
    const count = replaceAllMatches(editor, replaceQuery);
    flashFeedback(count > 0 ? `Заменено: ${count}` : 'Совпадений не найдено');
  };

  const handleReplaceOne = () => {
    if (!editor || !findQuery) return;
    if (!replaceCurrentMatch(editor, replaceQuery)) flashFeedback('Совпадений не найдено');
    else goToMatch(editor, getSearchState(editor)?.current ?? 0);
  };

  const fontClass =
    settings.editor.fontFamily === 'literata'
      ? 'font-manuscript'
      : settings.editor.fontFamily === 'system-serif'
        ? 'font-system-serif'
        : 'font-ui';

  const wordCount = chapter.wordCount;
  const readingMinutes = estimateReadingMinutes(wordCount);
  const matchCount = searchInfo?.total ?? 0;
  const matchCurrent = searchInfo?.current ?? 0;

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
                disabled={!searchInfo?.canUndo}
                onClick={() => editor?.chain().focus().undo().run()}
                className="w-8 h-8 rounded-[8px] flex items-center justify-center text-[var(--q-text-secondary)] hover:text-[var(--q-text)] hover:bg-[var(--q-surface-secondary)] disabled:opacity-35 transition-colors"
              >
                <Undo2 className="w-4 h-4" />
              </button>
              <button
                type="button"
                aria-label="Повторить"
                title="Повторить"
                disabled={!searchInfo?.canRedo}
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
          e.target.value = '';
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
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && editor) {
                    e.preventDefault();
                    goToMatch(editor, matchCurrent + (e.shiftKey ? -1 : 1));
                  }
                  if (e.key === 'Escape') {
                    setFindOpen(false);
                    editor?.commands.focus();
                  }
                }}
                placeholder="Найти в главе…"
                aria-label="Найти в главе"
                className="h-8 px-2.5 rounded-[8px] bg-[var(--q-surface)] border border-[var(--q-divider)] text-[13px] text-[var(--q-text)] focus:outline-none focus:border-[var(--q-accent)] flex-1 min-w-[140px]"
              />
              <input
                type="text"
                value={replaceQuery}
                onChange={(e) => setReplaceQuery(e.target.value)}
                placeholder="Заменить на…"
                aria-label="Заменить на"
                className="h-8 px-2.5 rounded-[8px] bg-[var(--q-surface)] border border-[var(--q-divider)] text-[13px] text-[var(--q-text)] focus:outline-none focus:border-[var(--q-accent)] flex-1 min-w-[140px]"
              />
              {findQuery && (
                <span className="text-[12px] text-[var(--q-text-secondary)] tabular-nums px-1">
                  {matchCount > 0 ? `${matchCurrent + 1} из ${matchCount}` : 'Нет совпадений'}
                </span>
              )}
              <div className="flex items-center">
                <button
                  type="button"
                  aria-label="Предыдущее совпадение"
                  title="Предыдущее (Shift+Enter)"
                  disabled={matchCount === 0}
                  onClick={() => editor && goToMatch(editor, matchCurrent - 1)}
                  className="w-8 h-8 rounded-[8px] flex items-center justify-center text-[var(--q-text-secondary)] hover:text-[var(--q-text)] disabled:opacity-35"
                >
                  <ChevronUp className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  aria-label="Следующее совпадение"
                  title="Следующее (Enter)"
                  disabled={matchCount === 0}
                  onClick={() => editor && goToMatch(editor, matchCurrent + 1)}
                  className="w-8 h-8 rounded-[8px] flex items-center justify-center text-[var(--q-text-secondary)] hover:text-[var(--q-text)] disabled:opacity-35"
                >
                  <ChevronDown className="w-4 h-4" />
                </button>
              </div>
              <button
                type="button"
                aria-pressed={caseSensitive}
                title="Учитывать регистр"
                onClick={() => setCaseSensitive((v) => !v)}
                className={`h-8 px-2 rounded-[8px] text-[12px] font-medium transition-colors ${
                  caseSensitive
                    ? 'bg-[var(--q-accent-soft)] text-[var(--q-accent)]'
                    : 'text-[var(--q-text-secondary)] hover:text-[var(--q-text)]'
                }`}
              >
                Aa
              </button>
              <QButton size="sm" variant="ghost" onClick={handleReplaceOne} disabled={matchCount === 0}>
                Заменить
              </QButton>
              <QButton size="sm" onClick={handleReplaceAll} disabled={matchCount === 0}>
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
      <div
        ref={scrollRef}
        onScroll={rememberCursor}
        className="flex-1 overflow-y-auto px-5 sm:px-10 pt-10 sm:pt-14 pb-28"
      >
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
          {notice ? (
            <span role="status" className="text-[var(--q-text)] truncate ml-3">
              {notice}
            </span>
          ) : (
            <span className="hidden sm:inline">Cmd/Ctrl+K — поиск · Cmd/Ctrl+F — по главе</span>
          )}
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
