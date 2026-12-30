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
  where,
  writeBatch,
} from 'firebase/firestore';
import { db } from '../config/firebase';
import { handleFirestoreError, OperationType } from '../lib/firestoreErrors';
import { makeId } from '../lib/textUtils';
import { libraryShelfSchema, readingListSchema } from '../lib/validation';
import type { LibraryEntry, LibraryShelf, ReadingList, ReadingListItem, Story } from '../types/domain';

export async function listLibraryEntries(uid: string): Promise<LibraryEntry[]> {
  const path = `users/${uid}/library`;
  try {
    const q = query(collection(db, path), orderBy('updatedAt', 'desc'), limit(80));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as LibraryEntry);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function getLibraryEntry(uid: string, storyId: string): Promise<LibraryEntry | null> {
  const path = `users/${uid}/library/${storyId}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid, 'library', storyId));
    return snap.exists() ? (snap.data() as LibraryEntry) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function upsertLibraryEntry(
  uid: string,
  story: Story,
  shelf: LibraryShelf,
  progress?: { chapterId?: string; chapterOrder?: number; scrollProgress?: number }
): Promise<void> {
  const validShelf = libraryShelfSchema.parse(shelf);
  const path = `users/${uid}/library/${story.id}`;
  try {
    const existing = await getDoc(doc(db, 'users', uid, 'library', story.id));
    if (existing.exists()) {
      await updateDoc(doc(db, 'users', uid, 'library', story.id), {
        storyTitle: story.title,
        authorName: story.authorName,
        coverUrl: story.coverUrl ?? '',
        coverTone: story.coverTone,
        shelf: validShelf,
        lastChapterId: progress?.chapterId ?? existing.data().lastChapterId ?? '',
        lastChapterOrder: progress?.chapterOrder ?? existing.data().lastChapterOrder ?? 1,
        scrollProgress: Math.min(1, Math.max(0, progress?.scrollProgress ?? existing.data().scrollProgress ?? 0)),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, 'users', uid, 'library', story.id), {
        storyId: story.id,
        uid,
        storyTitle: story.title,
        authorName: story.authorName,
        coverUrl: story.coverUrl ?? '',
        coverTone: story.coverTone,
        shelf: validShelf,
        lastChapterId: progress?.chapterId ?? '',
        lastChapterOrder: progress?.chapterOrder ?? 1,
        scrollProgress: Math.min(1, Math.max(0, progress?.scrollProgress ?? 0)),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function removeLibraryEntry(uid: string, storyId: string): Promise<void> {
  const path = `users/${uid}/library/${storyId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'library', storyId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function listReadingLists(uid: string, onlyPublic: boolean): Promise<ReadingList[]> {
  const path = `users/${uid}/readingLists`;
  try {
    const constraints = onlyPublic
      ? [where('visibility', '==', 'public'), orderBy('updatedAt', 'desc'), limit(30)]
      : [orderBy('updatedAt', 'desc'), limit(30)];
    const snap = await getDocs(query(collection(db, path), ...constraints));
    return snap.docs.map((d) => d.data() as ReadingList);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createReadingList(
  uid: string,
  input: { title: string; description: string; visibility: 'public' | 'private' }
): Promise<ReadingList> {
  const parsed = readingListSchema.parse(input);
  const id = makeId('rl');
  const path = `users/${uid}/readingLists/${id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'readingLists', id), {
      id,
      uid,
      title: parsed.title,
      description: parsed.description,
      visibility: parsed.visibility,
      storyCount: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    const snap = await getDoc(doc(db, 'users', uid, 'readingLists', id));
    return snap.data() as ReadingList;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteReadingList(uid: string, listId: string): Promise<void> {
  const path = `users/${uid}/readingLists/${listId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'readingLists', listId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function listReadingListItems(uid: string, listId: string): Promise<ReadingListItem[]> {
  const path = `users/${uid}/readingLists/${listId}/items`;
  try {
    const snap = await getDocs(query(collection(db, path), orderBy('addedAt', 'desc'), limit(50)));
    return snap.docs.map((d) => d.data() as ReadingListItem);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function addStoryToReadingList(uid: string, listId: string, story: Story): Promise<void> {
  const itemRef = doc(db, 'users', uid, 'readingLists', listId, 'items', story.id);
  const listRef = doc(db, 'users', uid, 'readingLists', listId);
  try {
    const existing = await getDoc(itemRef);
    if (existing.exists()) return;
    const batch = writeBatch(db);
    batch.set(itemRef, {
      storyId: story.id,
      storyTitle: story.title,
      authorName: story.authorName,
      coverUrl: story.coverUrl ?? '',
      coverTone: story.coverTone,
      addedAt: serverTimestamp(),
    });
    batch.update(listRef, {
      storyCount: increment(1),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}/readingLists/${listId}/items/${story.id}`);
  }
}

export async function removeStoryFromReadingList(uid: string, listId: string, storyId: string): Promise<void> {
  const itemRef = doc(db, 'users', uid, 'readingLists', listId, 'items', storyId);
  const listRef = doc(db, 'users', uid, 'readingLists', listId);
  try {
    const batch = writeBatch(db);
    batch.delete(itemRef);
    batch.update(listRef, {
      storyCount: increment(-1),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `users/${uid}/readingLists/${listId}/items/${storyId}`);
  }
}
