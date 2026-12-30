import type { SafetyPreferences, Story, StoryRating } from '../types/domain';

const SAFETY_STORAGE_KEY = 'vellum_safety_prefs_v1';

export const DEFAULT_SAFETY_PREFS: SafetyPreferences = {
  maxRating: 'mature',
  parentalLockEnabled: false,
  hiddenWarnings: [],
  hideMatureCovers: false,
};

const RATING_ORDER: Record<StoryRating, number> = {
  everyone: 0,
  teen: 1,
  mature: 2,
};

export function loadSafetyPrefs(): SafetyPreferences {
  try {
    if (typeof localStorage === 'undefined') return DEFAULT_SAFETY_PREFS;
    const raw = localStorage.getItem(SAFETY_STORAGE_KEY);
    if (!raw) return DEFAULT_SAFETY_PREFS;
    const parsed = JSON.parse(raw) as Partial<SafetyPreferences>;
    return {
      maxRating:
        parsed.maxRating === 'everyone' || parsed.maxRating === 'teen' || parsed.maxRating === 'mature'
          ? parsed.maxRating
          : 'mature',
      parentalLockEnabled: Boolean(parsed.parentalLockEnabled),
      isMinorAccount: Boolean(parsed.isMinorAccount),
      hiddenWarnings: Array.isArray(parsed.hiddenWarnings) ? parsed.hiddenWarnings : [],
      hideMatureCovers: Boolean(parsed.hideMatureCovers),
    };
  } catch {
    return DEFAULT_SAFETY_PREFS;
  }
}

export function saveSafetyPrefs(prefs: SafetyPreferences): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(SAFETY_STORAGE_KEY, JSON.stringify(prefs));
    }
  } catch {
    // Ignore storage quota errors
  }
}

export function isStoryAllowedBySafety(
  story: Pick<Story, 'rating' | 'contentWarnings'>,
  prefs: SafetyPreferences
): boolean {
  const effectiveMax: StoryRating =
    prefs.parentalLockEnabled || prefs.isMinorAccount ? 'teen' : prefs.maxRating;
  const maxRank = RATING_ORDER[effectiveMax] ?? 2;
  const storyRank = RATING_ORDER[story.rating] ?? 0;
  if (storyRank > maxRank) return false;
  if (prefs.hiddenWarnings.length > 0 && Array.isArray(story.contentWarnings)) {
    const blocked = story.contentWarnings.some((w) => prefs.hiddenWarnings.includes(w));
    if (blocked) return false;
  }
  return true;
}

export function filterStoriesBySafety<T extends Pick<Story, 'rating' | 'contentWarnings'>>(
  stories: T[],
  prefs: SafetyPreferences
): T[] {
  return stories.filter((s) => isStoryAllowedBySafety(s, prefs));
}
