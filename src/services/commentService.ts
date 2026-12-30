import {
  collection,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { db } from '../config/firebase';
import { handleFirestoreError, OperationType } from '../lib/firestoreErrors';
import { makeId } from '../lib/textUtils';
import { commentSchema } from '../lib/validation';
import type { CommentItem, PublicProfile } from '../types/domain';

export function subscribeToComments(
  storyId: string,
  chapterId: string,
  onChange: (items: CommentItem[]) => void,
  onError: (err: Error) => void
): Unsubscribe {
  const path = `stories/${storyId}/chapters/${chapterId}/comments`;
  const q = query(collection(db, path), orderBy('createdAt', 'desc'), limit(120));
  return onSnapshot(
    q,
    (snap) => {
      onChange(snap.docs.map((d) => d.data() as CommentItem));
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped as Error);
      }
    }
  );
}

export async function addComment(
  storyId: string,
  chapterId: string,
  author: PublicProfile,
  body: string,
  paragraphIndex: number,
  parentCommentId?: string
): Promise<void> {
  const parsed = commentSchema.parse({ body, paragraphIndex });
  const id = makeId('cm');
  const commentRef = doc(db, 'stories', storyId, 'chapters', chapterId, 'comments', id);
  const chapterRef = doc(db, 'stories', storyId, 'chapters', chapterId);
  const storyRef = doc(db, 'stories', storyId);

  try {
    const batch = writeBatch(db);
    batch.set(commentRef, {
      id,
      storyId,
      chapterId,
      authorId: author.uid,
      authorName: author.displayName,
      authorHandle: author.handle,
      paragraphIndex: parsed.paragraphIndex,
      parentCommentId: parentCommentId ?? '',
      body: parsed.body,
      reactionCount: 0,
      isEdited: false,
      isHidden: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.update(chapterRef, { commentCount: increment(1), updatedAt: serverTimestamp() });
    batch.update(storyRef, { commentCount: increment(1), updatedAt: serverTimestamp() });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `stories/${storyId}/chapters/${chapterId}/comments/${id}`);
  }
}

export async function toggleCommentReaction(
  storyId: string,
  chapterId: string,
  commentId: string,
  uid: string
): Promise<boolean> {
  const reactRef = doc(db, 'stories', storyId, 'chapters', chapterId, 'comments', commentId, 'reactions', uid);
  const commentRef = doc(db, 'stories', storyId, 'chapters', chapterId, 'comments', commentId);
  try {
    const existing = await getDoc(reactRef);
    const batch = writeBatch(db);
    if (existing.exists()) {
      batch.delete(reactRef);
      batch.update(commentRef, { reactionCount: increment(-1), updatedAt: serverTimestamp() });
      await batch.commit();
      return false;
    }
    batch.set(reactRef, { uid, createdAt: serverTimestamp() });
    batch.update(commentRef, { reactionCount: increment(1), updatedAt: serverTimestamp() });
    await batch.commit();
    return true;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `stories/${storyId}/chapters/${chapterId}/comments/${commentId}/reactions/${uid}`);
  }
}

export async function editComment(
  storyId: string,
  chapterId: string,
  commentId: string,
  body: string
): Promise<void> {
  const parsed = commentSchema.parse({ body, paragraphIndex: -1 });
  const path = `stories/${storyId}/chapters/${chapterId}/comments/${commentId}`;
  try {
    await updateDoc(doc(db, path), {
      body: parsed.body,
      isEdited: true,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function setCommentHidden(
  storyId: string,
  chapterId: string,
  commentId: string,
  isHidden: boolean
): Promise<void> {
  const path = `stories/${storyId}/chapters/${chapterId}/comments/${commentId}`;
  try {
    await updateDoc(doc(db, path), {
      isHidden,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function listCommentsForChapter(
  storyId: string,
  chapterId: string
): Promise<CommentItem[]> {
  const path = `stories/${storyId}/chapters/${chapterId}/comments`;
  try {
    const snap = await getDocs(query(collection(db, path), orderBy('createdAt', 'desc'), limit(60)));
    return snap.docs.map((d) => d.data() as CommentItem);
  } catch {
    return [];
  }
}

export async function deleteComment(
  storyId: string,
  chapterId: string,
  commentId: string
): Promise<void> {
  const commentRef = doc(db, 'stories', storyId, 'chapters', chapterId, 'comments', commentId);
  const chapterRef = doc(db, 'stories', storyId, 'chapters', chapterId);
  const storyRef = doc(db, 'stories', storyId);
  try {
    const batch = writeBatch(db);
    batch.delete(commentRef);
    batch.update(chapterRef, { commentCount: increment(-1), updatedAt: serverTimestamp() });
    batch.update(storyRef, { commentCount: increment(-1), updatedAt: serverTimestamp() });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `stories/${storyId}/chapters/${chapterId}/comments/${commentId}`);
  }
}
