import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { db } from '../config/firebase';
import { handleFirestoreError, OperationType } from '../lib/firestoreErrors';
import { makeId } from '../lib/textUtils';
import type { AnnouncementItem, Story } from '../types/domain';

export async function listAnnouncements(onlyActive = true): Promise<AnnouncementItem[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'announcements'), orderBy('createdAt', 'desc'), limit(20))
    );
    const items = snap.docs.map((d) => d.data() as AnnouncementItem);
    return onlyActive ? items.filter((a) => a.active) : items;
  } catch {
    return [];
  }
}

export async function createAnnouncement(
  actorId: string,
  title: string,
  body: string
): Promise<void> {
  const id = makeId('ann');
  const logId = makeId('log');
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'announcements', id), {
      id,
      authorId: actorId,
      title: title.trim().slice(0, 120),
      body: body.trim().slice(0, 600),
      active: true,
      createdAt: serverTimestamp(),
    });
    batch.set(doc(db, 'auditLogs', logId), {
      id: logId,
      actorId,
      action: 'announcement.create',
      targetId: id,
      summary: `Published announcement: ${title.slice(0, 80)}`,
      createdAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `announcements/${id}`);
  }
}

export async function toggleAnnouncementActive(
  announcementId: string,
  active: boolean
): Promise<void> {
  try {
    await updateDoc(doc(db, 'announcements', announcementId), { active });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `announcements/${announcementId}`);
  }
}

export async function deleteAnnouncement(announcementId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'announcements', announcementId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `announcements/${announcementId}`);
  }
}

export async function setStoryEditorialFlags(
  actorId: string,
  storyId: string,
  patch: { editorsPick?: boolean; featured?: boolean; status?: Story['status'] }
): Promise<void> {
  const logId = makeId('log');
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'stories', storyId), {
      ...patch,
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'auditLogs', logId), {
      id: logId,
      actorId,
      action: 'story.editorial_update',
      targetId: storyId,
      summary: `Updated story flags: ${JSON.stringify(patch)}`.slice(0, 240),
      createdAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `stories/${storyId}`);
  }
}

export async function setWriterVerified(actorId: string, targetUid: string, verified: boolean): Promise<void> {
  try {
    await updateDoc(doc(db, 'users', targetUid), {
      isVerifiedAuthor: verified,
      updatedAt: serverTimestamp(),
    });
    await setDoc(doc(db, 'auditLogs', makeId('log')), {
      id: makeId('log'),
      actorId,
      action: verified ? 'user.verify_author' : 'user.unverify_author',
      targetId: targetUid,
      summary: `${verified ? 'Verified' : 'Unverified'} author ${targetUid}`,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${targetUid}`);
  }
}
