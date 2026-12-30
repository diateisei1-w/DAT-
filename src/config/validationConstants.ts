/**
 * Validation constants synced verbatim with firebase-blueprint.json and firestore.rules.
 */

export const ID_PATTERN = /^[a-zA-Z0-9_-]+$/;
export const HANDLE_PATTERN = /^[a-z0-9_-]+$/;

export const LIMITS = {
  ID_MAX: 128,
  DISPLAY_NAME_MIN: 1,
  DISPLAY_NAME_MAX: 60,
  HANDLE_MIN: 3,
  HANDLE_MAX: 32,
  BIO_MAX: 500,
  URL_MAX: 500,
  WEBSITE_URL_MAX: 200,
  LOCATION_MAX: 80,
  EMAIL_MAX: 254,
  DEVICE_LABEL_MAX: 80,
  DEVICE_PLATFORM_MAX: 60,
  STORY_TITLE_MAX: 120,
  STORY_SYNOPSIS_MAX: 2000,
  STORY_FANDOM_MAX: 80,
  STORY_GENRE_MAX: 40,
  STORY_TAGS_MAX: 10,
  STORY_SEARCH_TOKENS_MAX: 20,
  STORY_LANG_MAX: 12,
  CHAPTER_TITLE_MAX: 120,
  CHAPTER_CONTENT_MAX: 120000,
  CHAPTER_NOTE_MAX: 1000,
  COMMENT_BODY_MAX: 1500,
  LIST_TITLE_MAX: 80,
  LIST_DESC_MAX: 300,
  NOTIF_SUMMARY_MAX: 180,
  MESSAGE_PREVIEW_MAX: 140,
  MESSAGE_BODY_MAX: 2000,
  REPORT_DETAILS_MAX: 1000,
  REPORT_NOTE_MAX: 500,
  AUDIT_ACTION_MAX: 80,
  AUDIT_SUMMARY_MAX: 240,
} as const;

export const STORY_FORMATS = ['novel', 'short_story', 'fanfiction', 'poetry', 'anthology'] as const;
export const STORY_RATINGS = ['everyone', 'teen', 'mature'] as const;
export const STORY_STATUSES = ['draft', 'ongoing', 'completed', 'hiatus', 'removed'] as const;
export const STORY_VISIBILITIES = ['public', 'unlisted', 'private'] as const;
export const CHAPTER_STATUSES = ['draft', 'published'] as const;
export const LIBRARY_SHELVES = ['reading', 'saved', 'completed', 'archived'] as const;
export const REPORT_REASONS = [
  'spam',
  'harassment',
  'plagiarism',
  'copyright',
  'illegal_content',
  'minor_safety',
  'age_rating',
  'impersonation',
  'inappropriate',
  'other',
] as const;
export const REPORT_STATUSES = ['open', 'reviewing', 'resolved', 'dismissed'] as const;
export const REPORT_TARGETS = ['story', 'chapter', 'comment', 'user', 'message', 'club_post'] as const;
export const REPORT_PRIORITIES = ['normal', 'high', 'urgent'] as const;
export const MODERATION_ACTIONS = [
  'none',
  'request_correction',
  'add_warning',
  'restrict_age',
  'temp_hide',
  'remove',
  'restore',
  'suspend_account',
] as const;
export const NOTIFICATION_TYPES = ['comment', 'vote', 'follow', 'chapter', 'message', 'system'] as const;
export const PROFILE_LAYOUTS = ['editorial', 'gallery', 'compact'] as const;
export const LICENSE_OPTIONS = [
  { id: 'all_rights_reserved', label: 'All Rights Reserved' },
  { id: 'cc_by', label: 'Creative Commons BY' },
  { id: 'cc_by_nc', label: 'Creative Commons BY-NC' },
  { id: 'cc_by_sa', label: 'Creative Commons BY-SA' },
  { id: 'public_domain', label: 'Public Domain (CC0)' },
] as const;
export const CONTENT_WARNINGS = [
  'Violence',
  'Strong Language',
  'Sensitive Themes',
  'Grief & Loss',
  'Horror Elements',
  'Graphic Scenes',
] as const;
export const DM_POLICIES = ['everyone', 'following', 'none'] as const;
export const STORY_SORT_MODES = ['recent', 'popular', 'most_loved', 'completed', 'hidden_gems'] as const;

