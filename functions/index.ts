/**
 * Production Cloud Functions Blueprint & Webhook Verification Contracts.
 * Requires Firebase Blaze plan + Firebase CLI deployment (NOT auto-deployed in Starter preview).
 *
 * Strictly zero AI integrations anywhere in backend triggers, moderation, or recommendations.
 */

export interface VerifiedSubscriptionEvent {
  provider: 'stripe' | 'app_store' | 'google_play';
  externalEventId: string; // Used as idempotency key in /processedEvents/{id}
  uid: string;
  tier: 'free' | 'supporter' | 'patron';
  status: 'free' | 'active' | 'trialing' | 'past_due' | 'canceled' | 'expired';
  interval: 'monthly' | 'annual' | null;
  currentPeriodEndIso: string | null;
  cancelAtPeriodEnd: boolean;
  amountCents?: number;
  currency?: string;
}

export const FUNCTIONS_BLUEPRINT = {
  runtime: 'nodejs20',
  region: 'europe-west2',
  secretsRequired: [
    'STRIPE_SECRET_KEY',
    'STRIPE_WEBHOOK_SECRET',
    'APPLE_APP_STORE_PRIVATE_KEY',
    'APPLE_ISSUER_ID',
    'APPLE_KEY_ID',
    'GOOGLE_PLAY_SERVICE_ACCOUNT_JSON',
  ],
  triggers: [
    // Integrity & Denormalized Counters
    'onVoteWrite',
    'onCommentWrite',
    'onFollowWrite',
    'onReportCreate',
    'onCopyrightReportCreate',

    // Multi-platform Payment Webhooks (server-authoritative entitlement writers)
    'onStripeWebhook',        // Verifies Stripe-Signature HMAC; enforces idempotency; writes /users/{uid}/private/entitlement & /users/{uid}/transactions
    'onAppleServerNotificationV2', // Verifies App Store Server API v2 JWS chain; syncs entitlement across Web/iOS/Android
    'onGooglePlayRtdnWebhook',     // Verifies Pub/Sub OIDC token & Play Developer API purchase state; syncs entitlement

    // Operations & Reliability
    'createStripeCheckoutSession', // Callable: reads authoritative pricing from /config/platform; never trusts client amounts
    'createStripePortalSession',   // Callable: opens customer self-serve cancellation/renewal management
    'processApprovedPayout',       // Admin-only callable: executes approved /payoutRequests/{id} via configured provider
    'scheduledFirestoreBackup',    // Daily export to Cloud Storage coldline bucket
  ],
} as const;

/**
 * Contract helper showing how every verified payment webhook updates Firestore safely.
 * Actual HTTP handlers must live in deployed Cloud Functions with secret manager bindings.
 */
export function buildEntitlementUpdatePayload(event: VerifiedSubscriptionEvent) {
  return {
    uid: event.uid,
    tier: event.tier,
    status: event.status,
    provider: event.provider,
    interval: event.interval,
    currentPeriodEnd: event.currentPeriodEndIso,
    cancelAtPeriodEnd: event.cancelAtPeriodEnd,
    idempotencyEventId: event.externalEventId,
  };
}
