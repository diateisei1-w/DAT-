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
} from 'firebase/firestore';
import { db } from '../config/firebase';
import { handleFirestoreError, OperationType } from '../lib/firestoreErrors';
import type { CustomizationPreferences } from '../types/customization';
import type { DmPolicy, PrivateAccount, PublicProfile } from '../types/domain';

export async function getPublicProfile(uid: string): Promise<PublicProfile | null> {
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    return snap.exists() ? (snap.data() as PublicProfile) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `users/${uid}`);
  }
}

export async function listPublicProfiles(max = 25): Promise<PublicProfile[]> {
  try {
    const snap = await getDocs(query(collection(db, 'users'), limit(Math.min(max, 50))));
    return snap.docs.map((d) => d.data() as PublicProfile);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'users');
  }
}

export async function updatePublicProfile(
  uid: string,
  payload: Partial<{
    displayName: string;
    handle: string;
    bio: string;
    location: string;
    websiteUrl: string;
    avatarUrl: string;
    bannerUrl: string;
    isWriter: boolean;
    penName: string;
    favoriteGenres: string[];
    writingInterests: string;
    profileLayout: 'editorial' | 'gallery' | 'compact';
    profileAccent: string;
    showStats: boolean;
    showReadingLists: boolean;
    showActivity: boolean;
  }>
): Promise<void> {
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, path), {
      ...payload,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function getPrivateAccount(uid: string): Promise<PrivateAccount | null> {
  try {
    const snap = await getDoc(doc(db, 'users', uid, 'private', 'account'));
    return snap.exists() ? (snap.data() as PrivateAccount) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `users/${uid}/private/account`);
  }
}

export async function updatePrivacySettings(
  uid: string,
  settings: {
    allowDirectMessages: boolean;
    dmPolicy?: DmPolicy;
    showOnlineStatus: boolean;
    emailDigest: boolean;
  }
): Promise<void> {
  const path = `users/${uid}/private/account`;
  try {
    await updateDoc(doc(db, path), {
      allowDirectMessages: settings.dmPolicy !== 'none' && settings.allowDirectMessages,
      dmPolicy: settings.dmPolicy ?? (settings.allowDirectMessages ? 'everyone' : 'none'),
      showOnlineStatus: settings.showOnlineStatus,
      emailDigest: settings.emailDigest,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function loadUserPreferences(uid: string): Promise<CustomizationPreferences | null> {
  try {
    const snap = await getDoc(doc(db, 'users', uid, 'private', 'preferences'));
    if (!snap.exists()) return null;
    const data = snap.data();
    return {
      app: data.app,
      library: data.library,
      reader: data.reader,
      profile: data.profile,
      navigation: data.navigation,
    } as CustomizationPreferences;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `users/${uid}/private/preferences`);
  }
}

export async function saveUserPreferences(
  uid: string,
  prefs: CustomizationPreferences
): Promise<void> {
  const path = `users/${uid}/private/preferences`;
  try {
    await setDoc(doc(db, path), {
      uid,
      app: prefs.app,
      library: prefs.library,
      reader: prefs.reader,
      profile: prefs.profile,
      navigation: prefs.navigation,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}