export const GENRE_CATEGORIES = [
  { id: 'romance', en: 'Romance', fr: 'Romance', es: 'Romance' },
  { id: 'fantasy', en: 'Fantasy', fr: 'Fantastique & Fantasy', es: 'Fantasía' },
  { id: 'scifi', en: 'Science Fiction', fr: 'Science-Fiction', es: 'Ciencia Ficción' },
  { id: 'mystery', en: 'Mystery & Suspense', fr: 'Mystère & Suspense', es: 'Misterio y Suspense' },
  { id: 'drama', en: 'Drama', fr: 'Drame', es: 'Drama' },
  { id: 'other', en: 'More Literary Forms', fr: 'Autres formes littéraires', es: 'Otras categorías' },
] as const;

export type GenreCategoryId = (typeof GENRE_CATEGORIES)[number]['id'];

export interface BuiltInGenreDef {
  id: string;
  category: GenreCategoryId;
  nameEn: string;
  nameFr: string;
  nameEs: string;
  subgenres: string[];
  active: boolean;
}

export const DETAILED_GENRE_TAXONOMY: BuiltInGenreDef[] = [
  {
    id: 'romance',
    category: 'romance',
    nameEn: 'Romance',
    nameFr: 'Romance',
    nameEs: 'Romance',
    subgenres: [
      'Contemporary Romance',
      'Historical Romance',
      'Dark Romance',
      'Romantic Comedy',
      'Slow Burn',
      'Forbidden Love',
      'Second Chance',
      'Billionaire Romance',
      'Royal Romance',
      'Enemies to Lovers',
      'Friends to Lovers',
      'Romantic Drama',
    ],
    active: true,
  },
  {
    id: 'fantasy',
    category: 'fantasy',
    nameEn: 'Fantasy',
    nameFr: 'Fantasy',
    nameEs: 'Fantasía',
    subgenres: [
      'High Fantasy',
      'Epic Fantasy',
      'Urban Fantasy',
      'Dark Fantasy',
      'Romantasy',
      'Magical Realism',
      'Mythological Fantasy',
      'Portal Fantasy',
    ],
    active: true,
  },
  {
    id: 'science-fiction',
    category: 'scifi',
    nameEn: 'Science Fiction',
    nameFr: 'Science-Fiction',
    nameEs: 'Ciencia Ficción',
    subgenres: [
      'Space Opera',
      'Cyberpunk',
      'Dystopian',
      'Post-apocalyptic',
      'Time Travel',
      'AI Fiction',
      'Hard Sci-Fi',
    ],
    active: true,
  },
  {
    id: 'mystery-suspense',
    category: 'mystery',
    nameEn: 'Mystery & Suspense',
    nameFr: 'Mystère & Suspense',
    nameEs: 'Misterio y Suspense',
    subgenres: [
      'Detective Fiction',
      'Psychological Thriller',
      'Crime Fiction',
      'Legal Thriller',
      'Political Thriller',
      'Suspense',
      'Murder Mystery',
    ],
    active: true,
  },
  {
    id: 'drama',
    category: 'drama',
    nameEn: 'Drama',
    nameFr: 'Drame',
    nameEs: 'Drama',
    subgenres: [
      'Family Drama',
      'Social Drama',
      'Psychological Drama',
      'Coming-of-age',
      'Tragedy',
      'Historical Drama',
    ],
    active: true,
  },
  { id: 'horror', category: 'other', nameEn: 'Horror', nameFr: 'Horreur', nameEs: 'Terror', subgenres: ['Gothic', 'Supernatural', 'Folk Horror', 'Psychological Horror'], active: true },
  { id: 'adventure', category: 'other', nameEn: 'Adventure', nameFr: 'Aventure', nameEs: 'Aventura', subgenres: ['Quest', 'Maritime', 'Expedition'], active: true },
  { id: 'action', category: 'other', nameEn: 'Action', nameFr: 'Action', nameEs: 'Acción', subgenres: ['Espionage', 'Survival', 'Heist'], active: true },
  { id: 'historical-fiction', category: 'other', nameEn: 'Historical Fiction', nameFr: 'Fiction historique', nameEs: 'Ficción histórica', subgenres: ['Ancient', 'Victorian', 'Mid-Century', 'Alternate History'], active: true },
  { id: 'contemporary-fiction', category: 'other', nameEn: 'Contemporary Fiction', nameFr: 'Fiction contemporaine', nameEs: 'Ficción contemporánea', subgenres: ['Slice of Life', 'Campus', 'Workplace', 'Humor'], active: true },
  { id: 'young-adult', category: 'other', nameEn: 'Young Adult', nameFr: 'Jeune adulte', nameEs: 'Juvenil', subgenres: ['Coming-of-age', 'Academy', 'First Love'], active: true },
  { id: 'new-adult', category: 'other', nameEn: 'New Adult', nameFr: 'New Adult', nameEs: 'New Adult', subgenres: ['University', 'Career', 'Found Family'], active: true },
  { id: 'childrens-literature', category: 'other', nameEn: "Children's Literature", nameFr: 'Littérature jeunesse', nameEs: 'Literatura infantil', subgenres: ['Fable', 'Middle Grade', 'Bedtime'], active: true },
  { id: 'lgbtq-fiction', category: 'other', nameEn: 'LGBTQ+ Fiction', nameFr: 'Fiction LGBTQ+', nameEs: 'Ficción LGBTQ+', subgenres: ['Queer Romance', 'Coming-of-age', 'Speculative'], active: true },
  { id: 'fanfiction', category: 'other', nameEn: 'Fanfiction', nameFr: 'Fanfiction', nameEs: 'Fanfiction', subgenres: ['Canon Divergence', 'Alternate Universe', 'Fix-It', 'Missing Scene'], active: true },
  { id: 'poetry', category: 'other', nameEn: 'Poetry', nameFr: 'Poésie', nameEs: 'Poesía', subgenres: ['Lyric', 'Free Verse', 'Sonnets', 'Haiku'], active: true },
  { id: 'short-stories', category: 'other', nameEn: 'Short Stories', nameFr: 'Nouvelles', nameEs: 'Relatos breves', subgenres: ['Flash Fiction', 'Anthology', 'Vignette'], active: true },
  { id: 'literary-fiction', category: 'other', nameEn: 'Literary Fiction', nameFr: 'Littérature générale', nameEs: 'Ficción literaria', subgenres: ['Family Saga', 'Speculative', 'Minimalist', 'Character Study'], active: true },
  { id: 'non-fiction', category: 'other', nameEn: 'Non-fiction', nameFr: 'Non-fiction', nameEs: 'No ficción', subgenres: ['Essay', 'Memoir', 'Craft & Process', 'Journal'], active: true },
];

