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
import type { CopyrightClaimType, CopyrightReport, CopyrightReportStatus } from '../types/domain';

export interface CopyrightReportInput {
  claimantId: string;
  claimantName: string;
  claimantEmail: string;
  type: CopyrightClaimType;
  targetStoryId: string;
  targetStoryTitle: string;
  originalWorkRef: string;
  statement: string;
  goodFaithConfirmed: boolean;
}

export function validateCopyrightInput(input: CopyrightReportInput): string | null {
  if (!input.claimantName.trim()) return 'Claimant name is required.';
  if (!input.claimantEmail.includes('@')) return 'A valid contact email is required.';
  if (!input.targetStoryId.trim()) return 'Target story ID or reference is required.';
  if (input.statement.trim().length < 20) return 'Please provide at least 20 characters describing your claim or appeal.';
  if (!input.goodFaithConfirmed) return 'You must confirm good-faith accuracy before submitting.';
  return null;
}

export async function submitCopyrightReport(input: CopyrightReportInput): Promise<CopyrightReport> {
  const err = validateCopyrightInput(input);
  if (err) throw new Error(err);

  const id = makeId('cr');
  const payload = {
    id,
    claimantId: input.claimantId,
    claimantName: input.claimantName.trim().slice(0, 80),
    claimantEmail: input.claimantEmail.trim().slice(0, 120),
    type: input.type,
    targetStoryId: input.targetStoryId.trim().slice(0, 128),
    targetStoryTitle: input.targetStoryTitle.trim().slice(0, 120),
    originalWorkRef: input.originalWorkRef.trim().slice(0, 300),
    statement: input.statement.trim().slice(0, 2000),
    goodFaithConfirmed: true,
    status: 'submitted' as CopyrightReportStatus,
    resolutionNote: '',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  try {
    await setDoc(doc(db, 'copyrightReports', id), payload);
    return { ...payload, createdAt: null, updatedAt: null };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `copyrightReports/${id}`);
  }
}

export async function listMyCopyrightReports(uid: string): Promise<CopyrightReport[]> {
  try {
    const snap = await getDocs(
      query(
        collection(db, 'copyrightReports'),
        where('claimantId', '==', uid),
        orderBy('createdAt', 'desc'),
        limit(30)
      )
    );
    return snap.docs.map((d) => d.data() as CopyrightReport);
  } catch {
    return [];
  }
}

export async function listAllCopyrightReports(): Promise<CopyrightReport[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'copyrightReports'), orderBy('createdAt', 'desc'), limit(60))
    );
    return snap.docs.map((d) => d.data() as CopyrightReport);
  } catch {
    return [];
  }
}

export async function resolveCopyrightReport(
  actorId: string,
  reportId: string,
  status: CopyrightReportStatus,
  resolutionNote: string
): Promise<void> {
  try {
    await updateDoc(doc(db, 'copyrightReports', reportId), {
      status,
      resolutionNote: resolutionNote.trim().slice(0, 600),
      updatedAt: serverTimestamp(),
    });
    const logId = makeId('log');
    await setDoc(doc(db, 'auditLogs', logId), {
      id: logId,
      actorId,
      action: `copyright.${status}`,
      targetId: reportId,
      summary: `Updated copyright report ${reportId} to ${status}`,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `copyrightReports/${reportId}`);
  }
}
