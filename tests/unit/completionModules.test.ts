import { describe, expect, it } from 'vitest';
import {
  computeChecksum,
  deleteOfflineDraft,
  formatBytes,
  getOfflineDraft,
  saveOfflineDraft,
} from '../../src/services/offlineDb';
import {
  buildIdempotencyKey,
  calculateBackoffMs,
  detectDraftConflict,
} from '../../src/services/syncEngine';
import {
  calculateAnnualSavingsPct,
  canCheckoutExternally,
  getOfflineLimitForTier,
} from '../../src/services/subscriptionService';
import { calculateNetAuthorRevenue } from '../../src/services/monetizationService';
import {
  DEFAULT_PLATFORM_CONFIG,
  formatMoneyCents,
} from '../../src/services/platformConfigService';
import { validateCopyrightInput } from '../../src/services/copyrightService';
import {
  DEFAULT_SAFETY_PREFS,
  filterStoriesBySafety,
  isStoryAllowedBySafety,
} from '../../src/services/safetyService';
import { buildStoryMarkdownExport } from '../../src/services/exportService';
import type { Chapter, Story } from '../../src/types/domain';

describe('offline storage and sync engine utilities', () => {
  it('computes deterministic FNV-1a checksums', () => {
    expect(computeChecksum('chapter alpha')).toBe(computeChecksum('chapter alpha'));
    expect(computeChecksum('chapter alpha')).not.toBe(computeChecksum('chapter beta'));
  });

  it('formats byte counts cleanly', () => {
    expect(formatBytes(0)).toBe('0 KB');
    expect(formatBytes(1024)).toContain('1');
    expect(formatBytes(1024 * 1024)).toContain('MB');
  });

  it('calculates bounded exponential backoff', () => {
    expect(calculateBackoffMs(1)).toBe(2000);
    expect(calculateBackoffMs(2)).toBe(4000);
    expect(calculateBackoffMs(3)).toBe(8000);
    expect(calculateBackoffMs(20)).toBe(5 * 60 * 1000);
  });

  it('builds stable idempotency keys and detects draft conflicts', () => {
    expect(buildIdempotencyKey('draft_save', 's1::c1')).toBe('draft_save:s1::c1');
    expect(detectDraftConflict(1000, 1500)).toBe(false);
    expect(detectDraftConflict(1000, 5000)).toBe(true);
    expect(detectDraftConflict(0, 5000)).toBe(false);
  });

  it('saves, reads, and deletes offline drafts using fallback store in node', async () => {
    await saveOfflineDraft({
      key: 'st-test::ch-test',
      storyId: 'st-test',
      chapterId: 'ch-test',
      title: 'Draft One',
      contentMarkdown: 'Once upon a time offline.',
      authorNote: 'Keep safe',
      order: 1,
      status: 'draft',
      baseUpdatedAtMs: 12345,
      savedAt: Date.now(),
      dirty: true,
    });
    const loaded = await getOfflineDraft('st-test', 'ch-test');
    expect(loaded).not.toBeNull();
    expect(loaded?.title).toBe('Draft One');
    await deleteOfflineDraft('st-test', 'ch-test');
    const after = await getOfflineDraft('st-test', 'ch-test');
    expect(after).toBeNull();
  });
});

describe('freemium subscription and monetization logic', () => {
  it('computes offline story limits per tier', () => {
    expect(getOfflineLimitForTier('free')).toBe(10);
    expect(getOfflineLimitForTier('supporter')).toBe(50);
    expect(getOfflineLimitForTier('patron')).toBe(250);
  });

  it('calculates annual savings percentage safely', () => {
    expect(calculateAnnualSavingsPct(0, 0)).toBe(0);
    expect(calculateAnnualSavingsPct(499, 4900)).toBe(18);
    expect(calculateAnnualSavingsPct(500, 7000)).toBe(0);
  });

  it('gates external checkout when payments are disabled', () => {
    expect(canCheckoutExternally(DEFAULT_PLATFORM_CONFIG)).toBe(false);
    expect(
      canCheckoutExternally({
        ...DEFAULT_PLATFORM_CONFIG,
        paymentsEnabled: true,
        paymentProvider: 'stripe',
      })
    ).toBe(true);
  });

  it('calculates net author revenue after platform fee', () => {
    expect(calculateNetAuthorRevenue(1000, 15)).toEqual({
      grossCents: 1000,
      commissionCents: 150,
      netCents: 850,
    });
    expect(calculateNetAuthorRevenue(-500, 10)).toEqual({
      grossCents: 0,
      commissionCents: 0,
      netCents: 0,
    });
  });

  it('formats zero price as localized Free label', () => {
    expect(formatMoneyCents(0, 'EUR', 'en')).toBe('Free');
    expect(formatMoneyCents(0, 'EUR', 'fr')).toBe('Gratuit');
    expect(formatMoneyCents(0, 'EUR', 'es')).toBe('Gratis');
  });
});

