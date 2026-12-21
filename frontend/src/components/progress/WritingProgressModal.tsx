import React from 'react';
import { useQalamStore } from '../../store/useQalamStore';
import type { Book } from '../../types/qalam';
import { computeStreakDays, getBookWordCount, getSortedChapters } from '../../utils/manuscript';
import { formatWordsRu, getTodayKey } from '../../utils/text';
import { QModal } from '../ui/Primitives';

interface WritingProgressModalProps {
  open: boolean;
  onClose: () => void;
  book: Book;
}

export const WritingProgressModal: React.FC<WritingProgressModalProps> = ({
  open,
  onClose,
  book,
}) => {
  const settings = useQalamStore((s) => s.settings);
  const writingLogs = useQalamStore((s) => s.writingLogs);
  const updateSettings = useQalamStore((s) => s.updateSettings);

  const todayKey = getTodayKey();
  const todayWords = writingLogs[todayKey]?.wordsWritten ?? 0;
  const dailyGoal = Math.max(50, settings.dailyWordGoal);
  const progressRatio = Math.min(1, todayWords / dailyGoal);

  const totalBookWords = getBookWordCount(book);
  const streak = computeStreakDays(writingLogs);
  const hours = Math.floor((book.timeSpentSeconds ?? 0) / 3600);
  const minutes = Math.round(((book.timeSpentSeconds ?? 0) % 3600) / 60);

  // Build last 14 days for Activity Calendar
  const days = Array.from({ length: 14 }, (_, idx) => {
    const d = new Date();
    d.setDate(d.getDate() - (13 - idx));
    const key = getTodayKey(d);
    const words = writingLogs[key]?.wordsWritten ?? 0;
    return {
      key,
      label: d.toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' }),
      words,
    };
  });

  const chapters = getSortedChapters(book);
  const radius = 52;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - progressRatio);

  return (
    <QModal open={open} onClose={onClose} title="Прогресс книги" subtitle={book.title}>
      <div className="space-y-6">
        {/* Apple Fitness style ring + summary */}
        <div className="flex items-center gap-6 p-5 rounded-[16px] bg-[var(--q-bg)] border border-[var(--q-divider)]">
          <div className="relative w-32 h-32 shrink-0 flex items-center justify-center">
            <svg className="w-32 h-32 -rotate-90" viewBox="0 0 128 128">
              <circle
                cx="64"
                cy="64"
                r={radius}
                fill="none"
                stroke="var(--q-divider)"
                strokeWidth="11"
              />
              <circle
                cx="64"
                cy="64"
                r={radius}
                fill="none"
                stroke="var(--q-accent)"
                strokeWidth="11"
                strokeLinecap="round"
                strokeDasharray={circumference}
                strokeDashoffset={dashOffset}
                className="transition-all duration-500"
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
              <span className="text-[20px] font-semibold tabular-nums text-[var(--q-text)]">
                {Math.round(progressRatio * 100)}%
              </span>
              <span className="text-[11px] text-[var(--q-text-secondary)]">сегодня</span>
            </div>
          </div>

          <div className="flex-1 min-w-0 space-y-2.5">
            <div>
              <p className="text-[12.5px] text-[var(--q-text-secondary)]">Написано сегодня</p>
              <p className="text-[20px] font-semibold tabular-nums text-[var(--q-text)]">
                {todayWords.toLocaleString('ru-RU')}{' '}
                <span className="text-[14px] font-normal text-[var(--q-text-secondary)]">
                  из {dailyGoal.toLocaleString('ru-RU')} слов
                </span>
              </p>
            </div>
            <div className="flex flex-wrap gap-x-5 gap-y-1 text-[13px] text-[var(--q-text-secondary)] tabular-nums">
              <span>Всего: {formatWordsRu(totalBookWords)}</span>
              <span>Серия: {streak} дн.</span>
              <span>
                Время: {hours > 0 ? `${hours} ч ` : ''}
                {minutes} мин
              </span>
            </div>
          </div>
        </div>

        {/* Daily Goal Adjuster */}
        <div className="flex items-center justify-between gap-4 px-1">
          <span className="text-[14px] text-[var(--q-text)]">Ежедневная цель (слов)</span>
          <div className="flex items-center gap-2">
            {[300, 500, 1000, 1500].map((goal) => (
              <button
                key={goal}
                type="button"
                onClick={() => updateSettings({ dailyWordGoal: goal })}
                className={`px-2.5 py-1 rounded-[8px] text-[13px] tabular-nums transition-colors ${
                  settings.dailyWordGoal === goal
                    ? 'bg-[var(--q-accent)] text-white font-medium'
                    : 'bg-[var(--q-bg)] text-[var(--q-text-secondary)] hover:text-[var(--q-text)]'
                }`}
              >
                {goal}
              </button>
            ))}
          </div>
        </div>

        {/* 14-day Activity Calendar */}
        <div>
          <p className="text-[13px] font-medium text-[var(--q-text-secondary)] mb-2.5">
            Активность за 14 дней
          </p>
          <div className="grid grid-cols-7 gap-2">
            {days.map((d) => {
              const ratio = Math.min(1, d.words / dailyGoal);
              const opacity = d.words === 0 ? 0.08 : 0.25 + ratio * 0.75;
              return (
                <div
                  key={d.key}
                  title={`${d.label}: ${formatWordsRu(d.words)}`}
                  className="flex flex-col items-center gap-1"
                >
                  <div
                    style={{
                      backgroundColor: d.words === 0 ? 'var(--q-text-secondary)' : 'var(--q-accent)',
                      opacity,
                    }}
                    className="w-full h-7 rounded-[7px]"
                  />
                  <span className="text-[10.5px] text-[var(--q-text-secondary)] tabular-nums">
                    {d.label.split(' ')[0]}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Progress by Chapters */}
        {chapters.length > 0 && (
          <div>
            <p className="text-[13px] font-medium text-[var(--q-text-secondary)] mb-2.5">
              По главам
            </p>
            <div className="divide-y divide-[var(--q-divider)] rounded-[12px] border border-[var(--q-divider)]">
              {chapters.map((ch) => (
                <div key={ch.id} className="px-3.5 py-2.5 flex items-center justify-between gap-3 text-[13.5px]">
                  <span className="truncate text-[var(--q-text)]">{ch.title || 'Без названия'}</span>
                  <span className="text-[var(--q-text-secondary)] tabular-nums shrink-0">
                    {formatWordsRu(ch.wordCount)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </QModal>
  );
};
