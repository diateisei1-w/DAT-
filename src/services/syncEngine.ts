import {
  deleteSyncOp,
  getOfflineDraft,
  listSyncOps,
  putSyncOp,
  saveOfflineDraft,
  type PendingSyncOp,
  type SyncOperationType,
} from './offlineDb';
import { makeId } from '../lib/textUtils';

const BASE_BACKOFF_MS = 2000;
const MAX_BACKOFF_MS = 5 * 60 * 1000;
const MAX_ATTEMPTS = 6;

export function calculateBackoffMs(attempts: number): number {
  const safe = Math.max(1, attempts);
  return Math.min(MAX_BACKOFF_MS, BASE_BACKOFF_MS * Math.pow(2, safe - 1));
}

export function buildIdempotencyKey(type: SyncOperationType, uniqueRef: string): string {
  return `${type}:${uniqueRef}`;
}

export function detectDraftConflict(localBaseUpdatedAtMs: number, serverUpdatedAtMs: number): boolean {
  if (!localBaseUpdatedAtMs || !serverUpdatedAtMs) return false;
  // Treat server modification strictly newer than the author's base snapshot by > 1s as a conflict
  return serverUpdatedAtMs > localBaseUpdatedAtMs + 1000;
}

export async function enqueueSyncOperation(input: {
  type: SyncOperationType;
  label: string;
  idempotencyKey?: string;
  payload: Record<string, unknown>;
}): Promise<PendingSyncOp> {
  const existing = await listSyncOps();
  const key = input.idempotencyKey ?? buildIdempotencyKey(input.type, makeId('op'));
  const duplicate = existing.find((op) => op.idempotencyKey === key && op.status !== 'failed');
  if (duplicate) {
    const updated: PendingSyncOp = {
      ...duplicate,
      label: input.label,
      payload: input.payload,
      status: 'pending',
      nextRetryAt: Date.now(),
    };
    await putSyncOp(updated);
    emitQueueChange();
    return updated;
  }

  const op: PendingSyncOp = {
    id: makeId('sync'),
    idempotencyKey: key,
    type: input.type,
    label: input.label.slice(0, 140),
    payload: input.payload,
    createdAt: Date.now(),
    attempts: 0,
    nextRetryAt: Date.now(),
    status: 'pending',
  };
  await putSyncOp(op);
  emitQueueChange();
  return op;
}

export type SyncExecutor = (op: PendingSyncOp) => Promise<{ ok: true } | { conflict: true; serverSnapshot?: { title: string; contentMarkdown: string; authorNote: string; updatedAtMs: number } }>;

export interface FlushResult {
  synced: number;
  failed: number;
  conflicts: number;
  remaining: number;
}

export async function flushSyncQueue(executor: SyncExecutor, forceAll = false): Promise<FlushResult> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    const ops = await listSyncOps();
    return { synced: 0, failed: 0, conflicts: 0, remaining: ops.length };
  }

  const now = Date.now();
  const ops = await listSyncOps();
  let synced = 0;
  let failed = 0;
  let conflicts = 0;

  for (const op of ops) {
    if (op.status === 'conflict') continue;
    if (!forceAll && op.nextRetryAt > now) continue;
    if (op.attempts >= MAX_ATTEMPTS && !forceAll) continue;

    await putSyncOp({ ...op, status: 'syncing' });
    try {
      const outcome = await executor(op);
      if ('conflict' in outcome && outcome.conflict) {
        conflicts++;
        await putSyncOp({
          ...op,
          status: 'conflict',
          lastError: 'Server copy is newer. Review both versions before overwriting.',
        });
        // Also attach server snapshot to the offline draft record if applicable
        if (op.type === 'draft_save' && outcome.serverSnapshot) {
          const storyId = String(op.payload.storyId ?? '');
          const chapterId = String(op.payload.chapterId ?? '');
          const existingDraft = await getOfflineDraft(storyId, chapterId);
          if (existingDraft) {
            await saveOfflineDraft({
              ...existingDraft,
              conflictServerSnapshot: outcome.serverSnapshot,
            });
          }
        }
      } else {
        synced++;
        await deleteSyncOp(op.id);
      }
    } catch (err) {
      failed++;
      const attempts = op.attempts + 1;
      await putSyncOp({
        ...op,
        attempts,
        status: attempts >= MAX_ATTEMPTS ? 'failed' : 'pending',
        nextRetryAt: Date.now() + calculateBackoffMs(attempts),
        lastError: err instanceof Error ? err.message.slice(0, 180) : 'Sync failed',
      });
    }
  }

  emitQueueChange();
  const remaining = (await listSyncOps()).length;
  return { synced, failed, conflicts, remaining };
}

type QueueListener = () => void;
const listeners = new Set<QueueListener>();

export function subscribeSyncQueueChanges(listener: QueueListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function emitQueueChange() {
  for (const fn of listeners) {
    try {
      fn();
    } catch {
      // Ignore subscriber errors
    }
  }
}

export async function discardSyncOperation(id: string): Promise<void> {
  await deleteSyncOp(id);
  emitQueueChange();
}

export async function retrySyncOperationNow(id: string): Promise<void> {
  const ops = await listSyncOps();
  const target = ops.find((o) => o.id === id);
  if (!target) return;
  await putSyncOp({ ...target, status: 'pending', nextRetryAt: Date.now(), attempts: 0 });
  emitQueueChange();
}
