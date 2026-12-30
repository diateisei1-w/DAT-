import type { Timestamp } from 'firebase/firestore';
import type {
  CHAPTER_STATUSES,
  DM_POLICIES,
  LIBRARY_SHELVES,
  LICENSE_OPTIONS,
  MODERATION_ACTIONS,
  NOTIFICATION_TYPES,
  PROFILE_LAYOUTS,
  REPORT_PRIORITIES,
  REPORT_REASONS,
  REPORT_STATUSES,
  REPORT_TARGETS,
  STORY_FORMATS,
  STORY_RATINGS,
  STORY_SORT_MODES,
  STORY_STATUSES,
  STORY_VISIBILITIES,
} from '../config/validationConstants';

export type StoryFormat = (typeof STORY_FORMATS)[number];
export type StoryRating = (typeof STORY_RATINGS)[number];
export type StoryStatus = (typeof STORY_STATUSES)[number];
export type StoryVisibility = (typeof STORY_VISIBILITIES)[number];
export type StorySortMode = (typeof STORY_SORT_MODES)[number];
export type LicenseId = (typeof LICENSE_OPTIONS)[number]['id'];
export type ChapterStatus = (typeof CHAPTER_STATUSES)[number];
export type LibraryShelf = (typeof LIBRARY_SHELVES)[number];
export type ReportReason = (typeof REPORT_REASONS)[number];
export type ReportStatus = (typeof REPORT_STATUSES)[number];
export type ReportTarget = (typeof REPORT_TARGETS)[number];
export type ReportPriority = (typeof REPORT_PRIORITIES)[number];
export type ModerationActionType = (typeof MODERATION_ACTIONS)[number];
export type StoryModerationState = 'active' | 'correction_requested' | 'temporarily_hidden' | 'removed';
export type AccountStanding = 'good' | 'warned' | 'suspended' | 'terminated';
export type NotificationType = (typeof NOTIFICATION_TYPES)[number];
export type ProfileLayout = (typeof PROFILE_LAYOUTS)[number];
export type DmPolicy = (typeof DM_POLICIES)[number];
export type UserRole = 'user' | 'moderator' | 'admin';
export type SubscriptionTier = 'free' | 'supporter' | 'patron';

