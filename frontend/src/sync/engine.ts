/**
 * Sync engine: pull remote changes, then push local ones (docs/ARCHITECTURE.md, ADR-4).
 *
 * `syncOnce` holds the algorithm and talks to the outside world only through `SyncIO`,
 * so it can be tested with several simulated devices against a fake server. Every step
 * that changes the workspace is synchronous (read state → compute → write state), so
 * typing that happens while a request is in flight is never overwritten: local edits
 * made meanwhile simply show up as pending changes in the next round.
 */
import {
  applyRemoteRecords,
  flattenWorkspace,
  hashData,
  resolveConflict,
  type LocalRecord,
  type RemoteRecord,
  type ShadowEntry,
  type SyncableState,
  type SyncMeta,
  type SyncType,
} from './records';

export interface PushChange {
  id: string;
  type: SyncType;
  book_id: string | null;
  base_rev: number;
  deleted: boolean;
  data: Record<string, unknown> | null;
}

export interface PushResult {
  id: string;
  status: 'ok' | 'conflict';
  rev: number;
  seq: number | null;
  current: RemoteRecord | null;
}

export interface PullPage {
  records: RemoteRecord[];
  cursor: number;
  head: number;
  has_more: boolean;
}

export interface SyncIO {
  pull: (since: number) => Promise<PullPage>;
  push: (changes: PushChange[]) => Promise<{ results: PushResult[]; head: number }>;
  getState: () => SyncableState;
  setState: (patch: Partial<SyncableState>) => void;
}

export interface SyncReport {
  pulled: number;
  pushed: number;
  conflicts: number;
  /** Local objects too large to send (embedded images): they stay on this device. */
  tooLarge: string[];
}

/** Vercel functions accept request bodies up to 4.5 MB. */
export const MAX_BATCH_BYTES = 3_000_000;
export const MAX_RECORD_BYTES = 4_000_000;
const MAX_BATCH_ITEMS = 400;
const MAX_PUSH_ROUNDS = 3;
const MAX_ORPHANS = 2000;

function parseKey(key: string): { type: SyncType; bookId: string | null } {
  if (key === 'settings') return { type: 'settings', bookId: null };
  if (key.startsWith('log|')) return { type: 'writing_log', bookId: null };
  const [bookId, type] = key.split('|');
  return { type: type as SyncType, bookId };
}

/**
 * Applies records received from the server (pull pages or push conflicts).
 * Records the server has not seen us agree to yet are merged with local edits.
 */
export function applyIncoming(io: SyncIO, incoming: RemoteRecord[], cursor?: number): number {
  const state = io.getState();
  const meta = state.syncMeta;
  const local = flattenWorkspace(state);
  const shadow: Record<string, ShadowEntry> = { ...meta.shadow };

  const toApply: RemoteRecord[] = [];
  /** Keys whose shadow should match the data after applying (no pending local change). */
  const adopt = new Map<string, RemoteRecord>();
  /** Keys that keep a pending local change after this step. */
  const pending = new Map<string, ShadowEntry>();
  let conflicts = 0;

  // Retry items that previously arrived before their book.
  const records = [...meta.orphans, ...incoming];
  const seen = new Set<string>();
  for (let i = records.length - 1; i >= 0; i--) {
    // Keep only the newest copy of each record.
    if (seen.has(records[i].id)) records.splice(i, 1);
    else seen.add(records[i].id);
  }

  for (const r of records) {
    const known = shadow[r.id];
    if (known && known.rev >= r.rev) continue; // our own push coming back, or already applied
    const mine = local.get(r.id);
    const localChanged = mine ? !known || known.hash !== hashData(mine.data) : Boolean(known && known.hash !== null);

    if (!localChanged) {
      toApply.push(r);
      adopt.set(r.id, r);
      continue;
    }
    const resolution = resolveConflict(mine, r);
    if (mine && resolution.apply.length === 1 && hashData(mine.data) === hashData(r.data)) {
      // Same content on both sides: just record the server revision.
      toApply.push(r);
      adopt.set(r.id, r);
      continue;
    }
    conflicts++;
    toApply.push(...resolution.apply);
    if (resolution.keepLocal) {
      pending.set(r.id, { rev: r.rev, hash: r.deleted ? null : hashData(r.data) });
    } else {
      adopt.set(r.id, r);
    }
  }

  if (!toApply.length && !adopt.size && !pending.size) {
    if (cursor !== undefined && cursor !== meta.cursor) {
      io.setState({ syncMeta: { ...meta, cursor } });
    }
    return 0;
  }

  const result = applyRemoteRecords(state, toApply);
  const orphanIds = new Set(result.orphans.map((o) => o.id));
  const after = flattenWorkspace(result);
  for (const [key, r] of adopt) {
    if (orphanIds.has(key)) continue; // not applied yet: no shadow, so it is not mistaken for a local delete
    const applied = after.get(key);
    shadow[key] = { rev: r.rev, hash: r.deleted || !applied ? null : hashData(applied.data) };
  }
  for (const [key, entry] of pending) shadow[key] = entry;

  const nextMeta: SyncMeta = {
    cursor: cursor ?? meta.cursor,
    shadow,
    orphans: result.orphans.slice(-MAX_ORPHANS),
  };
  io.setState({ books: result.books, writingLogs: result.writingLogs, settings: result.settings, syncMeta: nextMeta });
  return conflicts;
}

