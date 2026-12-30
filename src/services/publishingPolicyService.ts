import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db } from '../config/firebase';
import { handleFirestoreError, OperationType } from '../lib/firestoreErrors';
import { makeId } from '../lib/textUtils';
import type {
  ModerationAppeal,
  ReportPriority,
  ReportReason,
  StoryRating,
} from '../types/domain';

export const CURRENT_PUBLISHING_TERMS_VERSION = '2026-12-30-open-v1';
const TERMS_CACHE_PREFIX = 'vellum_pub_terms_v1_';

export const PUBLISHING_POLICY_SECTIONS = [
  'copyright_ip',
  'plagiarism',
  'illegal_content',
  'harassment_abuse',
  'minor_safety',
  'age_restricted',
  'fraud_impersonation',
  'applicable_laws',
] as const;

export type PublishingPolicySection = (typeof PUBLISHING_POLICY_SECTIONS)[number];

/**
 * Deterministic, rule-based report prioritization (strictly NO AI).
 */
export function getReportPriorityForReason(reason: ReportReason): ReportPriority {
  if (reason === 'minor_safety' || reason === 'illegal_content') return 'urgent';
  if (
    reason === 'harassment' ||
    reason === 'impersonation' ||
    reason === 'copyright' ||
    reason === 'plagiarism'
  ) {
    return 'high';
  }
  return 'normal';
}

export function sortReportsByPriority<T extends { priority?: ReportPriority; createdAt?: { seconds?: number } | null }>(
  reports: T[]
): T[] {
  const rank: Record<ReportPriority, number> = { urgent: 0, high: 1, normal: 2 };
  return [...reports].sort((a, b) => {
    const pDiff = (rank[a.priority ?? 'normal'] ?? 2) - (rank[b.priority ?? 'normal'] ?? 2);
    if (pDiff !== 0) return pDiff;
    return (b.createdAt?.seconds ?? 0) - (a.createdAt?.seconds ?? 0);
  });
}

/**
 * Validates open-publication prerequisites.
 * NOTE: There is intentionally NO editorial approval queue for compliant authors.
 */
export function checkOpenPublishReadiness(input: {
  emailVerified: boolean;
  termsAccepted: boolean;
  title: string;
  primaryGenre: string;
  rating: StoryRating;
}): { ready: boolean; missing: string[] } {
  const missing: string[] = [];
  if (!input.emailVerified) missing.push('email_verification');
  if (!input.termsAccepted) missing.push('publishing_terms');
  if (!input.title.trim()) missing.push('title');
  if (!input.primaryGenre.trim()) missing.push('primary_genre');
  if (!input.rating) missing.push('age_rating');
  return { ready: missing.length === 0, missing };
}

export async function getAcceptedPublishingTerms(uid: string): Promise<{
  accepted: boolean;
  version: string | null;
  acceptedAt: string | null;
}> {
  try {
    const snap = await getDoc(doc(db, 'users', uid, 'private', 'account'));
    if (snap.exists()) {
      const data = snap.data() as {
        publishingTermsVersion?: string;
        publishingTermsAcceptedAt?: string;
      };
      if (data.publishingTermsVersion === CURRENT_PUBLISHING_TERMS_VERSION && data.publishingTermsAcceptedAt) {
        return {
          accepted: true,
          version: data.publishingTermsVersion,
          acceptedAt: data.publishingTermsAcceptedAt,
        };
      }
    }
  } catch {
    // Fallback to local cache check below
  }
  try {
    if (typeof localStorage !== 'undefined') {
      const raw = localStorage.getItem(`${TERMS_CACHE_PREFIX}${uid}`);
      if (raw) {
        const parsed = JSON.parse(raw) as { version?: string; acceptedAt?: string };
        if (parsed.version === CURRENT_PUBLISHING_TERMS_VERSION && parsed.acceptedAt) {
          return { accepted: true, version: parsed.version, acceptedAt: parsed.acceptedAt };
        }
      }
    }
  } catch {
    // Ignore storage error
  }
  return { accepted: false, version: null, acceptedAt: null };
}

