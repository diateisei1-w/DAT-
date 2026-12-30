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
import { countWords, estimateReadMinutes, makeId } from '../lib/textUtils';
import { chapterFormSchema } from '../lib/validation';
import type { Chapter, ChapterStatus } from '../types/domain';

export interface ChapterFormInput {
  title: string;
  contentMarkdown: string;
  authorNote: string;
  order: number;
  status: ChapterStatus;
}

export async function listChapters(storyId: string, includeDrafts: boolean): Promise<Chapter[]> {
  const path = `stories/${storyId}/chapters`;
  try {
    const constraints = includeDrafts
      ? [orderBy('order', 'asc'), limit(100)]
      : [where('status', '==', 'published'), orderBy('order', 'asc'), limit(100)];
    const snap = await getDocs(query(collection(db, path), ...constraints));
    return snap.docs.map((d) => d.data() as Chapter);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function getChapter(storyId: string, chapterId: string): Promise<Chapter | null> {
  const path = `stories/${storyId}/chapters/${chapterId}`;
  try {
    const snap = await getDoc(doc(db, 'stories', storyId, 'chapters', chapterId));
    return snap.exists() ? (snap.data() as Chapter) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

async function recalculateStoryTotals(storyId: string): Promise<void> {
  const path = `stories/${storyId}/chapters`;
  const snap = await getDocs(query(collection(db, path), where('status', '==', 'published')));
  const published = snap.docs.map((d) => d.data() as Chapter);
  const totalWords = published.reduce((acc, c) => acc + (c.wordCount || 0), 0);
  await updateDoc(doc(db, 'stories', storyId), {
    chapterCount: published.length,
    wordCount: totalWords,
    updatedAt: serverTimestamp(),
  });
}

export async function createChapter(
  storyId: string,
  authorId: string,
  input: ChapterFormInput
): Promise<Chapter> {
  const parsed = chapterFormSchema.parse(input);
  const id = makeId('ch');
  const wordCount = countWords(parsed.contentMarkdown);
  const readMinutes = estimateReadMinutes(wordCount);
  const path = `stories/${storyId}/chapters/${id}`;

  try {
    await setDoc(doc(db, 'stories', storyId, 'chapters', id), {
      id,
      storyId,
      authorId,
      order: parsed.order,
      title: parsed.title,
      contentMarkdown: parsed.contentMarkdown,
      authorNote: parsed.authorNote,
      wordCount,
      readMinutes,
      status: parsed.status,
      voteCount: 0,
      commentCount: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await recalculateStoryTotals(storyId);
    const snap = await getDoc(doc(db, 'stories', storyId, 'chapters', id));
    return snap.data() as Chapter;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateChapter(
  storyId: string,
  chapterId: string,
  input: ChapterFormInput
): Promise<{ wordCount: number; readMinutes: number }> {
  const parsed = chapterFormSchema.parse(input);
  const wordCount = countWords(parsed.contentMarkdown);
  const readMinutes = estimateReadMinutes(wordCount);
  const path = `stories/${storyId}/chapters/${chapterId}`;

  try {
    await updateDoc(doc(db, 'stories', storyId, 'chapters', chapterId), {
      order: parsed.order,
      title: parsed.title,
      contentMarkdown: parsed.contentMarkdown,
      authorNote: parsed.authorNote,
      wordCount,
      readMinutes,
      status: parsed.status,
      updatedAt: serverTimestamp(),
    });
    await recalculateStoryTotals(storyId);
    return { wordCount, readMinutes };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteChapter(storyId: string, chapterId: string): Promise<void> {
  const path = `stories/${storyId}/chapters/${chapterId}`;
  try {
    await deleteDoc(doc(db, 'stories', storyId, 'chapters', chapterId));
    await recalculateStoryTotals(storyId);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
