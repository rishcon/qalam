import { create } from 'zustand';
import { ApiError, authApi, NetworkError, type ApiUser } from '../api/client';

/**
 * checking      — first request in flight
 * authenticated — server confirmed the session
 * anonymous     — server reachable, no valid session: show the login screen
 * offline       — server unreachable: work with local data, retry later
 */
export type AuthStatus = 'checking' | 'authenticated' | 'anonymous' | 'offline';

interface AuthStore {
  status: AuthStatus;
  user: ApiUser | null;
  sessionId: string | null;
  checkAuth: () => Promise<void>;
  login: (username: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  /** Called when any API request reports 401 (session revoked elsewhere). */
  handleUnauthorized: () => void;
}

export function describeDevice(): string {
  const ua = navigator.userAgent;
  const os = /iPhone/.test(ua)
    ? 'iPhone'
    : /iPad/.test(ua)
      ? 'iPad'
      : /Android/.test(ua)
        ? 'Android'
        : /Mac OS X/.test(ua)
          ? 'Mac'
          : /Windows/.test(ua)
            ? 'Windows'
            : /Linux/.test(ua)
              ? 'Linux'
              : 'Устройство';
  const browser = /Edg\//.test(ua)
    ? 'Edge'
    : /Chrome\//.test(ua)
      ? 'Chrome'
      : /Firefox\//.test(ua)
        ? 'Firefox'
        : /Safari\//.test(ua)
          ? 'Safari'
          : '';
  const standalone = window.matchMedia?.('(display-mode: standalone)').matches;
  return [os, browser, standalone ? 'приложение' : ''].filter(Boolean).join(' · ');
}

export const useAuthStore = create<AuthStore>((set) => ({
  status: 'checking',
  user: null,
  sessionId: null,

  checkAuth: async () => {
    try {
      const me = await authApi.me();
      set({ status: 'authenticated', user: me.user, sessionId: me.session_id });
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        set({ status: 'anonymous', user: null, sessionId: null });
      } else if (err instanceof NetworkError || err instanceof ApiError) {
        set((s) => ({ status: s.status === 'authenticated' ? 'authenticated' : 'offline' }));
      }
    }
  },

  login: async (username, password) => {
    const me = await authApi.login(username, password, describeDevice());
    set({ status: 'authenticated', user: me.user, sessionId: me.session_id });
  },

  logout: async () => {
    try {
      await authApi.logout();
    } finally {
      set({ status: 'anonymous', user: null, sessionId: null });
    }
  },

  handleUnauthorized: () => set({ status: 'anonymous', user: null, sessionId: null }),
}));
