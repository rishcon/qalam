/**
 * Minimal API client. Same-origin requests with the session cookie; every
 * state-changing request carries the X-Qalam-Client header required by the
 * backend's CSRF guard.
 */

import type { PullPage, PushChange, PushResult } from '../sync/engine';

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public retryAfter?: number
  ) {
    super(message);
  }
}

/** Thrown when the server can't be reached at all (offline, no backend). */
export class NetworkError extends Error {}

const CLIENT_HEADER = { 'X-Qalam-Client': 'web' };

export async function apiFetch<T>(
  path: string,
  init: RequestInit & { json?: unknown; timeoutMs?: number } = {}
): Promise<T> {
  const { json, timeoutMs = 15000, headers, ...rest } = init;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  let res: Response;
  try {
    res = await fetch(path, {
      credentials: 'same-origin',
      ...rest,
      signal: rest.signal ?? controller.signal,
      headers: {
        ...CLIENT_HEADER,
        ...(json !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...headers,
      },
      body: json !== undefined ? JSON.stringify(json) : rest.body,
    });
  } catch {
    throw new NetworkError('Сервер недоступен');
  } finally {
    clearTimeout(timer);
  }

  const contentType = res.headers.get('content-type') ?? '';
  const isJson = contentType.includes('application/json');
  if (!res.ok) {
    // A non-JSON error (e.g. dev proxy without backend, gateway error) means
    // the API itself is not reachable.
    if (!isJson) throw new NetworkError(`HTTP ${res.status}`);
    const body = (await res.json().catch(() => ({}))) as { error?: string; message?: string };
    const retry = Number(res.headers.get('retry-after'));
    throw new ApiError(
      res.status,
      body.error ?? 'HTTP_ERROR',
      body.message ?? 'Ошибка сервера',
      Number.isFinite(retry) && retry > 0 ? retry : undefined
    );
  }
  if (res.status === 204) return undefined as T;
  if (!isJson) throw new NetworkError('Unexpected response');
  return (await res.json()) as T;
}

export interface ApiUser {
  id: string;
  username: string;
  settings: Record<string, unknown>;
  telegram_linked: boolean;
}

export interface MeResponse {
  user: ApiUser;
  session_id: string;
}

export interface ApiSession {
  id: string;
  device_name: string;
  user_agent: string;
  ip: string;
  created_at: string;
  last_seen_at: string;
  current: boolean;
}

export const authApi = {
  me: () => apiFetch<MeResponse>('/api/auth/me', { timeoutMs: 6000 }),
  login: (username: string, password: string, deviceName: string) =>
    apiFetch<MeResponse>('/api/auth/login', {
      method: 'POST',
      json: { username, password, device_name: deviceName },
    }),
  logout: () => apiFetch<void>('/api/auth/logout', { method: 'POST' }),
  changePassword: (currentPassword: string, newPassword: string) =>
    apiFetch<void>('/api/auth/password', {
      method: 'POST',
      json: { current_password: currentPassword, new_password: newPassword },
    }),
  sessions: () => apiFetch<ApiSession[]>('/api/auth/sessions'),
  revokeSession: (id: string) => apiFetch<void>(`/api/auth/sessions/${id}`, { method: 'DELETE' }),
};


export const syncApi = {
  pull: (since: number) => apiFetch<PullPage>(`/api/sync/pull?since=${since}`, { timeoutMs: 30000 }),
  push: (changes: PushChange[]) =>
    apiFetch<{ results: PushResult[]; head: number }>('/api/sync/push', {
      method: 'POST',
      json: { changes },
      timeoutMs: 60000,
    }),
};
