import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { AlertCircle, Check, Send, Sparkles, X } from 'lucide-react';
import type { Book, Chapter } from '../../types/qalam';
import { stripHtml } from '../../utils/text';
import { QBottomSheet, QButton, SPRING_GENTLE } from '../ui/Primitives';

interface AIAssistantPanelProps {
  open: boolean;
  onClose: () => void;
  isMobile: boolean;
  book: Book;
  chapter: Chapter | null;
  selectedText: string;
  onAcceptSuggestion: (original: string, proposed: string) => void;
}

type AIActionId =
  | 'proofread'
  | 'improve'
  | 'analyze_chapter'
  | 'find_contradictions'
  | 'discuss_plot'
  | 'suggest_ideas'
  | 'analyze_character';

const QUICK_ACTIONS: Array<{ id: AIActionId; label: string }> = [
  { id: 'proofread', label: 'Проверить текст' },
  { id: 'improve', label: 'Улучшить формулировку' },
  { id: 'analyze_chapter', label: 'Проанализировать главу' },
  { id: 'find_contradictions', label: 'Найти противоречия' },
  { id: 'discuss_plot', label: 'Обсудить сюжет' },
  { id: 'suggest_ideas', label: 'Предложить идеи' },
  { id: 'analyze_character', label: 'Проанализировать персонажа' },
];

