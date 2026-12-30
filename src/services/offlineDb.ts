/**
 * Local Offline Database for Vellum (IndexedDB with safe in-memory/localStorage fallback).
 *
 * Security notes:
 * - Never stores authentication tokens, passwords, or payment credentials.
 * - Stores only downloaded literary content (stories/chapters permitted for download),
 *   offline writing drafts, conflict snapshots, and pending user-initiated sync operations.
 */

export interface OfflineChapterRecord {
  key: string; // `${storyId}::${chapterId}`
  storyId: string;
  storyTitle: string;
  authorName: string;
  chapterId: string;
  chapterTitle: string;
  chapterOrder: number;
  contentMarkdown: string;
  authorNote: string;
  sizeBytes: number;
  checksum: string;
  savedAt: number;
  updatedAt: number;
}

export interface OfflineStoryMeta {
  storyId: string;
  title: string;
  authorName: string;
  coverTone: string;
  coverUrl?: string;
  chapterCount: number;
  totalBytes: number;
  downloadedAt: number;
}

export interface OfflineDraftRecord {
  key: string; // `${storyId}::${chapterId}`
  storyId: string;
  chapterId: string;
  title: string;
  contentMarkdown: string;
  authorNote: string;
  order: number;
  status: 'draft' | 'published';
  baseUpdatedAtMs: number;
  savedAt: number;
  dirty: boolean;
  conflictServerSnapshot?: {
    title: string;
    contentMarkdown: string;
    authorNote: string;
    updatedAtMs: number;
  };
}

export type SyncOperationType =
  | 'draft_save'
  | 'progress_update'
  | 'comment_create'
  | 'bookmark_create'
  | 'message_send';

export interface PendingSyncOp {
  id: string;
  idempotencyKey: string;
  type: SyncOperationType;
  label: string;
  payload: Record<string, unknown>;
  createdAt: number;
  attempts: number;
  nextRetryAt: number;
  lastError?: string;
  status: 'pending' | 'syncing' | 'failed' | 'conflict';
}

const DB_NAME = 'vellum_offline_v1';
const DB_VERSION = 1;
const STORE_CHAPTERS = 'chapters';
const STORE_STORIES = 'stories';
const STORE_DRAFTS = 'drafts';
const STORE_QUEUE = 'sync_queue';

const FALLBACK_PREFIX = 'vellum_idb_fallback_v1_';

export function computeChecksum(input: string): string {
  // Fast non-cryptographic FNV-1a checksum to detect truncated offline copies
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = (hash * 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, '0');
}

export function estimateUtf8Bytes(input: string): number {
  if (typeof TextEncoder !== 'undefined') {
    return new TextEncoder().encode(input).byteLength;
  }
  return input.length * 2;
}

function hasIndexedDb(): boolean {
  return typeof indexedDB !== 'undefined' && indexedDB !== null;
}

let dbPromise: Promise<IDBDatabase> | null = null;

function openDb(): Promise<IDBDatabase> {
  if (!hasIndexedDb()) {
    return Promise.reject(new Error('IndexedDB unavailable'));
  }
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_CHAPTERS)) {
        const s = db.createObjectStore(STORE_CHAPTERS, { keyPath: 'key' });
        s.createIndex('storyId', 'storyId', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORE_STORIES)) {
        db.createObjectStore(STORE_STORIES, { keyPath: 'storyId' });
      }
      if (!db.objectStoreNames.contains(STORE_DRAFTS)) {
        db.createObjectStore(STORE_DRAFTS, { keyPath: 'key' });
      }
      if (!db.objectStoreNames.contains(STORE_QUEUE)) {
        db.createObjectStore(STORE_QUEUE, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => {
      dbPromise = null;
      reject(req.error ?? new Error('Failed to open IndexedDB'));
    };
  });
  return dbPromise;
}

const memoryFallback = new Map<string, Map<string, unknown>>();

function getFallbackMap(store: string): Map<string, unknown> {
  let map = memoryFallback.get(store);
  if (map) return map;
  map = new Map<string, unknown>();
  try {
    if (typeof localStorage !== 'undefined') {
      const raw = localStorage.getItem(`${FALLBACK_PREFIX}${store}`);
      if (raw) {
        const entries = JSON.parse(raw) as [string, unknown][];
        for (const [k, v] of entries) map.set(k, v);
      }
    }
  } catch {
    // Keep empty in-memory map
  }
  memoryFallback.set(store, map);
  return map;
}

function persistFallbackMap(store: string, map: Map<string, unknown>): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(`${FALLBACK_PREFIX}${store}`, JSON.stringify(Array.from(map.entries())));
    }
  } catch {
    // Quota exceeded — retain in memory only
  }
}

