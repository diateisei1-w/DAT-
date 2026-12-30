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
  where,
  writeBatch,
} from 'firebase/firestore';
import { db } from '../config/firebase';
import { handleFirestoreError, OperationType } from '../lib/firestoreErrors';
import { makeId } from '../lib/textUtils';
import type { ClubPost, PublicProfile, ReadingClub } from '../types/domain';

export async function listClubs(search = ''): Promise<ReadingClub[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'clubs'), where('visibility', '==', 'public'), limit(60))
    );
    let items = snap.docs
      .map((d) => d.data() as ReadingClub)
      .sort((a, b) => (b.updatedAt?.toMillis?.() ?? 0) - (a.updatedAt?.toMillis?.() ?? 0));
    const term = search.trim().toLowerCase();
    if (term) {
      items = items.filter(
        (c) =>
          c.name.toLowerCase().includes(term) ||
          c.description.toLowerCase().includes(term) ||
          c.genre.toLowerCase().includes(term)
      );
    }
    return items.slice(0, 40);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'clubs');
  }
}

export async function createClub(
  owner: PublicProfile,
  input: {
    name: string;
    description: string;
    category: ReadingClub['category'];
    genre: string;
    visibility: 'public' | 'private';
  }
): Promise<ReadingClub> {
  const id = makeId('club');
  const clubRef = doc(db, 'clubs', id);
  const memberRef = doc(db, 'clubs', id, 'members', owner.uid);
  try {
    const batch = writeBatch(db);
    batch.set(clubRef, {
      id,
      ownerId: owner.uid,
      ownerName: owner.displayName,
      name: input.name.trim().slice(0, 80),
      description: input.description.trim().slice(0, 600),
      category: input.category,
      genre: input.genre.slice(0, 40),
      visibility: input.visibility,
      memberCount: 1,
      postCount: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(memberRef, {
      uid: owner.uid,
      joinedAt: serverTimestamp(),
    });
    await batch.commit();
    const snap = await getDoc(clubRef);
    return snap.data() as ReadingClub;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `clubs/${id}`);
  }
}

export async function isClubMember(clubId: string, uid: string): Promise<boolean> {
  try {
    const snap = await getDoc(doc(db, 'clubs', clubId, 'members', uid));
    return snap.exists();
  } catch {
    return false;
  }
}

export async function toggleClubMembership(
  clubId: string,
  uid: string,
  currentlyMember: boolean
): Promise<boolean> {
  const clubRef = doc(db, 'clubs', clubId);
  const memberRef = doc(db, 'clubs', clubId, 'members', uid);
  try {
    const batch = writeBatch(db);
    if (currentlyMember) {
      batch.delete(memberRef);
      batch.update(clubRef, { memberCount: increment(-1), updatedAt: serverTimestamp() });
      await batch.commit();
      return false;
    }
    batch.set(memberRef, { uid, joinedAt: serverTimestamp() });
    batch.update(clubRef, { memberCount: increment(1), updatedAt: serverTimestamp() });
    await batch.commit();
    return true;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `clubs/${clubId}/members/${uid}`);
  }
}

export async function listClubPosts(clubId: string): Promise<ClubPost[]> {
  const path = `clubs/${clubId}/posts`;
  try {
    const snap = await getDocs(query(collection(db, path), orderBy('createdAt', 'desc'), limit(40)));
    return snap.docs.map((d) => d.data() as ClubPost);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createClubPost(
  clubId: string,
  author: PublicProfile,
  title: string,
  body: string
): Promise<ClubPost> {
  const id = makeId('cp');
  const postRef = doc(db, 'clubs', clubId, 'posts', id);
  const clubRef = doc(db, 'clubs', clubId);
  try {
    const batch = writeBatch(db);
    batch.set(postRef, {
      id,
      clubId,
      authorId: author.uid,
      authorName: author.displayName,
      authorHandle: author.handle,
      title: title.trim().slice(0, 120),
      body: body.trim().slice(0, 3000),
      createdAt: serverTimestamp(),
    });
    batch.update(clubRef, { postCount: increment(1), updatedAt: serverTimestamp() });
    await batch.commit();
    const snap = await getDoc(postRef);
    return snap.data() as ClubPost;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `clubs/${clubId}/posts/${id}`);
  }
}

export async function deleteClubPost(clubId: string, postId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'clubs', clubId, 'posts', postId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `clubs/${clubId}/posts/${postId}`);
  }
}
