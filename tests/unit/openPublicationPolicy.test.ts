import { describe, expect, it } from 'vitest';
import {
  PUBLISHING_POLICY_SECTIONS,
  checkOpenPublishReadiness,
  getReportPriorityForReason,
  sortReportsByPriority,
  validateAppealStatement,
} from '../../src/services/publishingPolicyService';
import { isStoryAllowedBySafety } from '../../src/services/safetyService';

describe('Open literary publication policy', () => {
  it('defines all 8 required publishing policy rule sections', () => {
    expect(PUBLISHING_POLICY_SECTIONS).toHaveLength(8);
    expect(PUBLISHING_POLICY_SECTIONS).toEqual([
      'copyright_ip',
      'plagiarism',
      'illegal_content',
      'harassment_abuse',
      'minor_safety',
      'age_restricted',
      'fraud_impersonation',
      'applicable_laws',
    ]);
  });

  it('deterministically assigns report priorities without AI', () => {
    expect(getReportPriorityForReason('minor_safety')).toBe('urgent');
    expect(getReportPriorityForReason('illegal_content')).toBe('urgent');
    expect(getReportPriorityForReason('copyright')).toBe('high');
    expect(getReportPriorityForReason('plagiarism')).toBe('high');
    expect(getReportPriorityForReason('harassment')).toBe('high');
    expect(getReportPriorityForReason('impersonation')).toBe('high');
    expect(getReportPriorityForReason('spam')).toBe('normal');
    expect(getReportPriorityForReason('age_rating')).toBe('normal');
    expect(getReportPriorityForReason('inappropriate')).toBe('normal');
    expect(getReportPriorityForReason('other')).toBe('normal');
  });

  it('sorts moderation reports by priority then newest timestamp', () => {
    const sorted = sortReportsByPriority([
      { id: 'r1', priority: 'normal', createdAt: { seconds: 500 } },
      { id: 'r2', priority: 'high', createdAt: { seconds: 100 } },
      { id: 'r3', priority: 'urgent', createdAt: { seconds: 200 } },
      { id: 'r4', priority: 'urgent', createdAt: { seconds: 400 } },
      { id: 'r5', priority: 'high', createdAt: { seconds: 300 } },
    ]);
    expect(sorted.map((r) => r.id)).toEqual(['r4', 'r3', 'r5', 'r2', 'r1']);
  });

  it('allows direct open publication with no editorial approval queue when requirements are met', () => {
    const result = checkOpenPublishReadiness({
      emailVerified: true,
      termsAccepted: true,
      title: 'The Quiet Harbour',
      primaryGenre: 'Literary Fiction',
      rating: 'everyone',
    });
    expect(result.ready).toBe(true);
    expect(result.missing).toEqual([]);
  });

  it('flags missing verification, terms acceptance, or mandatory metadata', () => {
    const result = checkOpenPublishReadiness({
      emailVerified: false,
      termsAccepted: false,
      title: '   ',
      primaryGenre: '',
      rating: 'teen',
    });
    expect(result.ready).toBe(false);
    expect(result.missing).toEqual([
      'email_verification',
      'publishing_terms',
      'title',
      'primary_genre',
    ]);
  });

  it('validates appeal statement length bounds', () => {
    expect(validateAppealStatement('Too short')).not.toBeNull();
    expect(
      validateAppealStatement('I own the full manuscript rights and can provide my dated drafts.')
    ).toBeNull();
    expect(validateAppealStatement('a'.repeat(2001))).not.toBeNull();
  });

  it('blocks mature stories for minor accounts even if maxRating is set to mature', () => {
    const matureStory = { rating: 'mature' as const, contentWarnings: [] };
    const teenStory = { rating: 'teen' as const, contentWarnings: [] };
    const minorPrefs = {
      maxRating: 'mature' as const,
      parentalLockEnabled: false,
      isMinorAccount: true,
      hiddenWarnings: [],
      hideMatureCovers: false,
    };
    expect(isStoryAllowedBySafety(matureStory, minorPrefs)).toBe(false);
    expect(isStoryAllowedBySafety(teenStory, minorPrefs)).toBe(true);
  });
});
