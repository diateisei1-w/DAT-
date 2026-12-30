import { LIMITS } from '../config/validationConstants';

export function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).filter(Boolean).length;
}

export function estimateReadMinutes(words: number): number {
  if (words <= 0) return 0;
  return Math.max(1, Math.ceil(words / 225));
}

export function parseTags(raw: string): string[] {
  const unique = new Set<string>();
  for (const part of raw.split(',')) {
    const clean = part
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9\- ]/g, '')
      .replace(/\s+/g, '-')
      .slice(0, 28);
    if (clean.length >= 2) {
      unique.add(clean);
    }
    if (unique.size >= LIMITS.STORY_TAGS_MAX) break;
  }
  return Array.from(unique);
}

export function buildSearchTokens(fields: {
  title: string;
  authorName: string;
  primaryGenre: string;
  fandom?: string;
  tags: string[];
}): string[] {
  const words = [
    fields.title,
    fields.authorName,
    fields.primaryGenre,
    fields.fandom ?? '',
    ...fields.tags,
  ]
    .join(' ')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 2);

  const tokens = new Set<string>();
  for (const word of words) {
    tokens.add(word.slice(0, 24));
    if (word.length >= 3) tokens.add(word.slice(0, 3));
    if (word.length >= 4) tokens.add(word.slice(0, 4));
    if (tokens.size >= LIMITS.STORY_SEARCH_TOKENS_MAX) break;
  }
  return Array.from(tokens).slice(0, LIMITS.STORY_SEARCH_TOKENS_MAX);
}

export function generateHandle(displayName: string, uid: string): string {
  const base = displayName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 20);
  const suffix = uid.replace(/[^a-zA-Z0-9]/g, '').toLowerCase().slice(0, 5) || '001';
  const candidate = `${base || 'reader'}_${suffix}`.slice(0, LIMITS.HANDLE_MAX);
  return candidate.length >= LIMITS.HANDLE_MIN ? candidate : `reader_${suffix}`;
}

export function splitParagraphs(markdown: string): string[] {
  return markdown
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);
}

export function formatCompactNumber(num: number): string {
  if (num >= 1_000_000) return `${(num / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  if (num >= 1_000) return `${(num / 1_000).toFixed(1).replace(/\.0$/, '')}k`;
  return String(num);
}

export function formatFormatLabel(format: string): string {
  switch (format) {
    case 'short_story':
      return 'Short Story';
    case 'fanfiction':
      return 'Fanfiction';
    case 'poetry':
      return 'Poetry';
    case 'anthology':
      return 'Anthology';
    default:
      return 'Novel';
  }
}

export function formatStatusLabel(status: string): string {
  switch (status) {
    case 'ongoing':
      return 'Ongoing';
    case 'completed':
      return 'Completed';
    case 'hiatus':
      return 'On Hiatus';
    case 'removed':
      return 'Removed';
    default:
      return 'Draft';
  }
}

export function formatRelativeDate(value: { toDate: () => Date } | Date | null | undefined): string {
  if (!value) return 'Just now';
  const date = value instanceof Date ? value : value.toDate();
  const diffMs = Date.now() - date.getTime();
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}d ago`;
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: date.getFullYear() !== new Date().getFullYear() ? 'numeric' : undefined });
}

export function makeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}

export function deterministicConversationId(uidA: string, uidB: string): string {
  return [uidA, uidB].sort().join('__').slice(0, LIMITS.ID_MAX);
}

export function detectDeviceLabel(): { label: string; platform: string } {
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : 'Unknown';
  const isMobile = /Mobi|Android|iPhone|iPad/i.test(ua);
  let browser = 'Browser';
  if (/Edg\//.test(ua)) browser = 'Edge';
  else if (/Chrome\//.test(ua)) browser = 'Chrome';
  else if (/Firefox\//.test(ua)) browser = 'Firefox';
  else if (/Safari\//.test(ua)) browser = 'Safari';

  let os = 'Web';
  if (/iPhone/i.test(ua)) os = 'iPhone';
  else if (/iPad/i.test(ua)) os = 'iPad';
  else if (/Android/i.test(ua)) os = 'Android';
  else if (/Mac OS X/i.test(ua)) os = 'macOS';
  else if (/Windows/i.test(ua)) os = 'Windows';
  else if (/Linux/i.test(ua)) os = 'Linux';

  return {
    label: `${browser} on ${os}${isMobile ? ' (Mobile)' : ''}`.slice(0, 80),
    platform: os.slice(0, 60),
  };
}