async function idbGetAll<T>(storeName: string): Promise<T[]> {
  try {
    const db = await openDb();
    return await new Promise<T[]>((resolve, reject) => {
      const tx = db.transaction(storeName, 'readonly');
      const req = tx.objectStore(storeName).getAll();
      req.onsuccess = () => resolve((req.result as T[]) ?? []);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return Array.from(getFallbackMap(storeName).values()) as T[];
  }
}

async function idbGet<T>(storeName: string, key: string): Promise<T | null> {
  try {
    const db = await openDb();
    return await new Promise<T | null>((resolve, reject) => {
      const tx = db.transaction(storeName, 'readonly');
      const req = tx.objectStore(storeName).get(key);
      req.onsuccess = () => resolve((req.result as T) ?? null);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return (getFallbackMap(storeName).get(key) as T) ?? null;
  }
}

async function idbPut<T>(storeName: string, key: string, value: T): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(storeName, 'readwrite');
      tx.objectStore(storeName).put(value);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    const map = getFallbackMap(storeName);
    map.set(key, value);
    persistFallbackMap(storeName, map);
  }
}

async function idbDelete(storeName: string, key: string): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(storeName, 'readwrite');
      tx.objectStore(storeName).delete(key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    const map = getFallbackMap(storeName);
    map.delete(key);
    persistFallbackMap(storeName, map);
  }
}

async function idbClear(storeName: string): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(storeName, 'readwrite');
      tx.objectStore(storeName).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    const map = getFallbackMap(storeName);
    map.clear();
    persistFallbackMap(storeName, map);
  }
}

// ---------- Chapters & Stories ----------

export async function saveOfflineChapterRecord(input: {
  storyId: string;
  storyTitle: string;
  authorName: string;
  coverTone?: string;
  coverUrl?: string;
  chapterId: string;
  chapterTitle: string;
  chapterOrder: number;
  contentMarkdown: string;
  authorNote: string;
}): Promise<OfflineChapterRecord> {
  const key = `${input.storyId}::${input.chapterId}`;
  const now = Date.now();
  const sizeBytes = estimateUtf8Bytes(input.contentMarkdown + input.authorNote + input.chapterTitle);
  const record: OfflineChapterRecord = {
    key,
    storyId: input.storyId,
    storyTitle: input.storyTitle,
    authorName: input.authorName,
    chapterId: input.chapterId,
    chapterTitle: input.chapterTitle,
    chapterOrder: input.chapterOrder,
    contentMarkdown: input.contentMarkdown,
    authorNote: input.authorNote,
    sizeBytes,
    checksum: computeChecksum(input.contentMarkdown),
    savedAt: now,
    updatedAt: now,
  };
  await idbPut(STORE_CHAPTERS, key, record);
  await recomputeOfflineStoryMeta(input.storyId, input.storyTitle, input.authorName, input.coverTone ?? '#2F3E46', input.coverUrl);
  return record;
}

async function recomputeOfflineStoryMeta(
  storyId: string,
  title?: string,
  authorName?: string,
  coverTone?: string,
  coverUrl?: string
): Promise<void> {
  const all = (await idbGetAll<OfflineChapterRecord>(STORE_CHAPTERS)).filter((c) => c.storyId === storyId);
  if (all.length === 0) {
    await idbDelete(STORE_STORIES, storyId);
    return;
  }
  const existing = await idbGet<OfflineStoryMeta>(STORE_STORIES, storyId);
  const totalBytes = all.reduce((acc, c) => acc + c.sizeBytes, 0);
  const meta: OfflineStoryMeta = {
    storyId,
    title: title || existing?.title || all[0].storyTitle,
    authorName: authorName || existing?.authorName || all[0].authorName,
    coverTone: coverTone || existing?.coverTone || '#2F3E46',
    coverUrl: coverUrl ?? existing?.coverUrl,
    chapterCount: all.length,
    totalBytes,
    downloadedAt: existing?.downloadedAt ?? Date.now(),
  };
  await idbPut(STORE_STORIES, storyId, meta);
}

export async function listOfflineStories(): Promise<OfflineStoryMeta[]> {
  const list = await idbGetAll<OfflineStoryMeta>(STORE_STORIES);
  return list.sort((a, b) => b.downloadedAt - a.downloadedAt);
}

