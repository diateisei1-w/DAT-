import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { db } from '../config/firebase';
import { handleFirestoreError, OperationType } from '../lib/firestoreErrors';
import { makeId } from '../lib/textUtils';
import type {
  AnnotationItem,
  BookmarkItem,
  Chapter,
  ReadingHistoryEntry,
  Story,
  StoryFollowItem,
} from '../types/domain';

const OFFLINE_CACHE_KEY = 'vellum_offline_chapters_v1';

export interface OfflineChapterEntry {
  storyId: string;
  storyTitle: string;
  authorName: string;
  chapterId: string;
  chapterTitle: string;
  chapterOrder: number;
  contentMarkdown: string;
  authorNote: string;
  savedAt: number;
}

export function getOfflineChapters(): OfflineChapterEntry[] {
  try {
    const raw = localStorage.getItem(OFFLINE_CACHE_KEY);
    return raw ? (JSON.parse(raw) as OfflineChapterEntry[]) : [];
  } catch {
    return [];
  }
}

export function getOfflineChapter(storyId: string, chapterId: string): OfflineChapterEntry | null {
  return getOfflineChapters().find((c) => c.storyId === storyId && c.chapterId === chapterId) ?? null;
}

export function saveChapterOffline(story: Story, chapter: Chapter): void {
  const list = getOfflineChapters().filter(
    (c) => !(c.storyId === story.id && c.chapterId === chapter.id)
  );
  list.unshift({
    storyId: story.id,
    storyTitle: story.title,
    authorName: story.authorName,
    chapterId: chapter.id,
    chapterTitle: chapter.title,
    chapterOrder: chapter.order,
    contentMarkdown: chapter.contentMarkdown,
    authorNote: chapter.authorNote,
    savedAt: Date.now(),
  });
  localStorage.setItem(OFFLINE_CACHE_KEY, JSON.stringify(list.slice(0, 40)));
}

export function removeOfflineChapter(storyId: string, chapterId: string): void {
  const list = getOfflineChapters().filter(
    (c) => !(c.storyId === storyId && c.chapterId === chapterId)
  );
  localStorage.setItem(OFFLINE_CACHE_KEY, JSON.stringify(list));
}

export function clearOfflineChapters(): void {
  localStorage.removeItem(OFFLINE_CACHE_KEY);
}

