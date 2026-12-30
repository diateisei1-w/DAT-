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
  writeBatch,
} from 'firebase/firestore';
import { db } from '../config/firebase';
import { handleFirestoreError, OperationType } from '../lib/firestoreErrors';
import { countWords, makeId } from '../lib/textUtils';
import type { Chapter, ChapterVersion } from '../types/domain';

export async function listChapterVersions(
  storyId: string,
  chapterId: string
): Promise<ChapterVersion[]> {
  const path = `stories/${storyId}/chapters/${chapterId}/versions`;
  try {
    const snap = await getDocs(query(collection(db, path), orderBy('createdAt', 'desc'), limit(20)));
    return snap.docs.map((d) => d.data() as ChapterVersion);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveChapterVersion(params: {
  storyId: string;
  chapterId: string;
  authorId: string;
  title: string;
  contentMarkdown: string;
  label?: string;
}): Promise<ChapterVersion> {
  const id = makeId('ver');
  const path = `stories/${params.storyId}/chapters/${params.chapterId}/versions/${id}`;
  try {
    await setDoc(doc(db, path), {
      id,
      chapterId: params.chapterId,
      storyId: params.storyId,
      authorId: params.authorId,
      title: params.title.slice(0, 120),
      contentMarkdown: params.contentMarkdown.slice(0, 120000),
      wordCount: countWords(params.contentMarkdown),
      label: (params.label || 'Manual snapshot').slice(0, 80),
      createdAt: serverTimestamp(),
    });
    const snap = await getDoc(doc(db, path));
    return snap.data() as ChapterVersion;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteChapterVersion(
  storyId: string,
  chapterId: string,
  versionId: string
): Promise<void> {
  const path = `stories/${storyId}/chapters/${chapterId}/versions/${versionId}`;
  try {
    await deleteDoc(doc(db, path));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function reorderChapters(storyId: string, ordered: Chapter[]): Promise<void> {
  try {
    const batch = writeBatch(db);
    ordered.forEach((ch, idx) => {
      batch.update(doc(db, 'stories', storyId, 'chapters', ch.id), {
        order: idx + 1,
        updatedAt: serverTimestamp(),
      });
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `stories/${storyId}/chapters`);
  }
}
