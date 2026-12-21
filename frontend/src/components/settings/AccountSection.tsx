import React, { useCallback, useEffect, useState } from 'react';
import { LogOut, RefreshCw } from 'lucide-react';
import { ApiError, authApi, NetworkError, type ApiSession } from '../../api/client';
import { useAuthStore } from '../../store/useAuthStore';
import { requestSync, useSyncStore } from '../../sync/service';
import { formatRelativeDateRu } from '../../utils/text';
import { QButton, QDisclosure } from '../ui/Primitives';

const inputCls =
  'w-full h-10 px-3 rounded-[10px] bg-[var(--q-bg)] border border-[var(--q-divider)] text-[14px] text-[var(--q-text)] focus:outline-none focus:border-[var(--q-accent)]';

function errorText(err: unknown): string {
  if (err instanceof ApiError) return err.message;
  if (err instanceof NetworkError) return 'Сервер недоступен.';
  return 'Что-то пошло не так.';
}

export const AccountSection: React.FC = () => {
  const status = useAuthStore((s) => s.status);
  const user = useAuthStore((s) => s.user);
  const logout = useAuthStore((s) => s.logout);

  if (status === 'offline') {
    return (
      <div className="p-4">
        <p className="text-[14.5px] text-[var(--q-text)]">Автономный режим</p>
        <p className="text-[12.5px] text-[var(--q-text-secondary)]">
          Сервер недоступен. Работа продолжается с данными на этом устройстве.
        </p>
      </div>
    );
  }
  if (status !== 'authenticated' || !user) return null;

  return (
    <>
      <div className="p-4 flex items-center justify-between gap-4">
        <div className="min-w-0">
          <p className="text-[14.5px] text-[var(--q-text)] truncate">{user.username}</p>
          <p className="text-[12.5px] text-[var(--q-text-secondary)]">Владелец</p>
        </div>
        <QButton size="sm" variant="ghost" onClick={() => void logout()}>
          <LogOut className="w-3.5 h-3.5" />
          Выйти
        </QButton>
      </div>
      <SyncRow />
      <div className="px-4">
        <QDisclosure title="Сменить пароль">
          <PasswordForm />
        </QDisclosure>
        <QDisclosure title="Активные сессии" subtitle="Устройства, на которых выполнен вход">
          <SessionsList />
        </QDisclosure>
      </div>
    </>
  );
};

const SyncRow: React.FC = () => {
  const status = useSyncStore((s) => s.status);
  const lastSyncedAt = useSyncStore((s) => s.lastSyncedAt);
  const error = useSyncStore((s) => s.error);
  const tooLarge = useSyncStore((s) => s.tooLarge);

  const text =
    status === 'syncing'
      ? 'Синхронизация…'
      : status === 'offline'
        ? 'Нет связи с сервером. Изменения сохранены на устройстве и отправятся позже.'
        : status === 'error'
          ? `${error ?? 'Ошибка синхронизации'} Повтор автоматически.`
          : lastSyncedAt
            ? `Последний обмен: ${formatRelativeDateRu(lastSyncedAt).toLowerCase()}`
            : 'Книги синхронизируются между устройствами';

  return (
    <div className="p-4 flex items-center justify-between gap-4">
      <div className="min-w-0">
        <p className="text-[14.5px] text-[var(--q-text)]">Синхронизация</p>
        <p
          className={`text-[12.5px] ${status === 'error' ? 'text-[var(--q-danger)]' : 'text-[var(--q-text-secondary)]'}`}
          role={status === 'error' ? 'alert' : undefined}
        >
          {text}
        </p>
        {tooLarge > 0 && (
          <p className="text-[12.5px] text-[var(--q-danger)]">
            Объектов, которые слишком велики для отправки (встроенные изображения): {tooLarge}. Они остаются только на
            этом устройстве.
          </p>
        )}
      </div>
      <QButton size="sm" variant="ghost" disabled={status === 'syncing'} onClick={() => requestSync()}>
        <RefreshCw className={`w-3.5 h-3.5 ${status === 'syncing' ? 'animate-spin' : ''}`} />
        Обновить
      </QButton>
    </div>
  );
};

const PasswordForm: React.FC = () => {
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [repeat, setRepeat] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (next !== repeat) {
      setMessage({ ok: false, text: 'Новые пароли не совпадают.' });
      return;
    }
    setBusy(true);
    setMessage(null);
    try {
      await authApi.changePassword(current, next);
      setCurrent('');
      setNext('');
      setRepeat('');
      setMessage({ ok: true, text: 'Пароль изменён. Остальные устройства вышли из аккаунта.' });
    } catch (err) {
      setMessage({ ok: false, text: errorText(err) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-2.5">
      <input
        type="password"
        autoComplete="current-password"
        placeholder="Текущий пароль"
        aria-label="Текущий пароль"
        value={current}
        onChange={(e) => setCurrent(e.target.value)}
        className={inputCls}
      />
      <input
        type="password"
        autoComplete="new-password"
        placeholder="Новый пароль (не менее 10 символов)"
        aria-label="Новый пароль"
        value={next}
        onChange={(e) => setNext(e.target.value)}
        className={inputCls}
      />
      <input
        type="password"
        autoComplete="new-password"
        placeholder="Повторите новый пароль"
        aria-label="Повторите новый пароль"
        value={repeat}
        onChange={(e) => setRepeat(e.target.value)}
        className={inputCls}
      />
      {message && (
        <p
          role="status"
          className={`text-[13px] ${message.ok ? 'text-[var(--q-success)]' : 'text-[var(--q-danger)]'}`}
        >
          {message.text}
        </p>
      )}
      <div className="flex justify-end">
        <QButton type="submit" size="sm" variant="primary" disabled={busy || !current || !next || !repeat}>
          Изменить пароль
        </QButton>
      </div>
    </form>
  );
};

const SessionsList: React.FC = () => {
  const [sessions, setSessions] = useState<ApiSession[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setSessions(await authApi.sessions());
      setError(null);
    } catch (err) {
      setError(errorText(err));
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  if (error) return <p className="text-[13px] text-[var(--q-danger)]">{error}</p>;
  if (!sessions) return <p className="text-[13px] text-[var(--q-text-secondary)]">Загрузка…</p>;

  return (
    <div className="divide-y divide-[var(--q-divider)] border border-[var(--q-divider)] rounded-[12px]">
      {sessions.map((s) => (
        <div key={s.id} className="p-3 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[14px] text-[var(--q-text)] truncate">{s.device_name || 'Устройство'}</p>
            <p className="text-[12.5px] text-[var(--q-text-secondary)] truncate">
              {s.current
                ? 'Это устройство'
                : `Активность: ${formatRelativeDateRu(new Date(s.last_seen_at).getTime())}`}
              {s.ip ? ` · ${s.ip}` : ''}
            </p>
          </div>
          {!s.current && (
            <QButton
              size="sm"
              variant="danger"
              onClick={async () => {
                try {
                  await authApi.revokeSession(s.id);
                  await load();
                } catch (err) {
                  setError(errorText(err));
                }
              }}
            >
              Завершить
            </QButton>
          )}
        </div>
      ))}
    </div>
  );
};
