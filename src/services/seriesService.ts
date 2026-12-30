import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db } from '../config/firebase';
import { handleFirestoreError, OperationType } from '../lib/firestoreErrors';
import { makeId } from '../lib/textUtils';
import type { StorySeries } from '../types/domain';

export async function listSeriesByAuthor(authorId: string): Promise<StorySeries[]> {
  try {
    const q = query(
      collection(db, 'series'),
      where('authorId', '==', authorId),
      orderBy('updatedAt', 'desc'),
      limit(30)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as StorySeries);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'series');
  }
}

export async function createSeries(
  authorId: string,
  title: string,
  description: string
): Promise<StorySeries> {
  const id = makeId('ser');
  const path = `series/${id}`;
  try {
    await setDoc(doc(db, path), {
      id,
      authorId,
      title: title.trim().slice(0, 100),
      description: description.trim().slice(0, 600),
      storyCount: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    const snap = await getDoc(doc(db, path));
    return snap.data() as StorySeries;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateSeries(
  seriesId: string,
  patch: { title?: string; description?: string; storyCount?: number }
): Promise<void> {
  const path = `series/${seriesId}`;
  try {
    await updateDoc(doc(db, path), {
      ...patch,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteSeries(seriesId: string): Promise<void> {
  const path = `series/${seriesId}`;
  try {
    await deleteDoc(doc(db, path));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
