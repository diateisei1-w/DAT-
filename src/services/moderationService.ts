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
  writeBatch,
} from 'firebase/firestore';
import { db } from '../config/firebase';
import { handleFirestoreError, OperationType } from '../lib/firestoreErrors';
import { makeId } from '../lib/textUtils';
import { reportSchema } from '../lib/validation';
import { getReportPriorityForReason, sortReportsByPriority } from './publishingPolicyService';
import type {
  AuditLog,
  ModerationActionRecord,
  ModerationActionType,
  ReportItem,
  ReportReason,
  ReportStatus,
  ReportTarget,
  StoryRating,
} from '../types/domain';

export async function submitReport(params: {
  reporterId: string;
  targetType: ReportTarget;
  targetId: string;
  targetTitle: string;
  reason: ReportReason;
  details: string;
}): Promise<void> {
  const parsed = reportSchema.parse({
    targetType: params.targetType,
    targetId: params.targetId,
    targetTitle: params.targetTitle,
    reason: params.reason,
    details: params.details,
  });
  const id = makeId('rep');
  const priority = getReportPriorityForReason(parsed.reason);
  try {
    await setDoc(doc(db, 'reports', id), {
      id,
      reporterId: params.reporterId,
      targetType: parsed.targetType,
      targetId: parsed.targetId,
      targetTitle: parsed.targetTitle,
      reason: parsed.reason,
      priority,
      details: parsed.details,
      status: 'open',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `reports/${id}`);
  }
}

export async function listMyReports(uid: string): Promise<ReportItem[]> {
  try {
    const q = query(
      collection(db, 'reports'),
      where('reporterId', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(30)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as ReportItem);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'reports');
  }
}

export async function listModerationQueue(statusFilter?: ReportStatus | 'all'): Promise<ReportItem[]> {
  try {
    const constraints =
      statusFilter && statusFilter !== 'all'
        ? [where('status', '==', statusFilter), orderBy('createdAt', 'desc'), limit(60)]
        : [orderBy('createdAt', 'desc'), limit(60)];
    const snap = await getDocs(query(collection(db, 'reports'), ...constraints));
    return sortReportsByPriority(snap.docs.map((d) => d.data() as ReportItem));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'reports');
  }
}