export interface PublicProfile {
  uid: string;
  displayName: string;
  handle: string;
  bio: string;
  avatarUrl?: string;
  bannerUrl?: string;
  location?: string;
  websiteUrl?: string;
  isVerifiedAuthor: boolean;
  isWriter?: boolean;
  penName?: string;
  favoriteGenres?: string[];
  writingInterests?: string;
  followerCount: number;
  followingCount: number;
  publishedCount: number;
  profileAccent?: string;
  profileLayout?: ProfileLayout;
  showStats?: boolean;
  showReadingLists?: boolean;
  showActivity?: boolean;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface PrivateAccount {
  uid: string;
  email: string;
  role: UserRole;
  subscriptionTier: SubscriptionTier;
  allowDirectMessages: boolean;
  dmPolicy?: DmPolicy;
  showOnlineStatus?: boolean;
  emailDigest?: boolean;
  readingMinutesTotal?: number;
  chaptersReadTotal?: number;
  publishingTermsVersion?: string;
  publishingTermsAcceptedAt?: string;
  accountStanding?: AccountStanding;
  isMinorAccount?: boolean;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface NotificationPrefs {
  uid: string;
  inApp: {
    followers: boolean;
    comments: boolean;
    replies: boolean;
    reactions: boolean;
    messages: boolean;
    chapters: boolean;
    clubs: boolean;
    mentions: boolean;
  };
  email: {
    followers: boolean;
    comments: boolean;
    messages: boolean;
    chapters: boolean;
    digest: boolean;
  };
  push: {
    chapters: boolean;
    messages: boolean;
    replies: boolean;
  };
  updatedAt?: Timestamp | null;
}

export interface DeviceSession {
  id: string;
  uid: string;
  label: string;
  platform: string;
  revoked: boolean;
  createdAt: Timestamp | null;
  lastActiveAt: Timestamp | null;
}

export interface Story {
  id: string;
  authorId: string;
  authorName: string;
  authorHandle: string;
  coAuthors?: string[];
  title: string;
  synopsis: string;
  format: StoryFormat;
  fandom?: string;
  primaryGenre: string;
  subgenre?: string;
  genres?: string[];
  subgenres?: string[];
  themes?: string[];
  moods?: string[];
  tags: string[];
  searchTokens: string[];
  language: string;
  rating: StoryRating;
  intendedAudience?: 'children' | 'young_adult' | 'new_adult' | 'adult' | 'general';
  downloadAllowed?: boolean;
  contentWarnings?: string[];
  license?: LicenseId;
  rightsDeclaration?: string;
  firstPublishedAt?: string;
  publishingTermsAcceptedAt?: string;
  moderationState?: StoryModerationState;
  moderationNote?: string;
  dedication?: string;
  acknowledgments?: string;
  seriesId?: string;
  seriesOrder?: number;
  scheduledFor?: string;
  editorsPick?: boolean;
  featured?: boolean;
  status: StoryStatus;
  visibility: StoryVisibility;
  coverUrl?: string;
  coverTone: string;
  chapterCount: number;
  wordCount: number;
  readCount: number;
  voteCount: number;
  commentCount: number;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface StorySeries {
  id: string;
  authorId: string;
  title: string;
  description: string;
  storyCount: number;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface Chapter {
  id: string;
  storyId: string;
  authorId: string;
  order: number;
  title: string;
  contentMarkdown: string;
  authorNote: string;
  wordCount: number;
  readMinutes: number;
  status: ChapterStatus;
  scheduledFor?: string;
  readCount?: number;
  voteCount: number;
  commentCount: number;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface ChapterVersion {
  id: string;
  chapterId: string;
  storyId: string;
  authorId: string;
  title: string;
  contentMarkdown: string;
  wordCount: number;
  label: string;
  createdAt: Timestamp | null;
}

export interface CommentItem {
  id: string;
  storyId: string;
  chapterId: string;
  authorId: string;
  authorName: string;
  authorHandle: string;
  paragraphIndex: number;
  parentCommentId?: string;
  body: string;
  reactionCount?: number;
  isEdited: boolean;
  isHidden: boolean;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface BookmarkItem {
  id: string;
  uid: string;
  storyId: string;
  storyTitle: string;
  chapterId: string;
  chapterTitle: string;
  chapterOrder: number;
  paragraphIndex: number;
  excerpt: string;
  note: string;
  createdAt: Timestamp | null;
}

export interface AnnotationItem {
  id: string;
  uid: string;
  storyId: string;
  storyTitle: string;
  chapterId: string;
  chapterTitle: string;
  paragraphIndex: number;
  highlightedText: string;
  note: string;
  color: 'amber' | 'sky' | 'sage' | 'rose';
  createdAt: Timestamp | null;
}

export interface StoryFollowItem {
  storyId: string;
  uid: string;
  storyTitle: string;
  authorName: string;
  coverUrl?: string;
  coverTone: string;
  notifyOnChapter: boolean;
  createdAt: Timestamp | null;
}

export interface ReadingHistoryEntry {
  storyId: string;
  uid: string;
  storyTitle: string;
  authorName: string;
  coverUrl?: string;
  coverTone: string;
  lastChapterId: string;
  lastChapterTitle: string;
  lastChapterOrder: number;
  minutesSpent: number;
  viewedAt: Timestamp | null;
}

export interface LibraryEntry {
  storyId: string;
  uid: string;
  storyTitle: string;
  authorName: string;
  coverUrl?: string;
  coverTone: string;
  shelf: LibraryShelf;
  lastChapterId?: string;
  lastChapterOrder: number;
  scrollProgress: number;
  updatedAt: Timestamp | null;
}

export interface ReadingList {
  id: string;
  uid: string;
  title: string;
  description: string;
  visibility: 'public' | 'private';
  storyCount: number;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface ReadingListItem {
  storyId: string;
  storyTitle: string;
  authorName: string;
  coverUrl?: string;
  coverTone: string;
  addedAt: Timestamp | null;
}

export interface FollowEdge {
  followerId: string;
  targetId: string;
  targetName: string;
  targetHandle: string;
  notifyOnPublish: boolean;
  createdAt: Timestamp | null;
}

export interface BlockedUser {
  blockedUid: string;
  displayName: string;
  handle: string;
  createdAt: Timestamp | null;
}

export interface NotificationItem {
  id: string;
  recipientId: string;
  actorId: string;
  type: NotificationType;
  summary: string;
  targetPath: string;
  read: boolean;
  createdAt: Timestamp | null;
}

export interface Conversation {
  id: string;
  participantA: string;
  participantB: string;
  participantAName: string;
  participantBName: string;
  lastMessagePreview: string;
  lastMessageAt: Timestamp | null;
  lastReadByA?: Timestamp | null;
  lastReadByB?: Timestamp | null;
  typingUid?: string;
  typingAt?: Timestamp | null;
  archivedBy?: string[];
  status?: 'active' | 'request' | 'declined';
  requestedBy?: string;
  createdAt: Timestamp | null;
}

export interface MessageItem {
  id: string;
  conversationId: string;
  senderId: string;
  body: string;
  replyToId?: string;
  replyToPreview?: string;
  deletedForAll?: boolean;
  createdAt: Timestamp | null;
}

export interface ReadingClub {
  id: string;
  ownerId: string;
  ownerName: string;
  name: string;
  description: string;
  category: 'book_club' | 'writing_circle' | 'fandom' | 'genre';
  genre: string;
  visibility: 'public' | 'private';
  memberCount: number;
  postCount: number;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface ClubPost {
  id: string;
  clubId: string;
  authorId: string;
  authorName: string;
  authorHandle: string;
  title: string;
  body: string;
  createdAt: Timestamp | null;
}

export interface AnnouncementItem {
  id: string;
  authorId: string;
  title: string;
  body: string;
  active: boolean;
  createdAt: Timestamp | null;
}

export interface ReportItem {
  id: string;
  reporterId: string;
  targetType: ReportTarget;
  targetId: string;
  targetTitle: string;
  reason: ReportReason;
  priority?: ReportPriority;
  details: string;
  status: ReportStatus;
  actionTaken?: ModerationActionType;
  resolutionNote?: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface ModerationActionRecord {
  id: string;
  moderatorId: string;
  reportId?: string;
  targetType: ReportTarget | 'account';
  targetId: string;
  targetTitle: string;
  affectedAuthorId?: string;
  action: ModerationActionType;
  reason: string;
  policySection: string;
  newRating?: StoryRating;
  addedWarnings?: string[];
  createdAt: Timestamp | null;
}

export interface ModerationAppeal {
  id: string;
  authorId: string;
  authorName: string;
  targetType: 'story' | 'chapter' | 'comment' | 'account';
  targetId: string;
  targetTitle: string;
  statement: string;
  status: 'submitted' | 'under_review' | 'upheld' | 'overturned';
  reviewerId?: string;
  resolutionNote?: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface AuditLog {
  id: string;
  actorId: string;
  action: string;
  targetId: string;
  summary: string;
  createdAt: Timestamp | null;
}

export interface GenreDefinition {
  id: string;
  category: 'romance' | 'fantasy' | 'scifi' | 'mystery' | 'drama' | 'other';
  nameEn: string;
  nameFr: string;
  nameEs: string;
  subgenres: string[];
  active: boolean;
  updatedAt?: Timestamp | null;
}

export interface ReadingPreferences {
  preferredGenres: string[];
  preferredMoods: string[];
  preferredLanguages: string[];
}

export interface ReadingChallenge {
  enabled: boolean;
  label: string;
  booksGoal: number;
  chaptersGoal: number;
  minutesGoal: number;
}

export interface WriterGoal {
  dailyWordTarget: number;
  projectWordTarget: number;
}

export interface UserGoalsDoc {
  uid: string;
  readingPrefs: ReadingPreferences;
  challenge: ReadingChallenge;
  writerGoal: WriterGoal;
  updatedAt?: Timestamp | null;
}

export type PlanInterval = 'monthly' | 'annual';
export type PaymentProvider = 'none' | 'stripe' | 'apple_iap' | 'google_play';
export type SubscriptionStatus = 'free' | 'active' | 'trialing' | 'past_due' | 'canceled' | 'expired';

export interface SubscriptionPlanConfig {
  id: SubscriptionTier;
  nameEn: string;
  nameFr: string;
  nameEs: string;
  monthlyPriceCents: number;
  annualPriceCents: number;
  currency: string;
  trialDays: number;
  active: boolean;
  offlineStoryLimit: number;
  highlightsEn: string[];
  highlightsFr: string[];
  highlightsEs: string[];
}

export interface PlatformConfig {
  id: 'platform';
  paymentsEnabled: boolean;
  paymentProvider: PaymentProvider;
  monetizationEnabled: boolean;
  platformCommissionPct: number;
  minimumPayoutCents: number;
  regionalNoticeEn: string;
  regionalNoticeFr: string;
  regionalNoticeEs: string;
  availableRegions: string[];
  termsLastUpdated: string;
  privacyContactEmail: string;
  copyrightAgentEmail: string;
  plans: SubscriptionPlanConfig[];
  updatedAt?: Timestamp | null;
}

export interface UserEntitlement {
  uid: string;
  tier: SubscriptionTier;
  status: SubscriptionStatus;
  provider: PaymentProvider;
  interval: PlanInterval | null;
  currentPeriodEnd: string | null;
  cancelAtPeriodEnd: boolean;
  externalCustomerRef?: string;
  updatedAt?: Timestamp | null;
}

export interface BillingTransaction {
  id: string;
  uid: string;
  provider: PaymentProvider;
  type: 'subscription' | 'tip' | 'refund' | 'adjustment';
  amountCents: number;
  currency: string;
  status: 'succeeded' | 'pending' | 'refunded' | 'failed';
  description: string;
  receiptRef?: string;
  createdAt: Timestamp | null;
}

export interface PayoutRequest {
  id: string;
  authorId: string;
  authorName: string;
  amountCents: number;
  currency: string;
  methodLabel: string;
  status: 'pending' | 'approved' | 'paid' | 'rejected';
  reviewNote?: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export type CopyrightClaimType = 'infringement' | 'counter_notice' | 'attribution_appeal';
export type CopyrightReportStatus = 'submitted' | 'under_review' | 'action_taken' | 'restored' | 'rejected';

export interface CopyrightReport {
  id: string;
  claimantId: string;
  claimantName: string;
  claimantEmail: string;
  type: CopyrightClaimType;
  targetStoryId: string;
  targetStoryTitle: string;
  originalWorkRef: string;
  statement: string;
  goodFaithConfirmed: boolean;
  status: CopyrightReportStatus;
  resolutionNote?: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export type EventCategory = 'competition' | 'challenge' | 'reading_event' | 'award' | 'collection';
export type EventStatus = 'upcoming' | 'open' | 'judging' | 'completed';

export interface LiteraryEvent {
  id: string;
  organizerId: string;
  titleEn: string;
  titleFr: string;
  titleEs: string;
  descriptionEn: string;
  descriptionFr: string;
  descriptionEs: string;
  category: EventCategory;
  status: EventStatus;
  rulesSummary: string;
  startDate: string;
  endDate: string;
  prizeNote?: string;
  entryCount: number;
  featured: boolean;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface EventEntry {
  id: string;
  eventId: string;
  authorId: string;
  authorName: string;
  storyId: string;
  storyTitle: string;
  note: string;
  status: 'submitted' | 'shortlisted' | 'winner' | 'withdrawn';
  createdAt: Timestamp | null;
}

export interface SafetyPreferences {
  maxRating: StoryRating;
  parentalLockEnabled: boolean;
  isMinorAccount?: boolean;
  hiddenWarnings: string[];
  hideMatureCovers: boolean;
}

export type AppRoute =
  | { view: 'discover' }
  | { view: 'story'; storyId: string }
  | { view: 'reader'; storyId: string; chapterId: string }
  | { view: 'library' }
  | { view: 'offline' }
  | { view: 'clubs'; clubId?: string }
  | { view: 'events'; eventId?: string }
  | { view: 'studio'; storyId?: string; chapterId?: string; tab?: 'works' | 'dashboard' | 'series' | 'comments' }
  | { view: 'profile'; uid?: string }
  | { view: 'messages'; conversationId?: string; targetUid?: string; targetName?: string }
  | { view: 'notifications' }
  | { view: 'billing' }
  | { view: 'legal'; section?: 'terms' | 'privacy' | 'guidelines' | 'copyright' | 'safety' | 'report' }
  | { view: 'settings' }
  | { view: 'moderation' };
