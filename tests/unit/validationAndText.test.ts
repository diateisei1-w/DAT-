import { describe, expect, it } from 'vitest';
import {
  buildSearchTokens,
  countWords,
  deterministicConversationId,
  estimateReadMinutes,
  generateHandle,
  parseTags,
  splitParagraphs,
} from '../../src/lib/textUtils';
import {
  chapterFormSchema,
  commentSchema,
  profileUpdateSchema,
  reportSchema,
  storyFormSchema,
} from '../../src/lib/validation';

describe('textUtils', () => {
  it('counts words and estimates read time accurately', () => {
    expect(countWords('')).toBe(0);
    expect(countWords('The quiet harbor held three lanterns.')).toBe(6);
    expect(estimateReadMinutes(0)).toBe(0);
    expect(estimateReadMinutes(450)).toBe(2);
  });

  it('deduplicates, normalizes, and caps tags at 10', () => {
    const raw = 'Mystery, mystery, Slow Burn, a, t1, t2, t3, t4, t5, t6, t7, t8, t9, t10';
    const tags = parseTags(raw);
    expect(tags.length).toBe(10);
    expect(tags[0]).toBe('mystery');
    expect(tags[1]).toBe('slow-burn');
  });

  it('builds bounded lowercase search tokens', () => {
    const tokens = buildSearchTokens({
      title: 'Winter Almanac',
      authorName: 'Clara Voss',
      primaryGenre: 'Literary Fiction',
      tags: ['winter', 'letters'],
    });
    expect(tokens.length).toBeLessThanOrEqual(20);
    expect(tokens).toContain('winter');
    expect(tokens).toContain('win');
  });

  it('splits paragraphs separated by blank lines', () => {
    expect(splitParagraphs('First line.\n\nSecond paragraph.\n\n\nThird.')).toEqual([
      'First line.',
      'Second paragraph.',
      'Third.',
    ]);
  });

  it('generates deterministic conversation IDs regardless of argument order', () => {
    expect(deterministicConversationId('userB', 'userA')).toBe(
      deterministicConversationId('userA', 'userB')
    );
  });

  it('generates handles conforming to blueprint pattern', () => {
    const handle = generateHandle('Clara & Friends!', 'abc123XYZ');
    expect(handle).toMatch(/^[a-z0-9_-]{3,32}$/);
  });
});

describe('Zod validation schemas', () => {
  it('accepts valid story metadata and rejects javascript: cover URLs', () => {
    const valid = storyFormSchema.safeParse({
      title: 'The Salt Archive',
      synopsis: 'An archival mystery.',
      format: 'novel',
      fandom: '',
      primaryGenre: 'Mystery',
      tagsInput: 'archive, sea',
      language: 'en',
      rating: 'teen',
      status: 'ongoing',
      visibility: 'public',
      coverUrl: 'https://example.com/cover.jpg',
      coverTone: '#1D3354',
    });
    expect(valid.success).toBe(true);

    const malicious = storyFormSchema.safeParse({
      title: 'Bad Cover',
      synopsis: '',
      format: 'novel',
      fandom: '',
      primaryGenre: 'Mystery',
      tagsInput: '',
      language: 'en',
      rating: 'everyone',
      status: 'ongoing',
      visibility: 'public',
      coverUrl: 'javascript:alert(1)',
      coverTone: '#1D3354',
    });
    expect(malicious.success).toBe(false);
  });

  it('rejects oversized comments and invalid target IDs', () => {
    expect(commentSchema.safeParse({ body: 'x'.repeat(1501), paragraphIndex: 0 }).success).toBe(false);
    expect(
      reportSchema.safeParse({
        targetType: 'story',
        targetId: '../bad/id',
        targetTitle: 'x',
        reason: 'spam',
        details: '',
      }).success
    ).toBe(false);
  });

  it('validates chapter bounds and profile handles', () => {
    expect(
      chapterFormSchema.safeParse({
        title: 'Chapter 1',
        contentMarkdown: 'Once upon a time.',
        authorNote: '',
        order: 1,
        status: 'draft',
      }).success
    ).toBe(true);
    expect(
      profileUpdateSchema.safeParse({
        displayName: 'Clara',
        handle: 'Bad Handle!',
        bio: '',
        location: '',
        websiteUrl: '',
        avatarUrl: '',
        bannerUrl: '',
        profileLayout: 'editorial',
        profileAccent: '',
        showStats: true,
        showReadingLists: true,
      }).success
    ).toBe(false);
  });
});