describe('copyright, safety filtering, and markdown export', () => {
  it('validates copyright report input strictly', () => {
    expect(
      validateCopyrightInput({
        claimantId: 'u1',
        claimantName: '',
        claimantEmail: 'a@b.com',
        type: 'infringement',
        targetStoryId: 's1',
        targetStoryTitle: 'Book',
        originalWorkRef: 'https://example.org',
        statement: 'This is a detailed good faith statement exceeding twenty characters.',
        goodFaithConfirmed: true,
      })
    ).not.toBeNull();

    expect(
      validateCopyrightInput({
        claimantId: 'u1',
        claimantName: 'Elena Vance',
        claimantEmail: 'elena@example.org',
        type: 'infringement',
        targetStoryId: 's1',
        targetStoryTitle: 'Book',
        originalWorkRef: 'https://example.org',
        statement: 'This is a detailed good faith statement exceeding twenty characters.',
        goodFaithConfirmed: true,
      })
    ).toBeNull();
  });

  it('enforces age ratings, parental lock, and hidden warnings', () => {
    const sample = [
      { rating: 'everyone' as const, contentWarnings: [] },
      { rating: 'teen' as const, contentWarnings: ['mild_violence'] },
      { rating: 'mature' as const, contentWarnings: ['graphic_violence'] },
    ];
    expect(filterStoriesBySafety(sample, DEFAULT_SAFETY_PREFS)).toHaveLength(3);
    expect(
      filterStoriesBySafety(sample, { ...DEFAULT_SAFETY_PREFS, parentalLockEnabled: true })
    ).toHaveLength(2);
    expect(
      isStoryAllowedBySafety(sample[1], {
        ...DEFAULT_SAFETY_PREFS,
        hiddenWarnings: ['mild_violence'],
      })
    ).toBe(false);
  });

  it('exports story metadata, co-authors, and ordered chapters as Markdown', () => {
    const story = {
      id: 's1',
      authorId: 'a1',
      authorName: 'Camille Laurent',
      authorHandle: 'camille',
      coAuthors: ['Mateo Ruiz'],
      title: 'Glass Harbor',
      synopsis: 'A quiet harbor mystery.',
      format: 'novel',
      primaryGenre: 'mystery',
      subgenre: 'Noir',
      tags: ['harbor'],
      searchTokens: ['glass'],
      language: 'fr',
      rating: 'teen',
      status: 'ongoing',
      visibility: 'public',
      coverTone: 'slate',
      license: 'all_rights_reserved',
      dedication: 'For winter readers.',
      chapterCount: 2,
      wordCount: 10,
      readCount: 0,
      voteCount: 0,
      commentCount: 0,
      createdAt: null,
      updatedAt: null,
    } as Story;
    const chapters = [
      {
        id: 'c2',
        storyId: 's1',
        authorId: 'a1',
        order: 2,
        title: 'Low Tide',
        contentMarkdown: 'Water retreated.',
        authorNote: 'Thanks for reading.',
        wordCount: 2,
        readMinutes: 1,
        status: 'published',
        voteCount: 0,
        commentCount: 0,
        createdAt: null,
        updatedAt: null,
      },
      {
        id: 'c1',
        storyId: 's1',
        authorId: 'a1',
        order: 1,
        title: 'Lanterns',
        contentMarkdown: 'Fog rolled in.',
        authorNote: '',
        wordCount: 3,
        readMinutes: 1,
        status: 'published',
        voteCount: 0,
        commentCount: 0,
        createdAt: null,
        updatedAt: null,
      },
    ] as Chapter[];

    const md = buildStoryMarkdownExport(story, chapters);
    expect(md).toContain('# Glass Harbor');
    expect(md).toContain('with Mateo Ruiz');
    expect(md.indexOf('## Chapter 1: Lanterns')).toBeLessThan(md.indexOf('## Chapter 2: Low Tide'));
    expect(md).toContain('Thanks for reading.');
  });
});
