import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
} from 'firebase/firestore';
import { db } from '../config/firebase';
import { handleFirestoreError, OperationType } from '../lib/firestoreErrors';
import type { BlockedUser } from '../types/domain';

export async function listBlockedUsers(uid: string): Promise<BlockedUser[]> {
  const path = `users/${uid}/blocked`;
  try {
    const snap = await getDocs(query(collection(db, path), limit(100)));
    return snap.docs.map((d) => d.data() as BlockedUser);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function isUserBlocked(uid: string, targetUid: string): Promise<boolean> {
  try {
    const snap = await getDoc(doc(db, 'users', uid, 'blocked', targetUid));
    return snap.exists();
  } catch {
    return false;
  }
}

export async function blockUser(
  uid: string,
  target: { uid: string; displayName: string; handle: string }
): Promise<void> {
  const path = `users/${uid}/blocked/${target.uid}`;
  try {
    await setDoc(doc(db, path), {
      blockedUid: target.uid,
      displayName: target.displayName.slice(0, 60),
      handle: target.handle.slice(0, 32),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function unblockUser(uid: string, targetUid: string): Promise<void> {
  const path = `users/${uid}/blocked/${targetUid}`;
  try {
    await deleteDoc(doc(db, path));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