export function collectChanges(state: SyncableState): {
  changes: PushChange[];
  sentHashes: Map<string, string | null>;
  tooLarge: string[];
} {
  const local = flattenWorkspace(state);
  const { shadow, orphans } = state.syncMeta;
  const orphanIds = new Set(orphans.map((o) => o.id));
  const changes: PushChange[] = [];
  const sentHashes = new Map<string, string | null>();
  const tooLarge: string[] = [];

  const add = (rec: LocalRecord, base: number) => {
    const size = JSON.stringify(rec.data).length;
    if (size > MAX_RECORD_BYTES) {
      tooLarge.push(rec.key);
      return;
    }
    changes.push({ id: rec.key, type: rec.type, book_id: rec.bookId, base_rev: base, deleted: false, data: rec.data });
    sentHashes.set(rec.key, hashData(rec.data));
  };

  // Books first: other devices then receive a book before its contents.
  const ordered = [...local.values()].sort((a, b) => Number(b.type === 'book') - Number(a.type === 'book'));
  for (const rec of ordered) {
    const known = shadow[rec.key];
    if (!known) add(rec, 0);
    else if (known.hash !== hashData(rec.data)) add(rec, known.rev);
  }
  for (const [key, known] of Object.entries(shadow)) {
    if (known.hash === null || local.has(key) || orphanIds.has(key)) continue;
    const { type, bookId } = parseKey(key);
    changes.push({ id: key, type, book_id: bookId, base_rev: known.rev, deleted: true, data: null });
    sentHashes.set(key, null);
  }
  return { changes, sentHashes, tooLarge };
}

function batches(changes: PushChange[]): PushChange[][] {
  const out: PushChange[][] = [];
  let current: PushChange[] = [];
  let size = 0;
  for (const c of changes) {
    const s = JSON.stringify(c).length;
    if (current.length && (size + s > MAX_BATCH_BYTES || current.length >= MAX_BATCH_ITEMS)) {
      out.push(current);
      current = [];
      size = 0;
    }
    current.push(c);
    size += s;
  }
  if (current.length) out.push(current);
  return out;
}

function recordPushResults(io: SyncIO, results: PushResult[], sentHashes: Map<string, string | null>): RemoteRecord[] {
  const meta = io.getState().syncMeta;
  const shadow = { ...meta.shadow };
  const conflicts: RemoteRecord[] = [];
  for (const r of results) {
    if (r.status === 'ok') {
      if (r.rev === 0) delete shadow[r.id]; // deletion of something the server never had
      else shadow[r.id] = { rev: r.rev, hash: sentHashes.get(r.id) ?? null };
    } else if (r.current) {
      conflicts.push(r.current);
    }
  }
  io.setState({ syncMeta: { ...meta, shadow } });
  return conflicts;
}

export async function syncOnce(io: SyncIO): Promise<SyncReport> {
  const report: SyncReport = { pulled: 0, pushed: 0, conflicts: 0, tooLarge: [] };

  // Pull everything new.
  let resetDone = false;
  for (;;) {
    const since = io.getState().syncMeta.cursor;
    const page = await io.pull(since);
    if (since > page.head && !resetDone) {
      // The server has fewer changes than we have seen: its database was replaced.
      // Forget what it supposedly had; local data is then pushed again as new.
      resetDone = true;
      io.setState({ syncMeta: { cursor: 0, shadow: {}, orphans: [] } });
      continue;
    }
    report.pulled += page.records.length;
    report.conflicts += applyIncoming(io, page.records, page.cursor);
    if (!page.has_more) break;
  }

  // Push local changes. Conflicts are merged locally and may leave new changes to push.
  for (let round = 0; round < MAX_PUSH_ROUNDS; round++) {
    const { changes, sentHashes, tooLarge } = collectChanges(io.getState());
    report.tooLarge = tooLarge;
    if (!changes.length) break;
    let conflicted = 0;
    for (const batch of batches(changes)) {
      const { results } = await io.push(batch);
      report.pushed += results.filter((r) => r.status === 'ok').length;
      const current = recordPushResults(io, results, sentHashes);
      if (current.length) {
        conflicted += current.length;
        report.conflicts += applyIncoming(io, current);
      }
    }
    if (!conflicted) break;
  }
  return report;
}

/** Number of local objects not yet on the server. */
export function countPending(state: SyncableState): number {
  return collectChanges(state).changes.length;
}