// Bookmarks
export async function listBookmarks(uid: string): Promise<BookmarkItem[]> {
  const path = `users/${uid}/bookmarks`;
  try {
    const snap = await getDocs(query(collection(db, path), orderBy('createdAt', 'desc'), limit(80)));
    return snap.docs.map((d) => d.data() as BookmarkItem);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function addBookmark(
  uid: string,
  payload: Omit<BookmarkItem, 'id' | 'uid' | 'createdAt'>
): Promise<BookmarkItem> {
  const id = makeId('bm');
  const path = `users/${uid}/bookmarks/${id}`;
  try {
    await setDoc(doc(db, path), {
      id,
      uid,
      storyId: payload.storyId,
      storyTitle: payload.storyTitle.slice(0, 120),
      chapterId: payload.chapterId,
      chapterTitle: payload.chapterTitle.slice(0, 120),
      chapterOrder: payload.chapterOrder,
      paragraphIndex: payload.paragraphIndex,
      excerpt: payload.excerpt.slice(0, 600),
      note: payload.note.slice(0, 1000),
      createdAt: serverTimestamp(),
    });
    const snap = await getDoc(doc(db, path));
    return snap.data() as BookmarkItem;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteBookmark(uid: string, bookmarkId: string): Promise<void> {
  const path = `users/${uid}/bookmarks/${bookmarkId}`;
  try {
    await deleteDoc(doc(db, path));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// Highlights & Private Annotations
export async function listAnnotations(uid: string): Promise<AnnotationItem[]> {
  const path = `users/${uid}/annotations`;
  try {
    const snap = await getDocs(query(collection(db, path), orderBy('createdAt', 'desc'), limit(100)));
    return snap.docs.map((d) => d.data() as AnnotationItem);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function addAnnotation(
  uid: string,
  payload: Omit<AnnotationItem, 'id' | 'uid' | 'createdAt'>
): Promise<AnnotationItem> {
  const id = makeId('an');
  const path = `users/${uid}/annotations/${id}`;
  try {
    await setDoc(doc(db, path), {
      id,
      uid,
      storyId: payload.storyId,
      storyTitle: payload.storyTitle.slice(0, 120),
      chapterId: payload.chapterId,
      chapterTitle: payload.chapterTitle.slice(0, 120),
      paragraphIndex: payload.paragraphIndex,
      highlightedText: payload.highlightedText.slice(0, 1000),
      note: payload.note.slice(0, 1500),
      color: payload.color,
      createdAt: serverTimestamp(),
    });
    const snap = await getDoc(doc(db, path));
    return snap.data() as AnnotationItem;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteAnnotation(uid: string, annotationId: string): Promise<void> {
  const path = `users/${uid}/annotations/${annotationId}`;
  try {
    await deleteDoc(doc(db, path));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// Story Following (for chapter update notifications)
export async function isFollowingStory(uid: string, storyId: string): Promise<boolean> {
  const path = `users/${uid}/storyFollows/${storyId}`;
  try {
    const snap = await getDoc(doc(db, path));
    return snap.exists();
  } catch {
    return false;
  }
}

export async function listFollowedStories(uid: string): Promise<StoryFollowItem[]> {
  const path = `users/${uid}/storyFollows`;
  try {
    const snap = await getDocs(query(collection(db, path), orderBy('createdAt', 'desc'), limit(60)));
    return snap.docs.map((d) => d.data() as StoryFollowItem);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function toggleFollowStory(
  uid: string,
  story: Story,
  currentlyFollowing: boolean
): Promise<boolean> {
  const path = `users/${uid}/storyFollows/${story.id}`;
  try {
    if (currentlyFollowing) {
      await deleteDoc(doc(db, path));
      return false;
    }
    await setDoc(doc(db, path), {
      storyId: story.id,
      uid,
      storyTitle: story.title,
      authorName: story.authorName,
      coverUrl: story.coverUrl ?? '',
      coverTone: story.coverTone,
      notifyOnChapter: true,
      createdAt: serverTimestamp(),
    });
    return true;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

// Reading History & Reading Stats
export async function listReadingHistory(uid: string): Promise<ReadingHistoryEntry[]> {
  const path = `users/${uid}/readingHistory`;
  try {
    const snap = await getDocs(query(collection(db, path), orderBy('viewedAt', 'desc'), limit(50)));
    return snap.docs.map((d) => d.data() as ReadingHistoryEntry);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function recordReadingHistory(
  uid: string,
  story: Story,
  chapter: Chapter,
  minutesDelta = 0
): Promise<void> {
  const path = `users/${uid}/readingHistory/${story.id}`;
  try {
    await setDoc(
      doc(db, path),
      {
        storyId: story.id,
        uid,
        storyTitle: story.title,
        authorName: story.authorName,
        coverUrl: story.coverUrl ?? '',
        coverTone: story.coverTone,
        lastChapterId: chapter.id,
        lastChapterTitle: chapter.title,
        lastChapterOrder: chapter.order,
        minutesSpent: increment(minutesDelta),
        viewedAt: serverTimestamp(),
      },
      { merge: true }
    );
    if (minutesDelta > 0) {
      await updateDoc(doc(db, 'users', uid, 'private', 'account'), {
        readingMinutesTotal: increment(minutesDelta),
        updatedAt: serverTimestamp(),
      });
    }
  } catch {
    // Non-critical history tracking should not break reading flow
  }
}

export async function recordChapterRead(storyId: string, chapterId: string, uid?: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'stories', storyId, 'chapters', chapterId), {
      readCount: increment(1),
      updatedAt: serverTimestamp(),
    });
    if (uid) {
      await updateDoc(doc(db, 'users', uid, 'private', 'account'), {
        chaptersReadTotal: increment(1),
        updatedAt: serverTimestamp(),
      });
    }
  } catch {
    // Best-effort read count increment
  }
}
