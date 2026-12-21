import React, { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { ChevronLeft, ChevronRight, Type, X } from 'lucide-react';
import { useQalamStore } from '../../store/useQalamStore';
import type { Book, ManuscriptFont } from '../../types/qalam';
import { getSortedChapters } from '../../utils/manuscript';
import { formatWordsRu } from '../../utils/text';
import { sanitizeRichHtml } from '../../utils/richText';
import { QSegmentedControl } from '../ui/Primitives';

interface ReadingModeViewProps {
  book: Book;
  initialChapterId: string | null;
  onClose: () => void;
}

export const ReadingModeView: React.FC<ReadingModeViewProps> = ({
  book,
  initialChapterId,
  onClose,
}) => {
  const settings = useQalamStore((s) => s.settings);
  const updateSettings = useQalamStore((s) => s.updateSettings);

  const chapters = getSortedChapters(book);
  const [currentIndex, setCurrentIndex] = useState(() => {
    const idx = chapters.findIndex((c) => c.id === initialChapterId);
    return idx >= 0 ? idx : 0;
  });
  const [appearanceOpen, setAppearanceOpen] = useState(false);

  const chapter = chapters[currentIndex];
  const safeHtml = useMemo(() => sanitizeRichHtml(chapter?.content), [chapter?.content]);
  const r = settings.reader;

  const themeColors =
    r.theme === 'paper'
      ? { bg: '#FFFFFF', text: '#1C1C1E', secondary: '#8E8E93', border: 'rgba(60,60,67,0.12)' }
      : r.theme === 'sepia'
        ? { bg: '#F6EFE2', text: '#352B1E', secondary: '#7D6E59', border: 'rgba(53,43,30,0.12)' }
        : r.theme === 'night'
          ? { bg: '#141416', text: '#E8E6E3', secondary: '#98989F', border: 'rgba(255,255,255,0.1)' }
          : {
              bg: 'var(--q-surface)',
              text: 'var(--q-text)',
              secondary: 'var(--q-text-secondary)',
              border: 'var(--q-divider)',
            };

  const fontCls =
    r.fontFamily === 'literata'
      ? 'font-manuscript'
      : r.fontFamily === 'system-serif'
        ? 'font-system-serif'
        : 'font-ui';

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.2 }}
      style={{ backgroundColor: themeColors.bg, color: themeColors.text }}
      className="fixed inset-0 z-50 flex flex-col overflow-hidden"
    >
      {/* Top Apple Books Reader Bar */}
      <header
        style={{ borderColor: themeColors.border }}
        className="h-14 px-4 sm:px-8 border-b flex items-center justify-between gap-4 shrink-0 pt-safe"
      >
        <button
          type="button"
          onClick={onClose}
          className="inline-flex items-center gap-1.5 text-[14px] font-medium hover:opacity-75 transition-opacity min-h-[40px]"
        >
          <X className="w-4 h-4" />
          <span>Закрыть чтение</span>
        </button>

        <p style={{ color: themeColors.secondary }} className="text-[13px] truncate max-w-[45%]">
          {book.title}
        </p>

        <div className="relative">
          <button
            type="button"
            aria-label="Настройки чтения"
            onClick={() => setAppearanceOpen((v) => !v)}
            className="min-w-[40px] min-h-[40px] rounded-[10px] flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10 transition-colors"
          >
            <Type className="w-4 h-4" />
          </button>

          {appearanceOpen && (
            <div className="absolute right-0 mt-2 w-72 p-4 rounded-[16px] q-glass shadow-[var(--q-shadow-md)] text-[var(--q-text)] space-y-4 z-50">
              <div>
                <p className="text-[12px] font-medium text-[var(--q-text-secondary)] mb-1.5">Тема страницы</p>
                <div className="grid grid-cols-4 gap-1.5">
                  {(
                    [
                      { id: 'match', label: 'Авто' },
                      { id: 'paper', label: 'Белая' },
                      { id: 'sepia', label: 'Сепия' },
                      { id: 'night', label: 'Ночь' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => updateSettings({ reader: { ...r, theme: opt.id } })}
                      className={`py-1.5 rounded-[8px] text-[12px] font-medium border ${
                        r.theme === opt.id
                          ? 'border-[var(--q-accent)] bg-[var(--q-accent-soft)] text-[var(--q-accent)]'
                          : 'border-[var(--q-divider)] text-[var(--q-text)]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <p className="text-[12px] font-medium text-[var(--q-text-secondary)] mb-1.5">Шрифт</p>
                <QSegmentedControl<ManuscriptFont>
                  layoutId="reader-font"
                  value={r.fontFamily}
                  onChange={(fontFamily) => updateSettings({ reader: { ...r, fontFamily } })}
                  options={[
                    { value: 'literata', label: 'Literata' },
                    { value: 'system-serif', label: 'Антиква' },
                    { value: 'system-sans', label: 'Гротеск' },
                  ]}
                />
              </div>

              <div>
                <div className="flex justify-between text-[12px] text-[var(--q-text-secondary)] mb-1">
                  <span>Размер текста</span>
                  <span className="tabular-nums">{r.fontSize} px</span>
                </div>
                <input
                  type="range"
                  min={15}
                  max={24}
                  value={r.fontSize}
                  onChange={(e) => updateSettings({ reader: { ...r, fontSize: Number(e.target.value) } })}
                  className="w-full accent-[var(--q-accent)]"
                />
              </div>

              <div>
                <div className="flex justify-between text-[12px] text-[var(--q-text-secondary)] mb-1">
                  <span>Ширина страницы</span>
                  <span className="tabular-nums">{r.maxWidth} px</span>
                </div>
                <input
                  type="range"
                  min={560}
                  max={820}
                  step={20}
                  value={r.maxWidth}
                  onChange={(e) => updateSettings({ reader: { ...r, maxWidth: Number(e.target.value) } })}
                  className="w-full accent-[var(--q-accent)]"
                />
              </div>
            </div>
          )}
        </div>
      </header>

      {/* Book Body */}
      <main className="flex-1 overflow-y-auto px-6 sm:px-10 py-12 sm:py-16">
        {chapter ? (
          <article style={{ maxWidth: `${r.maxWidth}px` }} className={`mx-auto ${fontCls}`}>
            <h1 className="text-[28px] sm:text-[34px] font-semibold tracking-tight leading-[1.25] mb-8 text-balance">
              {chapter.title}
            </h1>
            <div
              style={{ fontSize: `${r.fontSize}px`, lineHeight: r.lineHeight }}
              className="q-prosemirror"
              dangerouslySetInnerHTML={{ __html: safeHtml }}
            />
          </article>
        ) : (
          <p className="text-center opacity-60">В этой книге пока нет глав.</p>
        )}
      </main>

      {/* Chapter Navigation Footer */}
      {chapters.length > 0 && (
        <footer
          style={{ borderColor: themeColors.border, color: themeColors.secondary }}
          className="h-14 px-4 sm:px-8 border-t flex items-center justify-between text-[13px] shrink-0 pb-safe"
        >
          <button
            type="button"
            disabled={currentIndex <= 0}
            onClick={() => setCurrentIndex((i) => Math.max(0, i - 1))}
            className="inline-flex items-center gap-1 disabled:opacity-35 hover:opacity-80 min-h-[40px]"
          >
            <ChevronLeft className="w-4 h-4" />
            <span>Предыдущая</span>
          </button>

          <span className="tabular-nums">
            Глава {currentIndex + 1} из {chapters.length}
            {chapter ? ` · ${formatWordsRu(chapter.wordCount)}` : ''}
          </span>

          <button
            type="button"
            disabled={currentIndex >= chapters.length - 1}
            onClick={() => setCurrentIndex((i) => Math.min(chapters.length - 1, i + 1))}
            className="inline-flex items-center gap-1 disabled:opacity-35 hover:opacity-80 min-h-[40px]"
          >
            <span>Следующая</span>
            <ChevronRight className="w-4 h-4" />
          </button>
        </footer>
      )}
    </motion.div>
  );
};
