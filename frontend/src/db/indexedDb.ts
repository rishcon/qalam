import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { PersistedUiState, QalamPersistedState } from '../types/qalam';


/**
 * Local persistence layer (IndexedDB).
 *
 * Stores:
 * - workspace: the whole local workspace (books, logs, settings) under a single key.
 * - ui: reserved (UI state now lives in localStorage, see uiState.ts).
 * - snapshots: safety copies of the workspace taken before destructive operations
 *   (import, bulk replace). The newest MAX_SNAPSHOTS are kept.
 *
 * Every write throws on failure: callers must surface the error to the user
 * instead of pretending the data was saved.
 */

export interface WorkspaceSnapshot {
  id: string;
  createdAt: number;
  reason: string;
  state: QalamPersistedState;
}

interface QalamDBSchema extends DBSchema {
  workspace: {
    key: string;
    value: QalamPersistedState;
  };
  ui: {
    key: string;
    value: PersistedUiState;
  };
  snapshots: {
    key: string;
    value: WorkspaceSnapshot;
    indexes: { byCreatedAt: number };
  };
}

const DB_NAME = 'qalam-studio-db';
const DB_VERSION = 2;
const STATE_KEY = 'primary';
const MAX_SNAPSHOTS = 5;

let dbPromise: Promise<IDBPDatabase<QalamDBSchema>> | null = null;

function getDb() {
  if (!dbPromise) {
    dbPromise = openDB<QalamDBSchema>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('workspace')) {
          db.createObjectStore('workspace');
        }
        if (!db.objectStoreNames.contains('ui')) {
          db.createObjectStore('ui');
        }
        if (!db.objectStoreNames.contains('snapshots')) {
          const store = db.createObjectStore('snapshots', { keyPath: 'id' });
          store.createIndex('byCreatedAt', 'createdAt');
        }
      },
      blocked() {
        console.warn('IndexedDB upgrade blocked by another open tab');
      },
    }).catch((err) => {
      dbPromise = null;
      throw err;
    });
  }
  return dbPromise;
}

export async function loadWorkspaceState(): Promise<QalamPersistedState | undefined> {
  const db = await getDb();
  return db.get('workspace', STATE_KEY);
}

export async function saveWorkspaceState(state: QalamPersistedState): Promise<void> {
  const db = await getDb();
  await db.put('workspace', state, STATE_KEY);
}

export async function createSnapshot(state: QalamPersistedState, reason: string): Promise<void> {
  const db = await getDb();
  const snapshot: WorkspaceSnapshot = {
    id: `snap-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
    createdAt: Date.now(),
    reason,
    state,
  };
  const tx = db.transaction('snapshots', 'readwrite');
  await tx.store.put(snapshot);
  const keys = await tx.store.index('byCreatedAt').getAllKeys();
  const excess = keys.length - MAX_SNAPSHOTS;
  for (let i = 0; i < excess; i++) {
    await tx.store.delete(keys[i]);
  }
  await tx.done;
}

export async function listSnapshots(): Promise<WorkspaceSnapshot[]> {
  const db = await getDb();
  const all = await db.getAllFromIndex('snapshots', 'byCreatedAt');
  return all.reverse();
}

/** Ask the browser not to evict our data under storage pressure. */
export async function requestPersistentStorage(): Promise<boolean> {
  try {
    if (navigator.storage?.persisted && (await navigator.storage.persisted())) return true;
    if (navigator.storage?.persist) return await navigator.storage.persist();
  } catch {
    // Not supported: ignore.
  }
  return false;
}
