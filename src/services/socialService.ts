import {
  collection,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  query,
  serverTimestamp,
  writeBatch,
} from 'firebase/firestore';
import { db } from '../config/firebase';
import { handleFirestoreError, OperationType } from '../lib/firestoreErrors';
import type { FollowEdge, PublicProfile } from '../types/domain';

export async function isFollowing(followerId: string, targetId: string): Promise<boolean> {
  const path = `users/${followerId}/following/${targetId}`;
  try {
    const snap = await getDoc(doc(db, 'users', followerId, 'following', targetId));
    return snap.exists();
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function listFollowing(uid: string): Promise<FollowEdge[]> {
  const path = `users/${uid}/following`;
  try {
    const snap = await getDocs(query(collection(db, path), limit(60)));
    return snap.docs.map((d) => d.data() as FollowEdge);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function toggleFollow(
  followerId: string,
  target: PublicProfile,
  currentlyFollowing: boolean
): Promise<boolean> {
  const edgeRef = doc(db, 'users', followerId, 'following', target.uid);
  const targetRef = doc(db, 'users', target.uid);
  const followerRef = doc(db, 'users', followerId);

  try {
    const batch = writeBatch(db);
    if (currentlyFollowing) {
      batch.delete(edgeRef);
      batch.update(targetRef, { followerCount: increment(-1), updatedAt: serverTimestamp() });
      batch.update(followerRef, { followingCount: increment(-1), updatedAt: serverTimestamp() });
      await batch.commit();
      return false;
    } else {
      batch.set(edgeRef, {
        followerId,
        targetId: target.uid,
        targetName: target.displayName,
        targetHandle: target.handle,
        notifyOnPublish: true,
        createdAt: serverTimestamp(),
      });
      batch.update(targetRef, { followerCount: increment(1), updatedAt: serverTimestamp() });
      batch.update(followerRef, { followingCount: increment(1), updatedAt: serverTimestamp() });
      await batch.commit();
      return true;
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${followerId}/following/${target.uid}`);
  }
}

export async function hasVotedChapter(storyId: string, chapterId: string, uid: string): Promise<boolean> {
  const path = `stories/${storyId}/chapters/${chapterId}/votes/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'stories', storyId, 'chapters', chapterId, 'votes', uid));
    return snap.exists();
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function toggleChapterVote(
  storyId: string,
  chapterId: string,
  uid: string,
  currentlyVoted: boolean
): Promise<boolean> {
  const voteRef = doc(db, 'stories', storyId, 'chapters', chapterId, 'votes', uid);
  const chapterRef = doc(db, 'stories', storyId, 'chapters', chapterId);
  const storyRef = doc(db, 'stories', storyId);

  try {
    const batch = writeBatch(db);
    if (currentlyVoted) {
      batch.delete(voteRef);
      batch.update(chapterRef, { voteCount: increment(-1), updatedAt: serverTimestamp() });
      batch.update(storyRef, { voteCount: increment(-1), updatedAt: serverTimestamp() });
      await batch.commit();
      return false;
    } else {
      batch.set(voteRef, {
        uid,
        storyId,
        chapterId,
        createdAt: serverTimestamp(),
      });
      batch.update(chapterRef, { voteCount: increment(1), updatedAt: serverTimestamp() });
      batch.update(storyRef, { voteCount: increment(1), updatedAt: serverTimestamp() });
      await batch.commit();
      return true;
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `stories/${storyId}/chapters/${chapterId}/votes/${uid}`);
  }
}
