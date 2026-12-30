import { signInWithPopup, signOut as firebaseSignOut, type User } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { auth, db, googleProvider } from '../config/firebase';
import { handleFirestoreError, OperationType } from '../lib/firestoreErrors';
import { detectDeviceLabel, generateHandle } from '../lib/textUtils';
import { sanitizeId } from '../lib/validation';
import type { DeviceSession, PrivateAccount, PublicProfile } from '../types/domain';

const DEVICE_STORAGE_KEY = 'vellum_device_session_id';

function getOrCreateDeviceId(): string {
  try {
    const existing = localStorage.getItem(DEVICE_STORAGE_KEY);
    if (existing) return sanitizeId(existing);
    const created = `dev_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
    localStorage.setItem(DEVICE_STORAGE_KEY, created);
    return created;
  } catch {
    return `dev_${Date.now().toString(36)}`;
  }
}

export async function signInWithGoogle(): Promise<User> {
  const credential = await signInWithPopup(auth, googleProvider);
  await ensureUserDocuments(credential.user);
  return credential.user;
}

export async function signOutUser(): Promise<void> {
  await firebaseSignOut(auth);
}

/**
 * Ensures split public profile and owner-only private account records exist,
 * and logs/refreshes the current browser session under /users/{uid}/devices.
 */
export async function ensureUserDocuments(user: User): Promise<{
  profile: PublicProfile;
  account: PrivateAccount;
}> {
  const uid = user.uid;
  const profileRef = doc(db, 'users', uid);
  const accountRef = doc(db, 'users', uid, 'private', 'account');

  try {
    const [profileSnap, accountSnap] = await Promise.all([
      getDoc(profileRef),
      getDoc(accountRef),
    ]);

    if (!profileSnap.exists() || !accountSnap.exists()) {
      const batch = writeBatch(db);
      const safeName = (user.displayName?.trim() || 'Reader').slice(0, 60);
      const safeHandle = generateHandle(safeName, uid);
      const safeAvatar = user.photoURL?.slice(0, 500) || '';
      const safeEmail = (user.email || '').slice(0, 254);

      if (!profileSnap.exists()) {
        batch.set(profileRef, {
          uid,
          displayName: safeName,
          handle: safeHandle,
          bio: '',
          avatarUrl: safeAvatar,
          bannerUrl: '',
          location: '',
          websiteUrl: '',
          isVerifiedAuthor: false,
          followerCount: 0,
          followingCount: 0,
          publishedCount: 0,
          profileAccent: '',
          profileLayout: 'editorial',
          showStats: true,
          showReadingLists: true,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      if (!accountSnap.exists()) {
        batch.set(accountRef, {
          uid,
          email: safeEmail,
          role: 'user',
          subscriptionTier: 'free',
          allowDirectMessages: true,
          showOnlineStatus: false,
          emailDigest: false,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      await batch.commit();
    }

    // Record connected device session (non-blocking if offline)
    registerCurrentDevice(uid).catch(() => {});

    const [freshProfile, freshAccount] = await Promise.all([
      getDoc(profileRef),
      getDoc(accountRef),
    ]);

    return {
      profile: freshProfile.data() as PublicProfile,
      account: freshAccount.data() as PrivateAccount,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}`);
  }
}

export async function registerCurrentDevice(uid: string): Promise<void> {
  const deviceId = getOrCreateDeviceId();
  const deviceRef = doc(db, 'users', uid, 'devices', deviceId);
  const { label, platform } = detectDeviceLabel();
  try {
    const snap = await getDoc(deviceRef);
    if (!snap.exists()) {
      await setDoc(deviceRef, {
        id: deviceId,
        uid,
        label,
        platform,
        revoked: false,
        createdAt: serverTimestamp(),
        lastActiveAt: serverTimestamp(),
      });
    } else if (!snap.data().revoked) {
      await updateDoc(deviceRef, {
        label,
        lastActiveAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}/devices/${deviceId}`);
  }
}

export async function listConnectedDevices(uid: string): Promise<DeviceSession[]> {
  const path = `users/${uid}/devices`;
  try {
    const q = query(collection(db, path), limit(25));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as DeviceSession)
      .sort((a, b) => (b.lastActiveAt?.toMillis() ?? 0) - (a.lastActiveAt?.toMillis() ?? 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function revokeDeviceSession(uid: string, deviceId: string): Promise<void> {
  const path = `users/${uid}/devices/${deviceId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'devices', deviceId), {
      revoked: true,
      lastActiveAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}