export async function acceptPublishingTerms(uid: string): Promise<string> {
  const acceptedAt = new Date().toISOString();
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(
        `${TERMS_CACHE_PREFIX}${uid}`,
        JSON.stringify({ version: CURRENT_PUBLISHING_TERMS_VERSION, acceptedAt })
      );
    }
  } catch {
    // Ignore local cache failure
  }
  try {
    await updateDoc(doc(db, 'users', uid, 'private', 'account'), {
      publishingTermsVersion: CURRENT_PUBLISHING_TERMS_VERSION,
      publishingTermsAcceptedAt: acceptedAt,
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Account doc may be created after verification or offline; local cache remains active for session UX
  }
  return acceptedAt;
}

export function validateAppealStatement(statement: string): string | null {
  const trimmed = statement.trim();
  if (trimmed.length < 20) return 'Please explain your appeal in at least 20 characters.';
  if (trimmed.length > 2000) return 'Appeal statement must be 2000 characters or fewer.';
  return null;
}

export async function submitModerationAppeal(input: {
  authorId: string;
  authorName: string;
  targetType: 'story' | 'chapter' | 'comment' | 'account';
  targetId: string;
  targetTitle: string;
  statement: string;
}): Promise<ModerationAppeal> {
  const err = validateAppealStatement(input.statement);
  if (err) throw new Error(err);

  const id = makeId('apl');
  const payload = {
    id,
    authorId: input.authorId,
    authorName: input.authorName.trim().slice(0, 60),
    targetType: input.targetType,
    targetId: input.targetId.trim().slice(0, 128),
    targetTitle: input.targetTitle.trim().slice(0, 120),
    statement: input.statement.trim().slice(0, 2000),
    status: 'submitted' as const,
    resolutionNote: '',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  try {
    await setDoc(doc(db, 'moderationAppeals', id), payload);
    return { ...payload, createdAt: null, updatedAt: null };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `moderationAppeals/${id}`);
  }
}

export async function listMyModerationAppeals(uid: string): Promise<ModerationAppeal[]> {
  try {
    const snap = await getDocs(
      query(
        collection(db, 'moderationAppeals'),
        where('authorId', '==', uid),
        orderBy('createdAt', 'desc'),
        limit(30)
      )
    );
    return snap.docs.map((d) => d.data() as ModerationAppeal);
  } catch {
    return [];
  }
}

export async function listAllModerationAppeals(): Promise<ModerationAppeal[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'moderationAppeals'), orderBy('createdAt', 'desc'), limit(60))
    );
    return snap.docs.map((d) => d.data() as ModerationAppeal);
  } catch {
    return [];
  }
}

export async function resolveModerationAppeal(params: {
  appealId: string;
  reviewerId: string;
  authorId: string;
  targetTitle: string;
  status: ModerationAppeal['status'];
  resolutionNote: string;
}): Promise<void> {
  try {
    await updateDoc(doc(db, 'moderationAppeals', params.appealId), {
      status: params.status,
      reviewerId: params.reviewerId,
      resolutionNote: params.resolutionNote.trim().slice(0, 600),
      updatedAt: serverTimestamp(),
    });
    const logId = makeId('log');
    await setDoc(doc(db, 'auditLogs', logId), {
      id: logId,
      actorId: params.reviewerId,
      action: `appeal.${params.status}`,
      targetId: params.appealId,
      summary: `Human review appeal ${params.status} for ${params.targetTitle}`.slice(0, 240),
      createdAt: serverTimestamp(),
    });
    const notifId = makeId('ntf');
    await setDoc(doc(db, 'users', params.authorId, 'notifications', notifId), {
      id: notifId,
      recipientId: params.authorId,
      actorId: params.reviewerId,
      type: 'system',
      summary: `Appeal update (${params.status}): ${params.targetTitle}`.slice(0, 180),
      targetPath: '/studio',
      read: false,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `moderationAppeals/${params.appealId}`);
  }
}