export const AIAssistantPanel: React.FC<AIAssistantPanelProps> = ({
  open,
  onClose,
  isMobile,
  book,
  chapter,
  selectedText,
  onAcceptSuggestion,
}) => {
  const [statusChecked, setStatusChecked] = useState(false);
  const [apiAvailable, setApiAvailable] = useState(false);
  const [unavailableReason, setUnavailableReason] = useState('');

  const [prompt, setPrompt] = useState('');
  const [loading, setLoading] = useState(false);
  const [reply, setReply] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [suggestion, setSuggestion] = useState<{ original: string; proposed: string } | null>(null);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    fetch('/api/ai/status')
      .then((r) => r.json())
      .then((data: { available?: boolean; reason?: string }) => {
        if (cancelled) return;
        setApiAvailable(Boolean(data.available));
        setUnavailableReason(
          data.reason || 'Сервис ИИ не настроен на сервере.'
        );
        setStatusChecked(true);
      })
      .catch(() => {
        if (cancelled) return;
        setApiAvailable(false);
        setUnavailableReason('Не удалось проверить подключение к серверному API.');
        setStatusChecked(true);
      });
    return () => {
      cancelled = true;
    };
  }, [open]);

  const runAction = async (action: AIActionId | 'custom', customPrompt = '') => {
    if (!apiAvailable) return;
    setLoading(true);
    setErrorMsg(null);
    setSuggestion(null);

    const contextSummary = [
      `Книга: ${book.title}${book.subtitle ? ` — ${book.subtitle}` : ''}`,
      book.characters.length > 0
        ? `Персонажи: ${book.characters.map((c) => `${c.name} (${c.role})`).join(', ')}`
        : '',
      book.worldArticles.length > 0
        ? `Мир: ${book.worldArticles.map((a) => `${a.title}: ${a.summary}`).join('; ')}`
        : '',
    ]
      .filter(Boolean)
      .join('\n');

    try {
      const res = await fetch('/api/ai/assist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action,
          prompt: customPrompt,
          selectedText,
          chapterText: chapter ? stripHtml(chapter.content) : '',
          contextSummary,
        }),
      });
      const data = (await res.json()) as {
        reply?: string;
        suggestion?: { original: string; proposed: string };
        message?: string;
        error?: string;
      };
      if (!res.ok) {
        setErrorMsg(data.message || 'Не удалось получить ответ от ассистента.');
      } else {
        setReply(data.reply ?? null);
        setSuggestion(data.suggestion ?? null);
      }
    } catch {
      setErrorMsg('Сетевая ошибка при обращении к ассистенту.');
    } finally {
      setLoading(false);
    }
  };

  const innerContent = (
    <div className="flex flex-col h-full gap-4">
      {selectedText && (
        <div className="p-3 rounded-[12px] bg-[var(--q-bg)] border border-[var(--q-divider)]">
          <p className="text-[11.5px] font-medium text-[var(--q-text-secondary)] mb-1">
            Выделенный фрагмент
          </p>
          <p className="text-[13px] font-manuscript text-[var(--q-text)] line-clamp-4">
            {selectedText}
          </p>
        </div>
      )}

      {!statusChecked ? (
        <p className="text-[13.5px] text-[var(--q-text-secondary)]">Проверка доступности…</p>
      ) : !apiAvailable ? (
        <div className="p-4 rounded-[14px] bg-[var(--q-bg)] border border-[var(--q-divider)] flex items-start gap-3">
          <AlertCircle className="w-5 h-5 text-[var(--q-text-secondary)] shrink-0 mt-0.5" />
          <div className="text-[13.5px] leading-relaxed text-[var(--q-text-secondary)]">
            <p className="font-medium text-[var(--q-text)] mb-1">Функция сейчас недоступна</p>
            <p>{unavailableReason}</p>
          </div>
        </div>
      ) : (
        <>
          <div className="flex flex-wrap gap-1.5">
            {QUICK_ACTIONS.map((act) => (
              <button
                key={act.id}
                type="button"
                disabled={loading}
                onClick={() => runAction(act.id)}
                className="px-3 py-1.5 rounded-[9px] bg-[var(--q-bg)] border border-[var(--q-divider)] text-[12.5px] text-[var(--q-text)] hover:border-[var(--q-accent)] hover:text-[var(--q-accent)] transition-colors disabled:opacity-45"
              >
                {act.label}
              </button>
            ))}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!prompt.trim() || loading) return;
              runAction('custom', prompt.trim());
              setPrompt('');
            }}
            className="flex gap-2"
          >
            <input
              type="text"
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="Задайте вопрос по главе или сюжету…"
              className="flex-1 h-10 px-3 rounded-[10px] bg-[var(--q-bg)] border border-[var(--q-divider)] text-[13.5px] text-[var(--q-text)] focus:outline-none focus:border-[var(--q-accent)]"
            />
            <QButton type="submit" variant="primary" size="sm" disabled={!prompt.trim() || loading}>
              <Send className="w-3.5 h-3.5" />
            </QButton>
          </form>
        </>
      )}

      {loading && (
        <p className="text-[13px] text-[var(--q-text-secondary)]">Читаю текст и готовлю ответ…</p>
      )}

      {errorMsg && (
        <div className="p-3.5 rounded-[12px] bg-[var(--q-danger)]/10 text-[13px] text-[var(--q-danger)]">
          {errorMsg}
        </div>
      )}

      {reply && (
        <div className="flex-1 overflow-y-auto space-y-4">
          <div className="p-4 rounded-[14px] bg-[var(--q-bg)] border border-[var(--q-divider)] text-[14px] leading-relaxed text-[var(--q-text)] whitespace-pre-wrap">
            {reply}
          </div>

          {suggestion && (
            <div className="p-4 rounded-[14px] border border-[var(--q-accent)]/40 bg-[var(--q-accent-soft)]/30 space-y-3">
              <div>
                <p className="text-[11.5px] font-medium text-[var(--q-text-secondary)] mb-1">
                  Исходный текст
                </p>
                <p className="text-[13.5px] font-manuscript text-[var(--q-text-secondary)] line-through">
                  {suggestion.original}
                </p>
              </div>
              <div>
                <p className="text-[11.5px] font-medium text-[var(--q-accent)] mb-1">
                  Предлагаемая правка
                </p>
                <p className="text-[14px] font-manuscript text-[var(--q-text)]">
                  {suggestion.proposed}
                </p>
              </div>
              <div className="flex items-center gap-2 pt-1">
                <QButton
                  variant="primary"
                  size="sm"
                  onClick={() => {
                    onAcceptSuggestion(suggestion.original, suggestion.proposed);
                    setSuggestion(null);
                  }}
                >
                  <Check className="w-3.5 h-3.5" />
                  Принять правку
                </QButton>
                <QButton size="sm" variant="ghost" onClick={() => setSuggestion(null)}>
                  Отклонить
                </QButton>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );

  if (isMobile) {
    return (
      <QBottomSheet open={open} onClose={onClose} title="Ассистент автора">
        {innerContent}
      </QBottomSheet>
    );
  }

  if (!open) return null;

  return (
    <motion.aside
      initial={{ width: 0, opacity: 0 }}
      animate={{ width: 360, opacity: 1 }}
      exit={{ width: 0, opacity: 0 }}
      transition={SPRING_GENTLE}
      className="h-full border-l border-[var(--q-divider)] bg-[var(--q-surface)] flex flex-col overflow-hidden shrink-0"
    >
      <div className="h-12 px-4 border-b border-[var(--q-divider)] flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2 text-[14px] font-semibold text-[var(--q-text)]">
          <Sparkles className="w-4 h-4 text-[var(--q-accent)]" />
          <span>Ассистент</span>
        </div>
        <button
          type="button"
          aria-label="Закрыть панель ассистента"
          onClick={onClose}
          className="w-8 h-8 rounded-[8px] flex items-center justify-center text-[var(--q-text-secondary)] hover:text-[var(--q-text)] hover:bg-[var(--q-surface-secondary)]"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
      <div className="flex-1 overflow-y-auto p-4">{innerContent}</div>
    </motion.aside>
  );
};