export const GENRE_OPTIONS = DETAILED_GENRE_TAXONOMY.map((g) => g.nameEn);

export const SUBGENRE_MAP: Record<string, string[]> = Object.fromEntries(
  DETAILED_GENRE_TAXONOMY.map((g) => [g.nameEn, g.subgenres])
);

export const THEME_OPTIONS = [
  'Found Family',
  'Redemption',
  'Identity',
  'Memory & Time',
  'Ambition',
  'Power & Politics',
  'Grief & Healing',
  'Second Chances',
  'Class & Society',
  'Nature & Wilderness',
  'Secrets & Betrayal',
  'Art & Obsession',
] as const;

export const MOOD_OPTIONS = [
  'Reflective',
  'Atmospheric',
  'Hopeful',
  'Suspenseful',
  'Tender',
  'Witty',
  'Dark & Brooding',
  'Cozy',
  'Lyrical',
  'Fast-paced',
  'Melancholic',
  'Epic',
] as const;

export const STORY_LANGUAGE_OPTIONS = [
  { code: 'en', label: 'English' },
  { code: 'fr', label: 'Français' },
  { code: 'es', label: 'Español' },
  { code: 'de', label: 'Deutsch' },
  { code: 'it', label: 'Italiano' },
  { code: 'pt', label: 'Português' },
  { code: 'ja', label: '日本語' },
  { code: 'ar', label: 'العربية' },
] as const;

export const COVER_TEMPLATES = [
  {
    id: 'coastal',
    label: 'Coastal Mist',
    url: '/src/assets/images/cover_template_coastal_1798622625844.jpg',
    tone: '#465460',
    cropScale: 1,
  },
  {
    id: 'botanical',
    label: 'Pressed Olive',
    url: '/src/assets/images/cover_template_botanical_1798622625509.jpg',
    tone: '#6E7668',
    cropScale: 1,
  },
  {
    id: 'nocturne',
    label: 'Courtyard Lantern',
    url: '/src/assets/images/cover_template_nocturne_1798622625365.jpg',
    tone: '#2A3649',
    cropScale: 1.32,
  },
  {
    id: 'celestial',
    label: 'Orbital Slate',
    url: '/src/assets/images/cover_template_celestial_1798622625874.jpg',
    tone: '#1D3354',
    cropScale: 1.48,
  },
] as const;

export const COVER_TONES = [
  { id: '#1D3354', label: 'Lapis' },
  { id: '#2F3E46', label: 'Slate' },
  { id: '#4A5759', label: 'Sage' },
  { id: '#5C4033', label: 'Umber' },
  { id: '#3B2F4A', label: 'Plum' },
  { id: '#6B2D3C', label: 'Burgundy' },
  { id: '#2D3A3A', label: 'Pine' },
  { id: '#262523', label: 'Charcoal' },
] as const;

export const HERO_BANNER_IMAGE = '/src/assets/images/hero_editorial_desk_1798622625003.jpg';
