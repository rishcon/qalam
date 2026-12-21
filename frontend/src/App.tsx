import { useEffect } from 'react';
import { MotionConfig } from 'motion/react';
import { WifiOff } from 'lucide-react';
import { useQalamStore } from './store/useQalamStore';
import { requestPersistentStorage } from './db/indexedDb';
import { useAuthStore } from './store/useAuthStore';
import { startSyncService } from './sync/service';
import { LoginView } from './components/auth/LoginView';
import { useMediaQuery } from './hooks/useMediaQuery';
import { useOnlineStatus } from './hooks/usePWA';
import { LibraryView } from './components/library/LibraryView';
import { BookWorkspace } from './components/workspace/BookWorkspace';
import { GlobalSearchModal } from './components/search/GlobalSearchModal';
import { SettingsModal } from './components/settings/SettingsModal';
import { WritingProgressModal } from './components/progress/WritingProgressModal';

export default function App() {
  const hydrated = useQalamStore((s) => s.hydrated);
  const books = useQalamStore((s) => s.books);
  const activeBookId = useQalamStore((s) => s.activeBookId);
  const settings = useQalamStore((s) => s.settings);
  const searchOpen = useQalamStore((s) => s.searchOpen);
  const settingsOpen = useQalamStore((s) => s.settingsOpen);
  const progressOpen = useQalamStore((s) => s.progressOpen);

  const hydrate = useQalamStore((s) => s.hydrate);
  const flushPendingSave = useQalamStore((s) => s.flushPendingSave);
  const loadError = useQalamStore((s) => s.loadError);
  const setSearchOpen = useQalamStore((s) => s.setSearchOpen);
  const setSettingsOpen = useQalamStore((s) => s.setSettingsOpen);
  const setProgressOpen = useQalamStore((s) => s.setProgressOpen);

  const isMobile = useMediaQuery('(max-width: 767px)');
  const isOnline = useOnlineStatus();
  const authStatus = useAuthStore((s) => s.status);
  const checkAuth = useAuthStore((s) => s.checkAuth);

  // Session check: on start, when the connection returns and when the app is
  // brought back to the foreground (a session may have been revoked elsewhere).
  useEffect(() => {
    void checkAuth();
    const onVisible = () => {
      if (document.visibilityState === 'visible') void checkAuth();
    };
    window.addEventListener('online', checkAuth);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.removeEventListener('online', checkAuth);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [checkAuth]);

  useEffect(() => {
    hydrate();
    void requestPersistentStorage();
  }, [hydrate]);

  useEffect(() => startSyncService(), []);

  // Write pending changes immediately when the app is hidden or closed
  // (switching apps on a phone, closing the tab, locking the screen).
  useEffect(() => {
    const onHide = () => {
      if (document.visibilityState === 'hidden') void flushPendingSave();
    };
    const onPageHide = () => void flushPendingSave();
    document.addEventListener('visibilitychange', onHide);
    window.addEventListener('pagehide', onPageHide);
    return () => {
      document.removeEventListener('visibilitychange', onHide);
      window.removeEventListener('pagehide', onPageHide);
    };
  }, [flushPendingSave]);

  // Apply light / dark / system theme to <html>
  useEffect(() => {
    const root = document.documentElement;
    const mql = window.matchMedia('(prefers-color-scheme: dark)');

    const applyTheme = () => {
      const dark =
        settings.theme === 'dark' || (settings.theme === 'system' && mql.matches);
      root.classList.toggle('dark', dark);
      const themeMeta = document.querySelector('meta[name="theme-color"]');
      if (themeMeta) {
        themeMeta.setAttribute('content', dark ? '#0D0D0F' : '#F2F2F7');
      }
    };

    applyTheme();
    mql.addEventListener('change', applyTheme);
    return () => mql.removeEventListener('change', applyTheme);
  }, [settings.theme]);

  // Global Cmd/Ctrl + K search shortcut
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen(!searchOpen);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [searchOpen, setSearchOpen]);

  const activeBook = books.find((b) => b.id === activeBookId) ?? null;

  if (authStatus === 'anonymous') {
    return <LoginView />;
  }

  if (!hydrated || authStatus === 'checking') {
    return (
      <div className="min-h-screen bg-[var(--q-bg)] flex items-center justify-center">
        <div className="w-6 h-6 rounded-full border-2 border-[var(--q-divider)] border-t-[var(--q-accent)] animate-spin" />
      </div>
    );
  }

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen bg-[var(--q-bg)] text-[var(--q-text)]">
        {activeBook ? (
          <BookWorkspace book={activeBook} isMobile={isMobile} />
        ) : (
          <LibraryView isMobile={isMobile} />
        )}

        <GlobalSearchModal open={searchOpen} onClose={() => setSearchOpen(false)} />
        <SettingsModal open={settingsOpen} onClose={() => setSettingsOpen(false)} />
        {activeBook && (
          <WritingProgressModal
            open={progressOpen}
            onClose={() => setProgressOpen(false)}
            book={activeBook}
          />
        )}

        {loadError && (
          <div
            role="alert"
            className="fixed top-3 left-1/2 -translate-x-1/2 z-[60] px-4 py-2 rounded-[12px] q-glass shadow-[var(--q-shadow-md)] text-[13px] font-medium text-[var(--q-danger)]"
          >
            {loadError}
          </div>
        )}

        {!isOnline && (
          <div className="fixed bottom-4 left-4 z-50 px-3 py-1.5 rounded-[10px] q-glass shadow-[var(--q-shadow-sm)] flex items-center gap-2 text-[12px] font-medium text-[var(--q-text)]">
            <WifiOff className="w-3.5 h-3.5 text-[var(--q-text-secondary)]" />
            <span>Офлайн-режим · данные сохраняются локально</span>
          </div>
        )}
      </div>
    </MotionConfig>
  );
}
