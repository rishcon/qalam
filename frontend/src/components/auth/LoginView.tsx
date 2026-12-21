import React, { useState } from 'react';
import { motion } from 'motion/react';
import { ApiError, NetworkError } from '../../api/client';
import { useAuthStore } from '../../store/useAuthStore';
import { QButton, SPRING_GENTLE } from '../ui/Primitives';

const inputCls =
  'w-full h-11 px-3.5 rounded-[11px] bg-[var(--q-bg)] border border-[var(--q-divider)] text-[15px] text-[var(--q-text)] placeholder:text-[var(--q-text-secondary)] focus:outline-none focus:border-[var(--q-accent)] transition-colors';

export const LoginView: React.FC = () => {
  const login = useAuthStore((s) => s.login);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!username.trim() || !password || busy) return;
    setBusy(true);
    setError(null);
    try {
      await login(username.trim(), password);
    } catch (err) {
      if (err instanceof ApiError) setError(err.message);
      else if (err instanceof NetworkError) setError('Сервер недоступен. Проверьте подключение к интернету.');
      else setError('Не удалось войти.');
      setPassword('');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-[var(--q-bg)] text-[var(--q-text)] flex items-center justify-center px-5 pt-safe pb-safe">
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={SPRING_GENTLE}
        className="w-full max-w-[360px]"
      >
        <div className="flex flex-col items-center text-center mb-7">
          <img
            src="/icon.svg"
            alt=""
            width={56}
            height={56}
            className="w-14 h-14 rounded-[14px] shadow-[var(--q-shadow-sm)] mb-4"
          />
          <h1 className="text-[26px] font-bold tracking-tight">Qalam</h1>
          <p className="mt-1 text-[14px] text-[var(--q-text-secondary)]">Личное пространство автора</p>
        </div>

        <form
          onSubmit={submit}
          className="p-5 rounded-[20px] bg-[var(--q-surface)] border border-[var(--q-divider)] shadow-[var(--q-shadow-sm)] space-y-3.5"
        >
          <div>
            <label htmlFor="login-username" className="block text-[13px] font-medium text-[var(--q-text-secondary)] mb-1.5">
              Логин
            </label>
            <input
              id="login-username"
              type="text"
              autoComplete="username"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              autoFocus
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className={inputCls}
            />
          </div>
          <div>
            <label htmlFor="login-password" className="block text-[13px] font-medium text-[var(--q-text-secondary)] mb-1.5">
              Пароль
            </label>
            <input
              id="login-password"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className={inputCls}
            />
          </div>

          {error && (
            <p role="alert" className="text-[13px] leading-snug text-[var(--q-danger)]">
              {error}
            </p>
          )}

          <QButton
            type="submit"
            variant="primary"
            size="lg"
            className="w-full mt-1"
            disabled={busy || !username.trim() || !password}
          >
            {busy ? 'Вход…' : 'Войти'}
          </QButton>
        </form>
      </motion.div>
    </div>
  );
};
