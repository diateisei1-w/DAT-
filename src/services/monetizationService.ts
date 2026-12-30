import {
  collection,
  doc,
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
import type { PayoutRequest } from '../types/domain';

export function calculateNetAuthorRevenue(grossCents: number, commissionPct: number): {
  grossCents: number;
  commissionCents: number;
  netCents: number;
} {
  const safeGross = Math.max(0, Math.round(grossCents));
  const safePct = Math.min(100, Math.max(0, commissionPct));
  const commissionCents = Math.round((safeGross * safePct) / 100);
  return {
    grossCents: safeGross,
    commissionCents,
    netCents: Math.max(0, safeGross - commissionCents),
  };
}

export async function listMyPayoutRequests(authorId: string): Promise<PayoutRequest[]> {
  try {
    const snap = await getDocs(
      query(
        collection(db, 'payoutRequests'),
        where('authorId', '==', authorId),
        orderBy('createdAt', 'desc'),
        limit(30)
      )
    );
    return snap.docs.map((d) => d.data() as PayoutRequest);
  } catch {
    return [];
  }
}

export async function listAllPayoutRequests(): Promise<PayoutRequest[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'payoutRequests'), orderBy('createdAt', 'desc'), limit(60))
    );
    return snap.docs.map((d) => d.data() as PayoutRequest);
  } catch {
    return [];
  }
}

export async function submitPayoutRequest(params: {
  authorId: string;
  authorName: string;
  amountCents: number;
  currency: string;
  methodLabel: string;
  minimumPayoutCents: number;
}): Promise<PayoutRequest> {
  if (params.amountCents < params.minimumPayoutCents) {
    throw new Error('Requested payout is below the configured minimum threshold.');
  }
  const id = makeId('pay');
  const payload = {
    id,
    authorId: params.authorId,
    authorName: params.authorName.trim().slice(0, 60),
    amountCents: Math.round(params.amountCents),
    currency: params.currency.toUpperCase().slice(0, 6),
    methodLabel: params.methodLabel.trim().slice(0, 80),
    status: 'pending' as const,
    reviewNote: '',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  try {
    await setDoc(doc(db, 'payoutRequests', id), payload);
    return { ...payload, createdAt: null, updatedAt: null };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `payoutRequests/${id}`);
  }
}

export async function reviewPayoutRequest(
  actorId: string,
  payoutId: string,
  status: PayoutRequest['status'],
  reviewNote: string
): Promise<void> {
  try {
    await updateDoc(doc(db, 'payoutRequests', payoutId), {
      status,
      reviewNote: reviewNote.trim().slice(0, 400),
      updatedAt: serverTimestamp(),
    });
    const logId = makeId('log');
    await setDoc(doc(db, 'auditLogs', logId), {
      id: logId,
      actorId,
      action: `payout.${status}`,
      targetId: payoutId,
      summary: `Set payout request ${payoutId} to ${status}`,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `payoutRequests/${payoutId}`);
  }
}
