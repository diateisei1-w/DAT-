import { z } from 'zod';
import {
  CHAPTER_STATUSES,
  HANDLE_PATTERN,
  ID_PATTERN,
  LIBRARY_SHELVES,
  LIMITS,
  PROFILE_LAYOUTS,
  REPORT_REASONS,
  REPORT_TARGETS,
  STORY_FORMATS,
  STORY_RATINGS,
  STORY_STATUSES,
  STORY_VISIBILITIES,
} from '../config/validationConstants';

export const safeUrlSchema = z
  .string()
  .trim()
  .refine(
    (val) => {
      if (!val) return true;
      if (val.startsWith('/src/assets/')) return true;
      try {
        const parsed = new URL(val);
        return parsed.protocol === 'https:' || parsed.protocol === 'http:';
      } catch {
        return false;
      }
    },
    { message: 'Enter a valid http(s) URL.' }
  );

export const profileUpdateSchema = z.object({
  displayName: z.string().trim().min(LIMITS.DISPLAY_NAME_MIN, 'Display name is required.').max(LIMITS.DISPLAY_NAME_MAX),
  handle: z
    .string()
    .trim()
    .toLowerCase()
    .min(LIMITS.HANDLE_MIN, 'Handle must be at least 3 characters.')
    .max(LIMITS.HANDLE_MAX)
    .regex(HANDLE_PATTERN, 'Handle may only contain lowercase letters, numbers, hyphens, and underscores.'),
  bio: z.string().trim().max(LIMITS.BIO_MAX),
  location: z.string().trim().max(LIMITS.LOCATION_MAX),
  websiteUrl: safeUrlSchema.pipe(z.string().max(LIMITS.WEBSITE_URL_MAX)),
  avatarUrl: safeUrlSchema.pipe(z.string().max(LIMITS.URL_MAX)),
  bannerUrl: safeUrlSchema.pipe(z.string().max(LIMITS.URL_MAX)),
  profileLayout: z.enum(PROFILE_LAYOUTS),
  profileAccent: z.string().trim().max(24),
  showStats: z.boolean(),
  showReadingLists: z.boolean(),
});

export const storyFormSchema = z.object({
  title: z.string().trim().min(1, 'Title is required.').max(LIMITS.STORY_TITLE_MAX),
  synopsis: z.string().trim().max(LIMITS.STORY_SYNOPSIS_MAX),
  format: z.enum(STORY_FORMATS),
  fandom: z.string().trim().max(LIMITS.STORY_FANDOM_MAX),
  primaryGenre: z.string().trim().min(1, 'Choose a genre.').max(LIMITS.STORY_GENRE_MAX),
  tagsInput: z.string().trim().max(300),
  language: z.string().trim().min(2).max(LIMITS.STORY_LANG_MAX),
  rating: z.enum(STORY_RATINGS),
  status: z.enum(STORY_STATUSES).refine((s) => s !== 'removed', 'Status cannot be removed.'),
  visibility: z.enum(STORY_VISIBILITIES),
  coverUrl: safeUrlSchema.pipe(z.string().max(LIMITS.URL_MAX)),
  coverTone: z.string().trim().min(1).max(32),
});

export const chapterFormSchema = z.object({
  title: z.string().trim().min(1, 'Chapter title is required.').max(LIMITS.CHAPTER_TITLE_MAX),
  contentMarkdown: z.string().max(LIMITS.CHAPTER_CONTENT_MAX),
  authorNote: z.string().trim().max(LIMITS.CHAPTER_NOTE_MAX),
  order: z.number().int().min(1).max(5000),
  status: z.enum(CHAPTER_STATUSES),
});

export const commentSchema = z.object({
  body: z.string().trim().min(1, 'Comment cannot be empty.').max(LIMITS.COMMENT_BODY_MAX),
  paragraphIndex: z.number().int().min(-1).max(2000),
});

export const readingListSchema = z.object({
  title: z.string().trim().min(1, 'List title is required.').max(LIMITS.LIST_TITLE_MAX),
  description: z.string().trim().max(LIMITS.LIST_DESC_MAX),
  visibility: z.enum(['public', 'private']),
});

export const messageSchema = z.object({
  body: z.string().trim().min(1, 'Message cannot be empty.').max(LIMITS.MESSAGE_BODY_MAX),
});

export const reportSchema = z.object({
  targetType: z.enum(REPORT_TARGETS),
  targetId: z.string().regex(ID_PATTERN, 'Invalid target identifier.').max(LIMITS.ID_MAX),
  targetTitle: z.string().trim().max(120),
  reason: z.enum(REPORT_REASONS),
  details: z.string().trim().max(LIMITS.REPORT_DETAILS_MAX),
});

export const libraryShelfSchema = z.enum(LIBRARY_SHELVES);

export function sanitizeId(input: string): string {
  const cleaned = input.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, LIMITS.ID_MAX);
  return cleaned || `id_${Date.now()}`;
}
