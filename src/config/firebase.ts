import { initializeApp, getApps } from 'firebase/app';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';
import { doc, getDocFromServer, getFirestore } from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

const app = getApps().length > 0 ? getApps()[0] : initializeApp(firebaseConfig);

export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export const FIREBASE_META = {
  projectId: firebaseConfig.projectId,
  databaseId: firebaseConfig.firestoreDatabaseId,
  appCheckConfigured: Boolean(firebaseConfig.recaptchaSiteKey),
};

let connectionTested = false;

/**
 * Startup connectivity validation recommended by Firebase Integration guidelines.
 * Only executes once per page session to preserve daily read quota.
 */
export async function testFirestoreConnection(): Promise<{ online: boolean; message?: string }> {
  if (connectionTested) return { online: true };
  connectionTested = true;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return { online: true };
  } catch (error) {
    if (error instanceof Error && error.message.toLowerCase().includes('the client is offline')) {
      console.error('Please check your Firebase configuration: client appears offline.');
      return { online: false, message: 'Unable to reach Cloud Firestore. Please check your connection.' };
    }
    // Permission denied confirms the server answered and security rules are active.
    return { online: true };
  }
}
