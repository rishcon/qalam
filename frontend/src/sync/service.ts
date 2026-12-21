/**
 * Runs the sync engine at the right moments: shortly after local edits, when the app
 * becomes visible or the network returns, after login, and periodically while open.
 * Errors never touch local data; they are shown and retried with backoff.
 */
import { create } from 'zustand';
import { ApiError, NetworkError, syncApi } from '../api/client';
import { useAuthStore } from '../store/useAuthStore';
import { useQalamStore } from '../store/useQalamStore';
import { syncOnce, type SyncIO } from './engine';

export type SyncStatus = 'idle' | 'syncing' | 'synced' | 'offline' | 'error';

interface SyncStore {
  status: SyncStatus;
  lastSyncedAt: number | null;
  error: string | null;
  /** Objects too large to send (embedded images); they stay on this device only. */
  tooLarge: number;
}

export const useSyncStore = create<SyncStore>(() => ({
  status: 'idle',
  lastSyncedAt: null,
  error: null,
  tooLarge: 0,
}));

const LOCAL_DEBOUNCE_MS = 2000;
const LOCAL_MAX_WAIT_MS = 10_000;
const POLL_MS = 30_000;
const RETRY_STEPS_MS = [5_000, 15_000, 60_000, 180_000];

let running = false;
let runAgain = false;
let timer: ReturnType<typeof setTimeout> | null = null;
let firstLocalChangeAt = 0;
let retryIndex = 0;
let applyingRemote = false;
let started = false;

function canSync(): boolean {
  const q = useQalamStore.getState();
  return q.hydrated && !q.loadError && useAuthStore.getState().status === 'authenticated';
}

const io: SyncIO = {
  pull: (since) => syncApi.pull(since),
  push: (changes) => syncApi.push(changes),
  getState: () => {
    const s = useQalamStore.getState();
    return { books: s.books, writingLogs: s.writingLogs, settings: s.settings, syncMeta: s.syncMeta };
  },
  setState: (patch) => {
    applyingRemote = true;
    try {
      useQalamStore.getState().applySyncPatch(patch);
    } finally {
      applyingRemote = false;
    }
  },
};

function schedule(delay: number) {
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => {
    timer = null;
    void run();
  }, delay);
}

/** Request a sync soon (immediately by default). */
export function requestSync(delay = 0) {
  schedule(delay);
}

function onLocalChange() {
  const now = Date.now();
  if (!firstLocalChangeAt) firstLocalChangeAt = now;
  const waited = now - firstLocalChangeAt;
  schedule(Math.max(0, Math.min(LOCAL_DEBOUNCE_MS, LOCAL_MAX_WAIT_MS - waited)));
}

async function run(): Promise<void> {
  if (!canSync()) return;
  if (running) {
    runAgain = true;
    return;
  }
  running = true;
  firstLocalChangeAt = 0;
  useSyncStore.setState({ status: 'syncing' });
  try {
    const report = await syncOnce(io);
    retryIndex = 0;
    useSyncStore.setState({
      status: 'synced',
      lastSyncedAt: Date.now(),
      error: null,
      tooLarge: report.tooLarge.length,
    });
  } catch (err) {
    if (err instanceof ApiError && err.status === 401) {
      useSyncStore.setState({ status: 'idle', error: null });
      useAuthStore.getState().handleUnauthorized();
    } else {
      const offline = err instanceof NetworkError;
      if (!offline) console.error('Sync failed:', err);
      useSyncStore.setState({
        status: offline ? 'offline' : 'error',
        error: offline
          ? null
          : err instanceof ApiError
            ? err.message
            : 'Не удалось синхронизировать изменения',
      });
      schedule(RETRY_STEPS_MS[Math.min(retryIndex, RETRY_STEPS_MS.length - 1)]);
      retryIndex++;
    }
  } finally {
    running = false;
    if (runAgain) {
      runAgain = false;
      schedule(300);
    }
  }
}

/** Wires sync triggers. Safe to call more than once. */
export function startSyncService(): () => void {
  if (started) return () => undefined;
  started = true;

  const unsubStore = useQalamStore.subscribe((state, prev) => {
    if (applyingRemote) return;
    if (state.books !== prev.books || state.writingLogs !== prev.writingLogs || state.settings !== prev.settings) {
      if (state.hydrated && prev.hydrated) onLocalChange();
    }
    if (state.hydrated && !prev.hydrated) requestSync();
  });
  const unsubAuth = useAuthStore.subscribe((state, prev) => {
    if (state.status === 'authenticated' && prev.status !== 'authenticated') requestSync();
  });
  // Visible: fetch what changed elsewhere. Hidden (switching apps, locking the phone):
  // send pending edits right away, while the page is still allowed to run.
  const onVisible = () => requestSync();
  const onOnline = () => requestSync();
  document.addEventListener('visibilitychange', onVisible);
  window.addEventListener('online', onOnline);
  const poll = setInterval(() => {
    if (document.visibilityState === 'visible' && !timer && !running) void run();
  }, POLL_MS);
  requestSync();

  return () => {
    started = false;
    unsubStore();
    unsubAuth();
    document.removeEventListener('visibilitychange', onVisible);
    window.removeEventListener('online', onOnline);
    clearInterval(poll);
    if (timer) clearTimeout(timer);
  };
}
