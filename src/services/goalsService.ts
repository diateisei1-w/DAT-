import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { db } from '../config/firebase';
import { handleFirestoreError, OperationType } from '../lib/firestoreErrors';
import type { ReadingChallenge, ReadingPreferences, UserGoalsDoc, WriterGoal } from '../types/domain';

const LOCAL_GOALS_KEY = 'vellum_goals_v1';

export const DEFAULT_READING_PREFS: ReadingPreferences = {
  preferredGenres: [],
  preferredMoods: [],
  preferredLanguages: [],
};

export const DEFAULT_READING_CHALLENGE: ReadingChallenge = {
  enabled: false,
  label: '',
  booksGoal: 12,
  chaptersGoal: 40,
  minutesGoal: 300,
};

export const DEFAULT_WRITER_GOAL: WriterGoal = {
  dailyWordTarget: 500,
  projectWordTarget: 25000,
};

export function getLocalGoals(): Omit<UserGoalsDoc, 'uid' | 'updatedAt'> {
  try {
    const raw = localStorage.getItem(LOCAL_GOALS_KEY);
    if (!raw) {
      return {
        readingPrefs: DEFAULT_READING_PREFS,
        challenge: DEFAULT_READING_CHALLENGE,
        writerGoal: DEFAULT_WRITER_GOAL,
      };
    }
    const parsed = JSON.parse(raw) as Partial<UserGoalsDoc>;
    return {
      readingPrefs: { ...DEFAULT_READING_PREFS, ...(parsed.readingPrefs ?? {}) },
      challenge: { ...DEFAULT_READING_CHALLENGE, ...(parsed.challenge ?? {}) },
      writerGoal: { ...DEFAULT_WRITER_GOAL, ...(parsed.writerGoal ?? {}) },
    };
  } catch {
    return {
      readingPrefs: DEFAULT_READING_PREFS,
      challenge: DEFAULT_READING_CHALLENGE,
      writerGoal: DEFAULT_WRITER_GOAL,
    };
  }
}

export function saveLocalGoals(next: Omit<UserGoalsDoc, 'uid' | 'updatedAt'>): void {
  try {
    localStorage.setItem(LOCAL_GOALS_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors
  }
}

export async function loadUserGoals(uid: string | null): Promise<Omit<UserGoalsDoc, 'uid' | 'updatedAt'>> {
  const local = getLocalGoals();
  if (!uid) return local;
  try {
    const snap = await getDoc(doc(db, 'users', uid, 'private', 'goals'));
    if (!snap.exists()) return local;
    const data = snap.data() as Partial<UserGoalsDoc>;
    const merged = {
      readingPrefs: { ...DEFAULT_READING_PREFS, ...(data.readingPrefs ?? {}) },
      challenge: { ...DEFAULT_READING_CHALLENGE, ...(data.challenge ?? {}) },
      writerGoal: { ...DEFAULT_WRITER_GOAL, ...(data.writerGoal ?? {}) },
    };
    saveLocalGoals(merged);
    return merged;
  } catch {
    return local;
  }
}

export async function saveUserGoals(
  uid: string | null,
  patch: Partial<Omit<UserGoalsDoc, 'uid' | 'updatedAt'>>
): Promise<Omit<UserGoalsDoc, 'uid' | 'updatedAt'>> {
  const current = await loadUserGoals(uid);
  const next = {
    readingPrefs: patch.readingPrefs ?? current.readingPrefs,
    challenge: patch.challenge ?? current.challenge,
    writerGoal: patch.writerGoal ?? current.writerGoal,
  };
  saveLocalGoals(next);
  if (!uid) return next;
  const path = `users/${uid}/private/goals`;
  try {
    await setDoc(doc(db, 'users', uid, 'private', 'goals'), {
      uid,
      readingPrefs: {
        preferredGenres: next.readingPrefs.preferredGenres.slice(0, 10),
        preferredMoods: next.readingPrefs.preferredMoods.slice(0, 8),
        preferredLanguages: next.readingPrefs.preferredLanguages.slice(0, 8),
      },
      challenge: {
        enabled: Boolean(next.challenge.enabled),
        label: next.challenge.label.trim().slice(0, 80),
        booksGoal: Math.max(1, Math.min(500, Math.round(next.challenge.booksGoal))),
        chaptersGoal: Math.max(1, Math.min(5000, Math.round(next.challenge.chaptersGoal))),
        minutesGoal: Math.max(10, Math.min(50000, Math.round(next.challenge.minutesGoal))),
      },
      writerGoal: {
        dailyWordTarget: Math.max(50, Math.min(20000, Math.round(next.writerGoal.dailyWordTarget))),
        projectWordTarget: Math.max(500, Math.min(500000, Math.round(next.writerGoal.projectWordTarget))),
      },
      updatedAt: serverTimestamp(),
    });
    return next;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function resetReadingPreferences(uid: string | null): Promise<ReadingPreferences> {
  const res = await saveUserGoals(uid, { readingPrefs: DEFAULT_READING_PREFS });
  return res.readingPrefs;
}
