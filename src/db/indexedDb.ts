import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { QalamPersistedState } from '../types/qalam';

interface QalamDBSchema extends DBSchema {
  workspace: {
    key: string;
    value: QalamPersistedState;
  };
}

const DB_NAME = 'qalam-studio-db';
const DB_VERSION = 1;
const STORE_NAME = 'workspace';
const STATE_KEY = 'primary';

let dbPromise: Promise<IDBPDatabase<QalamDBSchema>> | null = null;

function getDb() {
  if (!dbPromise) {
    dbPromise = openDB<QalamDBSchema>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME);
        }
      },
    });
  }
  return dbPromise;
}

export async function loadWorkspaceState(): Promise<QalamPersistedState | undefined> {
  try {
    const db = await getDb();
    return await db.get(STORE_NAME, STATE_KEY);
  } catch (err) {
    console.error('IndexedDB load failed:', err);
    return undefined;
  }
}

export async function saveWorkspaceState(state: QalamPersistedState): Promise<void> {
  try {
    const db = await getDb();
    await db.put(STORE_NAME, state, STATE_KEY);
  } catch (err) {
    console.error('IndexedDB save failed:', err);
  }
}
