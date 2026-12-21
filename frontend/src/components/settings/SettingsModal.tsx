import React, { useEffect, useRef, useState } from 'react';
import { BookPlus, Download, Smartphone, Upload } from 'lucide-react';
import { useQalamStore } from '../../store/useQalamStore';
import type { ManuscriptFont, ThemeMode } from '../../types/qalam';
import { exportBookToMarkdown } from '../../utils/text';
import { usePWAInstall } from '../../hooks/usePWA';
import { QButton, QModal, QSegmentedControl } from '../ui/Primitives';
import { useAuthStore } from '../../store/useAuthStore';
import { AccountSection } from './AccountSection';

interface SettingsModalProps {
  open: boolean;
  onClose: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({ open, onClose }) => {
  const settings = useQalamStore((s) => s.settings);
  const books = useQalamStore((s) => s.books);
  const writingLogs = useQalamStore((s) => s.writingLogs);
  const activeBookId = useQalamStore((s) => s.activeBookId);
  const updateSettings = useQalamStore((s) => s.updateSettings);
  const importState = useQalamStore((s) => s.importState);
  const addDemoBook = useQalamStore((s) => s.addDemoBook);

  const authStatus = useAuthStore((s) => s.status);
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);
  const [aiStatus, setAiStatus] = useState<{ available: boolean; model?: string; reason?: string } | null>(null);
  const [importMessage, setImportMessage] = useState<string | null>(null);
  const [pendingImport, setPendingImport] = useState<{ name: string; text: string; books: number } | null>(null);
  const [demoAdded, setDemoAdded] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    fetch('/api/ai/status')
      .then((r) => r.json())
      .then((d) => setAiStatus(d))
      .catch(() => setAiStatus({ available: false, reason: 'Сервер недоступен' }));
  }, [open]);

  const activeBook = books.find((b) => b.id === activeBookId) ?? books[0] ?? null;

  const downloadText = (filename: string, content: string, mime: string) => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportJson = () => {
    const payload = {
      version: 1,
      exportedAt: new Date().toISOString(),
      books,
      writingLogs,
      settings,
    };
    downloadText('qalam-backup.json', JSON.stringify(payload, null, 2), 'application/json');
  };

  const handleExportMarkdown = () => {
    if (!activeBook) return;
    const md = exportBookToMarkdown(activeBook);
    const slug = activeBook.title.replace(/[^\p{L}\p{N}]+/gu, '-').toLowerCase() || 'book';
    downloadText(`${slug}.md`, md, 'text/markdown;charset=utf-8');
  };

  return (
    <QModal open={open} onClose={onClose} title="Настройки" maxWidthClass="max-w-xl">
      <div className="space-y-6">
        {authStatus !== 'checking' && authStatus !== 'anonymous' && (
          <SettingsGroup title="Аккаунт">
            <AccountSection />
          </SettingsGroup>
        )}

        {/* Внешний вид */}
        <SettingsGroup title="Внешний вид">
          <div className="p-4 flex items-center justify-between gap-4">
            <span className="text-[14.5px] text-[var(--q-text)]">Тема оформления</span>
            <QSegmentedControl<ThemeMode>
              layoutId="settings-theme"
              value={settings.theme}
              onChange={(theme) => updateSettings({ theme })}
              options={[
                { value: 'light', label: 'Светлая' },
                { value: 'dark', label: 'Тёмная' },
                { value: 'system', label: 'Системная' },
              ]}
            />
          </div>
        </SettingsGroup>

        {/* Редактор */}
        <SettingsGroup title="Редактор">
          <div className="p-4 flex flex-wrap items-center justify-between gap-3">
            <span className="text-[14.5px] text-[var(--q-text)]">Шрифт рукописи</span>
            <QSegmentedControl<ManuscriptFont>
              layoutId="settings-font"
              value={settings.editor.fontFamily}
              onChange={(fontFamily) =>
                updateSettings({ editor: { ...settings.editor, fontFamily } })
              }
              options={[
                { value: 'literata', label: 'Literata' },
                { value: 'system-serif', label: 'Антиква' },
                { value: 'system-sans', label: 'Гротеск' },
              ]}
            />
          </div>
          <div className="p-4 space-y-2">
            <div className="flex justify-between text-[14px]">
              <span className="text-[var(--q-text)]">Размер текста</span>
              <span className="text-[var(--q-text-secondary)] tabular-nums">
                {settings.editor.fontSize} px
              </span>
            </div>
            <input
              type="range"
              min={15}
              max={24}
              value={settings.editor.fontSize}
              onChange={(e) =>
                updateSettings({
                  editor: { ...settings.editor, fontSize: Number(e.target.value) },
                })
              }
              className="w-full accent-[var(--q-accent)]"
            />
          </div>
          <div className="p-4 space-y-2">
            <div className="flex justify-between text-[14px]">
              <span className="text-[var(--q-text)]">Межстрочный интервал</span>
              <span className="text-[var(--q-text-secondary)] tabular-nums">
                {settings.editor.lineHeight.toFixed(1)}
              </span>
            </div>
            <input
              type="range"
              min={1.4}
              max={2.2}
              step={0.1}
              value={settings.editor.lineHeight}
              onChange={(e) =>
                updateSettings({
                  editor: { ...settings.editor, lineHeight: Number(e.target.value) },
                })
              }
              className="w-full accent-[var(--q-accent)]"
            />
          </div>
          <div className="p-4 space-y-2">
            <div className="flex justify-between text-[14px]">
              <span className="text-[var(--q-text)]">Ширина области текста</span>
              <span className="text-[var(--q-text-secondary)] tabular-nums">
                {settings.editor.maxWidth} px
              </span>
            </div>
            <input
              type="range"
              min={640}
              max={800}
              step={20}
              value={settings.editor.maxWidth}
              onChange={(e) =>
                updateSettings({
                  editor: { ...settings.editor, maxWidth: Number(e.target.value) },
                })
              }
              className="w-full accent-[var(--q-accent)]"
            />
          </div>
        </SettingsGroup>

        {/* Цели написания */}
        <SettingsGroup title="Цели написания">
          <div className="p-4 flex items-center justify-between gap-4">
            <div>
              <p className="text-[14.5px] text-[var(--q-text)]">Дневная норма слов</p>
              <p className="text-[12.5px] text-[var(--q-text-secondary)]">
                Используется для кольца прогресса
              </p>
            </div>
            <input
              type="number"
              min={50}
              max={10000}
              step={50}
              value={settings.dailyWordGoal}
              onChange={(e) =>
                updateSettings({ dailyWordGoal: Math.max(50, Number(e.target.value) || 500) })
              }
              className="w-24 h-9 px-3 rounded-[9px] bg-[var(--q-bg)] border border-[var(--q-divider)] text-right text-[14px] tabular-nums text-[var(--q-text)]"
            />
          </div>
        </SettingsGroup>

        {/* Экспорт и импорт + Данные */}
        <SettingsGroup title="Данные, экспорт и импорт">
          <div className="p-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-[14.5px] text-[var(--q-text)]">Пример книги</p>
              <p className="text-[12.5px] text-[var(--q-text-secondary)]">
                {demoAdded
                  ? 'Пример добавлен в библиотеку'
                  : 'Добавляет в библиотеку демонстрационную книгу. Ваши книги не затрагиваются'}
              </p>
            </div>
            <QButton
              size="sm"
              disabled={demoAdded}
              onClick={() => {
                addDemoBook();
                setDemoAdded(true);
              }}
            >
              <BookPlus className="w-3.5 h-3.5" />
              Добавить пример
            </QButton>
          </div>
          <div className="p-4 flex flex-wrap gap-2">
            <QButton size="sm" onClick={handleExportJson}>
              <Download className="w-3.5 h-3.5" />
              Резервная копия JSON
            </QButton>
            {activeBook && (
              <QButton size="sm" onClick={handleExportMarkdown}>
                <Download className="w-3.5 h-3.5" />
                Экспорт в Markdown
              </QButton>
            )}
            <QButton size="sm" onClick={() => fileInputRef.current?.click()}>
              <Upload className="w-3.5 h-3.5" />
              Импорт JSON
            </QButton>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json"
              className="hidden"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                if (!file) return;
                setImportMessage(null);
                const text = await file.text();
                let count: number;
                try {
                  const parsed = JSON.parse(text) as { books?: unknown[] };
                  count = Array.isArray(parsed.books) ? parsed.books.length : 0;
                } catch {
                  setImportMessage('Не удалось прочитать JSON-файл.');
                  return;
                }
                setPendingImport({ name: file.name, text, books: count });
              }}
            />
          </div>
          {pendingImport && (
            <div className="p-4 space-y-3">
              <p className="text-[13.5px] leading-relaxed text-[var(--q-text)]">
                Импорт файла «{pendingImport.name}» ({pendingImport.books}{' '}
                {pendingImport.books === 1 ? 'книга' : 'книг'}) заменит всю текущую библиотеку на этом
                устройстве. Перед заменой будет создана локальная страховочная копия.
              </p>
              <div className="flex justify-end gap-2">
                <QButton size="sm" variant="ghost" onClick={() => setPendingImport(null)}>
                  Отмена
                </QButton>
                <QButton
                  size="sm"
                  variant="danger"
                  onClick={async () => {
                    const res = await importState(pendingImport.text);
                    setPendingImport(null);
                    setImportMessage(
                      res.ok ? 'Библиотека успешно импортирована.' : res.error || 'Ошибка импорта.'
                    );
                  }}
                >
                  Заменить библиотеку
                </QButton>
              </div>
            </div>
          )}
          {importMessage && (
            <p className="px-4 pb-3 text-[13px] text-[var(--q-accent)]">{importMessage}</p>
          )}
        </SettingsGroup>

        {/* Горячие клавиши */}
        <SettingsGroup title="Горячие клавиши">
          <div className="px-4 py-3 flex items-center justify-between text-[13.5px]">
            <span className="text-[var(--q-text)]">Глобальный поиск по книге</span>
            <kbd className="px-2 py-0.5 rounded-[6px] bg-[var(--q-bg)] border border-[var(--q-divider)] text-[12px] text-[var(--q-text-secondary)]">
              Cmd / Ctrl + K
            </kbd>
          </div>
          <div className="px-4 py-3 flex items-center justify-between text-[13.5px]">
            <span className="text-[var(--q-text)]">Поиск и замена в главе</span>
            <kbd className="px-2 py-0.5 rounded-[6px] bg-[var(--q-bg)] border border-[var(--q-divider)] text-[12px] text-[var(--q-text-secondary)]">
              Cmd / Ctrl + F
            </kbd>
          </div>
          <div className="px-4 py-3 flex items-center justify-between text-[13.5px]">
            <span className="text-[var(--q-text)]">Выход из режима концентрации</span>
            <kbd className="px-2 py-0.5 rounded-[6px] bg-[var(--q-bg)] border border-[var(--q-divider)] text-[12px] text-[var(--q-text-secondary)]">
              Esc
            </kbd>
          </div>
        </SettingsGroup>

        {/* Искусственный интеллект */}
        <SettingsGroup title="Искусственный интеллект">
          <div className="p-4 flex items-center justify-between gap-4">
            <div>
              <p className="text-[14.5px] text-[var(--q-text)]">Серверный ассистент автора</p>
              <p className="text-[12.5px] text-[var(--q-text-secondary)]">
                {aiStatus
                  ? aiStatus.available
                    ? `Подключён (${aiStatus.model})`
                    : aiStatus.reason || 'Не подключён на сервере'
                  : 'Проверка состояния…'}
              </p>
            </div>
            <span className="text-[13px] font-medium text-[var(--q-text-secondary)]">
              {aiStatus?.available ? 'Готов' : 'Не активен'}
            </span>
          </div>
        </SettingsGroup>

        {/* Интеграции и PWA */}
        <SettingsGroup title="Интеграции и приложение">
          <div className="p-4 flex items-center justify-between gap-4">
            <div>
              <p className="text-[14.5px] text-[var(--q-text)]">Раздел «Входящие» (Telegram)</p>
              <p className="text-[12.5px] text-[var(--q-text-secondary)]">
                Структура заметок готова к подключению Telegram Mini App
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={settings.telegramInboxEnabled}
              onClick={() =>
                updateSettings({ telegramInboxEnabled: !settings.telegramInboxEnabled })
              }
              className={`w-12 h-7 rounded-full p-0.5 transition-colors ${
                settings.telegramInboxEnabled ? 'bg-[var(--q-accent)]' : 'bg-[var(--q-surface-tertiary)]'
              }`}
            >
              <div
                className={`w-6 h-6 rounded-full bg-white shadow-sm transition-transform ${
                  settings.telegramInboxEnabled ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>

          <div className="p-4 flex items-center justify-between gap-4">
            <div>
              <p className="text-[14.5px] text-[var(--q-text)]">Установка как приложение (PWA)</p>
              <p className="text-[12.5px] text-[var(--q-text-secondary)]">
                {isInstalled
                  ? 'Приложение уже установлено на устройство'
                  : 'Работает офлайн на компьютере и смартфоне'}
              </p>
            </div>
            {!isInstalled && (
              <>
                {isInstallable ? (
                  <QButton variant="primary" size="sm" onClick={install}>
                    <Smartphone className="w-3.5 h-3.5" />
                    Установить
                  </QButton>
                ) : isIOS ? (
                  <QButton size="sm" onClick={() => setShowIOSGuide((v) => !v)}>
                    Как установить
                  </QButton>
                ) : (
                  <span className="text-[12.5px] text-[var(--q-text-secondary)]">
                    Доступно через меню браузера
                  </span>
                )}
              </>
            )}
          </div>
          {showIOSGuide && (
            <div className="px-4 pb-4 text-[13px] text-[var(--q-text-secondary)]">
              Нажмите кнопку <strong>Поделиться</strong> в панели Safari и выберите{' '}
              <strong>На экран «Домой»</strong>.
            </div>
          )}
        </SettingsGroup>
      </div>
    </QModal>
  );
};

const SettingsGroup: React.FC<{ title: string; children: React.ReactNode }> = ({
  title,
  children,
}) => (
  <div>
    <h3 className="px-1 mb-2 text-[13px] font-medium text-[var(--q-text-secondary)]">{title}</h3>
    <div className="bg-[var(--q-surface)] rounded-[14px] border border-[var(--q-divider)] divide-y divide-[var(--q-divider)] overflow-hidden">
      {children}
    </div>
  </div>
);
