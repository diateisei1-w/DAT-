/**
 * Shared client-server API and Firestore collection contracts for Web, iOS, and Android.
 * Keep strictly synchronized with /src/types/domain.ts, /functions/index.ts, and /firestore.rules.
 * Zero AI endpoints or fields are permitted by product policy.
 */

export type PlatformLocale = 'en' | 'fr' | 'es';
export type ClientPlatform = 'web' | 'ios' | 'android';
export type PaymentProvider = 'none' | 'stripe' | 'app_store' | 'google_play';
export type TierId = 'free' | 'supporter' | 'patron';

export const FIRESTORE_COLLECTIONS = {
  platformConfig: 'config/platform',
  users: 'users',
  userPrivateEntitlement: (uid: string) => `users/${uid}/private/entitlement`,
  userTransactions: (uid: string) => `users/${uid}/transactions`,
  stories: 'stories',
  chapters: (storyId: string) => `stories/${storyId}/chapters`,
  clubs: 'clubs',
  events: 'events',
  eventEntries: (eventId: string) => `events/${eventId}/entries`,
  copyrightReports: 'copyrightReports',
  moderationActions: 'moderationActions',
  moderationAppeals: 'moderationAppeals',
  payoutRequests: 'payoutRequests',
} as const;

export const FIREBASE_IDENTIFIERS = {
  projectId: 'waking-fort-7vr20',
  databaseId: 'ai-studio-vellum-4d1d7409-b63c-49bf-84e7-eb1f854a8ac5',
} as const;

export interface MobileEntitlementSnapshot {
  tierId: TierId;
  status: 'active' | 'trialing' | 'past_due' | 'canceled' | 'expired';
  provider: PaymentProvider;
  offlineChapterLimit: number;
  currentPeriodEndIso: string | null;
  cancelAtPeriodEnd: boolean;
}

export interface MobileSyncEnvelope {
  idempotencyKey: string;
  platform: ClientPlatform;
  entityType: 'draft' | 'progress' | 'bookmark';
  entityId: string;
  clientUpdatedAtMs: number;
  baseVersionMs: number | null;
  checksum: string;
}

export interface VerifiedWebhookContract {
  provider: Exclude<PaymentProvider, 'none'>;
  endpointPath: string;
  signatureHeader: string;
  note: string;
}

export const PAYMENT_WEBHOOK_CONTRACTS: VerifiedWebhookContract[] = [
  {
    provider: 'stripe',
    endpointPath: '/webhooks/stripe',
    signatureHeader: 'Stripe-Signature',
    note: 'Verified with STRIPE_WEBHOOK_SECRET in Cloud Functions before updating user entitlement.',
  },
  {
    provider: 'app_store',
    endpointPath: '/webhooks/apple-server-v2',
    signatureHeader: 'JWS signedPayload',
    note: 'Verified against Apple Root CA chain in Cloud Functions before updating user entitlement.',
  },
  {
    provider: 'google_play',
    endpointPath: '/webhooks/google-play-rtdn',
    signatureHeader: 'Pub/Sub OIDC Bearer JWT',
    note: 'Re-verified via Google Play Developer API subscriptionsv2.get before updating user entitlement.',
  },
];
