import { collection, doc, getDoc, getDocs, limit, orderBy, query } from 'firebase/firestore';
import { db } from '../config/firebase';
import type {
  BillingTransaction,
  PlatformConfig,
  SubscriptionPlanConfig,
  SubscriptionTier,
  UserEntitlement,
} from '../types/domain';
import { DEFAULT_SUBSCRIPTION_PLANS } from './platformConfigService';

export function buildDefaultEntitlement(uid: string): UserEntitlement {
  return {
    uid,
    tier: 'free',
    status: 'free',
    provider: 'none',
    interval: null,
    currentPeriodEnd: null,
    cancelAtPeriodEnd: false,
    updatedAt: null,
  };
}

/**
 * Reads the user's server-authoritative subscription entitlement.
 * Entitlements are strictly read-only for clients in Firestore Security Rules —
 * only verified backend payment webhooks (Stripe / App Store / Google Play) or admins can write them.
 */
export async function getUserEntitlement(uid: string): Promise<UserEntitlement> {
  try {
    const snap = await getDoc(doc(db, 'users', uid, 'private', 'entitlement'));
    if (!snap.exists()) return buildDefaultEntitlement(uid);
    return {
      ...buildDefaultEntitlement(uid),
      ...(snap.data() as Partial<UserEntitlement>),
      uid,
    };
  } catch {
    return buildDefaultEntitlement(uid);
  }
}

export async function listBillingTransactions(uid: string): Promise<BillingTransaction[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'users', uid, 'transactions'), orderBy('createdAt', 'desc'), limit(40))
    );
    return snap.docs.map((d) => d.data() as BillingTransaction);
  } catch {
    return [];
  }
}

export function getOfflineLimitForTier(
  tier: SubscriptionTier,
  plans: SubscriptionPlanConfig[] = DEFAULT_SUBSCRIPTION_PLANS
): number {
  const match = plans.find((p) => p.id === tier);
  if (match && Number.isFinite(match.offlineStoryLimit)) {
    return Math.max(1, match.offlineStoryLimit);
  }
  return tier === 'patron' ? 250 : tier === 'supporter' ? 50 : 10;
}

export function calculateAnnualSavingsPct(monthlyCents: number, annualCents: number): number {
  if (monthlyCents <= 0 || annualCents <= 0) return 0;
  const fullYear = monthlyCents * 12;
  if (annualCents >= fullYear) return 0;
  return Math.round(((fullYear - annualCents) / fullYear) * 100);
}

export function canCheckoutExternally(config: PlatformConfig): boolean {
  return Boolean(config.paymentsEnabled && config.paymentProvider !== 'none');
}