export async function listOfflineChapters(storyId?: string): Promise<OfflineChapterRecord[]> {
  const all = await idbGetAll<OfflineChapterRecord>(STORE_CHAPTERS);
  const filtered = storyId ? all.filter((c) => c.storyId === storyId) : all;
  return filtered.sort((a, b) =>
    a.storyId === b.storyId ? a.chapterOrder - b.chapterOrder : b.savedAt - a.savedAt
  );
}

export async function getOfflineChapterRecord(
  storyId: string,
  chapterId: string
): Promise<OfflineChapterRecord | null> {
  return idbGet<OfflineChapterRecord>(STORE_CHAPTERS, `${storyId}::${chapterId}`);
}

export async function removeOfflineStory(storyId: string): Promise<void> {
  const chapters = await listOfflineChapters(storyId);
  for (const ch of chapters) {
    await idbDelete(STORE_CHAPTERS, ch.key);
  }
  await idbDelete(STORE_STORIES, storyId);
}

export async function removeOfflineChapterRecord(storyId: string, chapterId: string): Promise<void> {
  await idbDelete(STORE_CHAPTERS, `${storyId}::${chapterId}`);
  await recomputeOfflineStoryMeta(storyId);
}

export async function clearAllOfflineReading(): Promise<void> {
  await idbClear(STORE_CHAPTERS);
  await idbClear(STORE_STORIES);
}

// ---------- Offline Writing Drafts ----------

export async function saveOfflineDraft(draft: OfflineDraftRecord): Promise<void> {
  await idbPut(STORE_DRAFTS, draft.key, draft);
}

export async function getOfflineDraft(storyId: string, chapterId: string): Promise<OfflineDraftRecord | null> {
  return idbGet<OfflineDraftRecord>(STORE_DRAFTS, `${storyId}::${chapterId}`);
}

export async function listOfflineDrafts(): Promise<OfflineDraftRecord[]> {
  const all = await idbGetAll<OfflineDraftRecord>(STORE_DRAFTS);
  return all.sort((a, b) => b.savedAt - a.savedAt);
}

export async function deleteOfflineDraft(storyId: string, chapterId: string): Promise<void> {
  await idbDelete(STORE_DRAFTS, `${storyId}::${chapterId}`);
}

// ---------- Pending Sync Queue ----------

export async function putSyncOp(op: PendingSyncOp): Promise<void> {
  await idbPut(STORE_QUEUE, op.id, op);
}

export async function listSyncOps(): Promise<PendingSyncOp[]> {
  const all = await idbGetAll<PendingSyncOp>(STORE_QUEUE);
  return all.sort((a, b) => a.createdAt - b.createdAt);
}

export async function deleteSyncOp(id: string): Promise<void> {
  await idbDelete(STORE_QUEUE, id);
}

export async function clearCompletedOrAllSyncOps(): Promise<void> {
  await idbClear(STORE_QUEUE);
}

// ---------- Storage Usage ----------

export interface StorageUsageSummary {
  chapterCount: number;
  storyCount: number;
  draftCount: number;
  queueCount: number;
  offlineBytes: number;
  quotaBytes: number | null;
  browserUsageBytes: number | null;
}

export async function getOfflineStorageSummary(): Promise<StorageUsageSummary> {
  const [stories, chapters, drafts, ops] = await Promise.all([
    listOfflineStories(),
    listOfflineChapters(),
    listOfflineDrafts(),
    listSyncOps(),
  ]);
  const offlineBytes = chapters.reduce((acc, c) => acc + c.sizeBytes, 0);
  let quotaBytes: number | null = null;
  let browserUsageBytes: number | null = null;
  try {
    if (typeof navigator !== 'undefined' && navigator.storage?.estimate) {
      const est = await navigator.storage.estimate();
      quotaBytes = typeof est.quota === 'number' ? est.quota : null;
      browserUsageBytes = typeof est.usage === 'number' ? est.usage : null;
    }
  } catch {
    // Ignore estimate failure
  }
  return {
    chapterCount: chapters.length,
    storyCount: stories.length,
    draftCount: drafts.length,
    queueCount: ops.length,
    offlineBytes,
    quotaBytes,
    browserUsageBytes,
  };
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function canDownloadStoryOffline(params: {
  storyId: string;
  downloadAllowed?: boolean;
  existingStoryIds: string[];
  storyLimit: number;
}): { allowed: boolean; reason?: 'disabled' | 'quota' } {
  if (params.downloadAllowed === false) {
    return { allowed: false, reason: 'disabled' };
  }
  const alreadySaved = params.existingStoryIds.includes(params.storyId);
  if (!alreadySaved && params.existingStoryIds.length >= params.storyLimit) {
    return { allowed: false, reason: 'quota' };
  }
  return { allowed: true };
}

