import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { db } from '../config/firebase';
import { handleFirestoreError, OperationType } from '../lib/firestoreErrors';
import { makeId } from '../lib/textUtils';
import type { NotificationItem, NotificationPrefs, NotificationType } from '../types/domain';

export const DEFAULT_NOTIFICATION_PREFS: Omit<NotificationPrefs, 'uid'> = {
  inApp: {
    followers: true,
    comments: true,
    replies: true,
    reactions: true,
    messages: true,
    chapters: true,
    clubs: true,
    mentions: true,
  },
  email: {
    followers: false,
    comments: true,
    messages: true,
    chapters: true,
    digest: false,
  },
  push: {
    chapters: true,
    messages: true,
    replies: true,
  },
};

export async function loadNotificationPrefs(uid: string): Promise<NotificationPrefs> {
  try {
    const snap = await getDoc(doc(db, 'users', uid, 'private', 'notificationPrefs'));
    if (!snap.exists()) return { uid, ...DEFAULT_NOTIFICATION_PREFS };
    const data = snap.data() as Partial<NotificationPrefs>;
    return {
      uid,
      inApp: { ...DEFAULT_NOTIFICATION_PREFS.inApp, ...(data.inApp ?? {}) },
      email: { ...DEFAULT_NOTIFICATION_PREFS.email, ...(data.email ?? {}) },
      push: { ...DEFAULT_NOTIFICATION_PREFS.push, ...(data.push ?? {}) },
    };
  } catch {
    return { uid, ...DEFAULT_NOTIFICATION_PREFS };
  }
}

export async function saveNotificationPrefs(prefs: NotificationPrefs): Promise<void> {
  const path = `users/${prefs.uid}/private/notificationPrefs`;
  try {
    await setDoc(doc(db, path), {
      ...prefs,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function subscribeToNotifications(
  uid: string,
  onChange: (items: NotificationItem[]) => void,
  onError: (err: Error) => void
): Unsubscribe {
  const path = `users/${uid}/notifications`;
  const q = query(collection(db, path), orderBy('createdAt', 'desc'), limit(40));
  return onSnapshot(
    q,
    (snap) => onChange(snap.docs.map((d) => d.data() as NotificationItem)),
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped as Error);
      }
    }
  );
}

export async function emitNotification(params: {
  recipientId: string;
  actorId: string;
  type: NotificationType;
  summary: string;
  targetPath: string;
}): Promise<void> {
  if (params.recipientId === params.actorId) return;
  const id = makeId('nt');
  try {
    await setDoc(doc(db, 'users', params.recipientId, 'notifications', id), {
      id,
      recipientId: params.recipientId,
      actorId: params.actorId,
      type: params.type,
      summary: params.summary.slice(0, 180),
      targetPath: params.targetPath.slice(0, 200),
      read: false,
      createdAt: serverTimestamp(),
    });
  } catch {
    // Non-critical activity notice
  }
}

export async function markNotificationRead(uid: string, notifId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'users', uid, 'notifications', notifId), { read: true });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}/notifications/${notifId}`);
  }
}

export async function markAllNotificationsRead(uid: string, items: NotificationItem[]): Promise<void> {
  const unread = items.filter((n) => !n.read);
  if (unread.length === 0) return;
  try {
    const batch = writeBatch(db);
    for (const item of unread.slice(0, 40)) {
      batch.update(doc(db, 'users', uid, 'notifications', item.id), { read: true });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}/notifications`);
  }
}

export async function deleteNotification(uid: string, notifId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'users', uid, 'notifications', notifId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `users/${uid}/notifications/${notifId}`);
  }
}
