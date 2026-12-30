import { describe, expect, it } from 'vitest';
import { canDownloadStoryOffline, type PendingSyncOp } from '../../src/services/offlineDb';
import { calculateBackoffMs, detectDraftConflict } from '../../src/services/syncEngine';
import { createVellumSyncExecutor } from '../../src/services/syncExecutor';
import { buildEntitlementUpdatePayload } from '../../functions/index';
import { FIRESTORE_COLLECTIONS } from '../../mobile/shared/apiContracts';

describe('Phase 1: Offline download rules & tier quota enforcement', () => {
  it('allows downloading when downloadAllowed is omitted/true and under quota', () => {
    expect(
      canDownloadStoryOffline({
        storyId: 's4',
        existingStoryIds: ['s1', 's2', 's3'],
        storyLimit: 5,
      })
    ).toEqual({ allowed: true });
  });

  it('blocks downloading when author disabled offline downloads', () => {
    expect(
      canDownloadStoryOffline({
        storyId: 's1',
        downloadAllowed: false,
        existingStoryIds: [],
        storyLimit: 10,
      })
    ).toEqual({ allowed: false, reason: 'disabled' });
  });

  it('blocks new stories when tier quota is reached', () => {
    expect(
      canDownloadStoryOffline({
        storyId: 's4',
        downloadAllowed: true,
        existingStoryIds: ['s1', 's2', 's3'],
        storyLimit: 3,
      })
    ).toEqual({ allowed: false, reason: 'quota' });
  });

  it('permits updating an already-saved story even when at tier quota', () => {
    expect(
      canDownloadStoryOffline({
        storyId: 's2',
        downloadAllowed: true,
        existingStoryIds: ['s1', 's2', 's3'],
        storyLimit: 3,
      })
    ).toEqual({ allowed: true });
  });
});

describe('Phase 1: Sync conflict detection, backoff, and executor safety', () => {
  it('detects draft conflicts only when server copy is strictly newer by > 1s', () => {
    expect(detectDraftConflict(100_000, 100_500)).toBe(false);
    expect(detectDraftConflict(100_000, 99_000)).toBe(false);
    expect(detectDraftConflict(100_000, 101_000)).toBe(false);
    expect(detectDraftConflict(100_000, 101_001)).toBe(true);
    expect(detectDraftConflict(0, 150_000)).toBe(false);
    expect(detectDraftConflict(150_000, 0)).toBe(false);
  });

  it('computes monotonically increasing retry backoff capped at 5 minutes', () => {
    const b1 = calculateBackoffMs(1);
    const b2 = calculateBackoffMs(2);
    const b3 = calculateBackoffMs(3);
    const b20 = calculateBackoffMs(20);
    expect(b1).toBe(2000);
    expect(b2).toBeGreaterThan(b1);
    expect(b3).toBeGreaterThan(b2);
    expect(b20).toBe(5 * 60 * 1000);
  });

  it('rejects unauthenticated sync execution instead of silently succeeding', async () => {
    const executor = createVellumSyncExecutor({ uid: null });
    const fakeOp: PendingSyncOp = {
      id: 'sync_1',
      idempotencyKey: 'draft_save:s1_c1',
      type: 'draft_save',
      label: 'Draft: Test',
      payload: { storyId: 's1', chapterId: 'c1' },
      createdAt: Date.now(),
      attempts: 0,
      nextRetryAt: Date.now(),
      status: 'pending',
    };
    await expect(executor(fakeOp)).rejects.toThrow(/Sign in required/i);
  });

  it('rejects unsupported queued operation types loudly', async () => {
    const executor = createVellumSyncExecutor({ uid: 'u1' });
    const unknownOp = {
      id: 'sync_2',
      idempotencyKey: 'unknown:1',
      type: 'unsupported_op' as PendingSyncOp['type'],
      label: 'Unknown',
      payload: {},
      createdAt: Date.now(),
      attempts: 0,
      nextRetryAt: Date.now(),
      status: 'pending' as const,
    };
    await expect(executor(unknownOp)).rejects.toThrow(/Unsupported queued operation/i);
  });
});

describe('Phase 1: Cross-platform contract alignment', () => {
  it('uses app_store provider enum consistently in Cloud Functions blueprint', () => {
    const payload = buildEntitlementUpdatePayload({
      provider: 'app_store',
      externalEventId: 'evt_1',
      uid: 'u1',
      tier: 'supporter',
      status: 'active',
      interval: 'monthly',
      currentPeriodEndIso: null,
      cancelAtPeriodEnd: false,
    });
    expect(payload.provider).toBe('app_store');
  });

  it('exposes moderationActions and moderationAppeals collections in mobile contracts', () => {
    expect(FIRESTORE_COLLECTIONS.moderationActions).toBe('moderationActions');
    expect(FIRESTORE_COLLECTIONS.moderationAppeals).toBe('moderationAppeals');
  });
});
