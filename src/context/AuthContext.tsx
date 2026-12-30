import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { auth, db, testFirestoreConnection } from '../config/firebase';
import { ensureUserDocuments, signInWithGoogle, signOutUser } from '../services/authService';
import { getFriendlyErrorMessage } from '../lib/firestoreErrors';
import type { PrivateAccount, PublicProfile } from '../types/domain';
import { usePreferences } from './PreferencesContext';

interface AuthContextValue {
  user: User | null;
  profile: PublicProfile | null;
  account: PrivateAccount | null;
  authReady: boolean;
  signingIn: boolean;
  isModerator: boolean;
  connectionError: string | null;
  signIn: () => Promise<void>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const { syncForUser } = usePreferences();
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<PublicProfile | null>(null);
  const [account, setAccount] = useState<PrivateAccount | null>(null);
  const [isModerator, setIsModerator] = useState(false);
  const [authReady, setAuthReady] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const [connectionError, setConnectionError] = useState<string | null>(null);

  const checkModeratorStatus = useCallback(async (firebaseUser: User, acct: PrivateAccount | null) => {
    if (acct?.role === 'admin' || acct?.role === 'moderator') {
      setIsModerator(true);
      return;
    }
    if (firebaseUser.emailVerified && firebaseUser.email === 'diateisei1@gmail.com') {
      setIsModerator(true);
      return;
    }
    try {
      const adminSnap = await getDoc(doc(db, 'admins', firebaseUser.uid));
      setIsModerator(adminSnap.exists());
    } catch {
      setIsModerator(false);
    }
  }, []);

  const refreshProfile = useCallback(async () => {
    const current = auth.currentUser;
    if (!current) return;
    const docs = await ensureUserDocuments(current);
    setProfile(docs.profile);
    setAccount(docs.account);
    await checkModeratorStatus(current, docs.account);
  }, [checkModeratorStatus]);

  useEffect(() => {
    testFirestoreConnection().then((res) => {
      if (!res.online && res.message) setConnectionError(res.message);
    });

    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      setUser(firebaseUser);
      if (firebaseUser) {
        try {
          const docs = await ensureUserDocuments(firebaseUser);
          setProfile(docs.profile);
          setAccount(docs.account);
          await checkModeratorStatus(firebaseUser, docs.account);
          await syncForUser(firebaseUser.uid);
        } catch (err) {
          console.error('Failed to initialize user session:', getFriendlyErrorMessage(err));
        }
      } else {
        setProfile(null);
        setAccount(null);
        setIsModerator(false);
        await syncForUser(null);
      }
      setAuthReady(true);
    });
    return unsubscribe;
  }, [checkModeratorStatus, syncForUser]);

  const signIn = useCallback(async () => {
    setSigningIn(true);
    try {
      const signed = await signInWithGoogle();
      const docs = await ensureUserDocuments(signed);
      setProfile(docs.profile);
      setAccount(docs.account);
      await checkModeratorStatus(signed, docs.account);
      await syncForUser(signed.uid);
    } finally {
      setSigningIn(false);
    }
  }, [checkModeratorStatus, syncForUser]);

  const signOut = useCallback(async () => {
    await signOutUser();
    setProfile(null);
    setAccount(null);
    setIsModerator(false);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        account,
        authReady,
        signingIn,
        isModerator,
        connectionError,
        signIn,
        signOut,
        refreshProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
