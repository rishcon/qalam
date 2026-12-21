import type { PersistedUiState } from '../types/qalam';

/**
 * UI state (open book, section, chapter, cursor positions) is small and must
 * survive abrupt page closes, so it is written synchronously to localStorage.
 */
const UI_KEY = 'qalam-ui-state';

export function loadUiState(): PersistedUiState | undefined {
  try {
    const raw = localStorage.getItem(UI_KEY);
    return raw ? (JSON.parse(raw) as PersistedUiState) : undefined;
  } catch {
    return undefined;
  }
}

export function saveUiState(state: PersistedUiState): void {
  try {
    localStorage.setItem(UI_KEY, JSON.stringify(state));
  } catch (err) {
    console.error('UI state save failed:', err);
  }
}