export async function resolveReport(params: {
  reportId: string;
  actorId: string;
  status: ReportStatus;
  resolutionNote: string;
}): Promise<void> {
  const reportRef = doc(db, 'reports', params.reportId);
  const logId = makeId('log');
  const logRef = doc(db, 'auditLogs', logId);
  try {
    const batch = writeBatch(db);
    batch.update(reportRef, {
      status: params.status,
      resolutionNote: params.resolutionNote.slice(0, 500),
      updatedAt: serverTimestamp(),
    });
    batch.set(logRef, {
      id: logId,
      actorId: params.actorId,
      action: `report.${params.status}`,
      targetId: params.reportId,
      summary: params.resolutionNote.slice(0, 240) || `Updated report status to ${params.status}.`,
      createdAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `reports/${params.reportId}`);
  }
}

/**
 * Executes a transparent human-led moderation action, records immutable audit history,
 * and notifies the affected author with an explanation whenever appropriate.
 */
export async function executeHumanModerationAction(params: {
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
  notifyAuthor?: boolean;
}): Promise<void> {
  const actionId = makeId('mact');
  const logId = makeId('log');
  const cleanReason = params.reason.trim().slice(0, 500);
  const cleanPolicy = params.policySection.trim().slice(0, 60) || 'applicable_laws';

  try {
    let resolvedAuthorId = params.affectedAuthorId;

    // Apply human decision to story if applicable
    if (params.targetType === 'story' && params.action !== 'none') {
      const storyRef = doc(db, 'stories', params.targetId);
      const storySnap = await getDoc(storyRef);
      if (storySnap.exists()) {
        const current = storySnap.data() as {
          authorId: string;
          contentWarnings?: string[];
          rating?: StoryRating;
        };
        resolvedAuthorId = resolvedAuthorId || current.authorId;
        const updates: Record<string, unknown> = {
          moderationNote: cleanReason,
          updatedAt: serverTimestamp(),
        };
        if (params.action === 'request_correction') {
          updates.moderationState = 'correction_requested';
        } else if (params.action === 'add_warning' && params.addedWarnings?.length) {
          updates.contentWarnings = Array.from(
            new Set([...(current.contentWarnings ?? []), ...params.addedWarnings])
          ).slice(0, 6);
        } else if (params.action === 'restrict_age' && params.newRating) {
          updates.rating = params.newRating;
        } else if (params.action === 'temp_hide') {
          updates.moderationState = 'temporarily_hidden';
          updates.visibility = 'private';
        } else if (params.action === 'remove') {
          updates.moderationState = 'removed';
          updates.status = 'removed';
          updates.visibility = 'private';
        } else if (params.action === 'restore') {
          updates.moderationState = 'active';
          updates.status = 'ongoing';
          updates.visibility = 'public';
        }
        await updateDoc(storyRef, updates);
      }
    }

    // Apply standing change on account if admin suspends/restores
    if (params.action === 'suspend_account' && resolvedAuthorId) {
      await updateDoc(doc(db, 'users', resolvedAuthorId, 'private', 'account'), {
        accountStanding: 'suspended',
        updatedAt: serverTimestamp(),
      });
    }

    // Append immutable moderation action record
    await setDoc(doc(db, 'moderationActions', actionId), {
      id: actionId,
      moderatorId: params.moderatorId,
      reportId: params.reportId ?? '',
      targetType: params.targetType,
      targetId: params.targetId,
      targetTitle: params.targetTitle.slice(0, 120),
      affectedAuthorId: resolvedAuthorId ?? '',
      action: params.action,
      reason: cleanReason,
      policySection: cleanPolicy,
      newRating: params.newRating ?? '',
      addedWarnings: (params.addedWarnings ?? []).slice(0, 6),
      createdAt: serverTimestamp(),
    });

    // Update linked report if provided
    if (params.reportId) {
      await updateDoc(doc(db, 'reports', params.reportId), {
        status: 'resolved',
        actionTaken: params.action,
        resolutionNote: cleanReason,
        updatedAt: serverTimestamp(),
      });
    }

    // Audit log
    await setDoc(doc(db, 'auditLogs', logId), {
      id: logId,
      actorId: params.moderatorId,
      action: `moderation.${params.action}`,
      targetId: params.targetId,
      summary: `${params.action} (${cleanPolicy}): ${cleanReason}`.slice(0, 240),
      createdAt: serverTimestamp(),
    });

    // Transparent notification to author when appropriate
    if (params.notifyAuthor !== false && resolvedAuthorId && resolvedAuthorId !== params.moderatorId) {
      const notifId = makeId('ntf');
      await setDoc(doc(db, 'users', resolvedAuthorId, 'notifications', notifId), {
        id: notifId,
        recipientId: resolvedAuthorId,
        actorId: params.moderatorId,
        type: 'system',
        summary: `Moderation notice (${params.action}): ${params.targetTitle}`.slice(0, 180),
        targetPath: '/studio',
        read: false,
        createdAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `stories/${params.targetId}`);
  }
}

export async function listModerationActions(): Promise<ModerationActionRecord[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'moderationActions'), orderBy('createdAt', 'desc'), limit(50))
    );
    return snap.docs.map((d) => d.data() as ModerationActionRecord);
  } catch {
    return [];
  }
}

export async function listAuditLogs(): Promise<AuditLog[]> {
  try {
    const q = query(collection(db, 'auditLogs'), orderBy('createdAt', 'desc'), limit(40));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as AuditLog);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'auditLogs');
  }
}
