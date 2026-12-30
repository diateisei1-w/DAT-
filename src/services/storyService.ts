import {
  collection,
  deleteDoc,
  doc,
  documentId,
  getDoc,
  getDocs,
  increment,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  startAfter,
  updateDoc,
  where,
  type QueryConstraint,
  type QueryDocumentSnapshot,
} from 'firebase/firestore';
import { db } from '../config/firebase';
import { handleFirestoreError, OperationType } from '../lib/firestoreErrors';
import { buildSearchTokens, makeId, parseTags } from '../lib/textUtils';
import type {
  LicenseId,
  PublicProfile,
  Story,
  StoryFormat,
  StoryRating,
  StorySortMode,
  StoryStatus,
  StoryVisibility,
} from '../types/domain';

export interface StoryFormInput {
  title: string;
  synopsis: string;
  format: StoryFormat;
  fandom: string;
  primaryGenre: string;
  subgenre?: string;
  genres?: string[];
  subgenres?: string[];
  themes?: string[];
  moods?: string[];
  tagsInput: string;
  language: string;
  rating: StoryRating;
  contentWarnings?: string[];
  license?: LicenseId;
  rightsDeclaration?: string;
  firstPublishedAt?: string;
  publishingTermsAcceptedAt?: string;
  dedication?: string;
  acknowledgments?: string;
  seriesId?: string;
  seriesOrder?: number;
  scheduledFor?: string;
  status: Exclude<StoryStatus, 'removed'>;
  visibility: StoryVisibility;
  coverUrl: string;
  coverTone: string;
}

export interface StoryQueryOptions {
  format?: StoryFormat | 'all';
  genre?: string;
  subgenre?: string;
  mood?: string;
  theme?: string;
  language?: string;
  sort?: StorySortMode;
  searchTerm?: string;
  pageSize?: number;
  cursor?: QueryDocumentSnapshot | null;
}

export async function createStory(author: PublicProfile, input: StoryFormInput): Promise<Story> {
  const id = makeId('st');
  const tags = parseTags(input.tagsInput);
  const searchTokens = buildSearchTokens({
    title: input.title,
    authorName: author.penName || author.displayName,
    primaryGenre: input.primaryGenre,
    fandom: input.fandom || input.subgenre,
    tags,
  });

  const payload = {
    id,
    authorId: author.uid,
    authorName: (author.penName || author.displayName).slice(0, 60),
    authorHandle: author.handle,
    title: input.title.trim().slice(0, 120),
    synopsis: input.synopsis.trim().slice(0, 2000),
    format: input.format,
    fandom: input.fandom.trim().slice(0, 80),
    primaryGenre: input.primaryGenre.trim().slice(0, 40),
    subgenre: (input.subgenre ?? '').trim().slice(0, 40),
    genres: Array.from(new Set([input.primaryGenre.trim(), ...(input.genres ?? [])].filter(Boolean))).slice(0, 5),
    subgenres: Array.from(new Set([...(input.subgenre ? [input.subgenre.trim()] : []), ...(input.subgenres ?? [])].filter(Boolean))).slice(0, 6),
    themes: Array.from(new Set((input.themes ?? []).map((x) => x.trim()).filter(Boolean))).slice(0, 6),
    moods: Array.from(new Set((input.moods ?? []).map((x) => x.trim()).filter(Boolean))).slice(0, 5),
    tags,
    searchTokens,
    language: (input.language || 'en').slice(0, 12),
    rating: input.rating,
    contentWarnings: (input.contentWarnings ?? []).slice(0, 6),
    license: input.license ?? 'all_rights_reserved',
    rightsDeclaration: (input.rightsDeclaration ?? '').trim().slice(0, 600),
    firstPublishedAt: input.visibility === 'public' ? (input.firstPublishedAt || new Date().toISOString()) : (input.firstPublishedAt ?? ''),
    publishingTermsAcceptedAt: input.publishingTermsAcceptedAt ?? '',
    dedication: (input.dedication ?? '').trim().slice(0, 400),
    acknowledgments: (input.acknowledgments ?? '').trim().slice(0, 800),
    seriesId: input.seriesId ?? '',
    seriesOrder: Math.max(0, input.seriesOrder ?? 0),
    scheduledFor: input.scheduledFor ?? '',
    editorsPick: false,
    featured: false,
    status: input.status,
    visibility: input.visibility,
    coverUrl: input.coverUrl.trim().slice(0, 500),
    coverTone: input.coverTone.trim().slice(0, 32),
    chapterCount: 0,
    wordCount: 0,
    readCount: 0,
    voteCount: 0,
    commentCount: 0,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  const path = `stories/${id}`;
  try {
    await setDoc(doc(db, 'stories', id), payload);
    const snap = await getDoc(doc(db, 'stories', id));
    return snap.data() as Story;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateStory(storyId: string, authorName: string, input: StoryFormInput): Promise<void> {
  const tags = parseTags(input.tagsInput);
  const searchTokens = buildSearchTokens({
    title: input.title,
    authorName,
    primaryGenre: input.primaryGenre,
    fandom: input.fandom || input.subgenre,
    tags,
  });

  const path = `stories/${storyId}`;
  try {
    await updateDoc(doc(db, 'stories', storyId), {
      title: input.title.trim().slice(0, 120),
      synopsis: input.synopsis.trim().slice(0, 2000),
      format: input.format,
      fandom: input.fandom.trim().slice(0, 80),
      primaryGenre: input.primaryGenre.trim().slice(0, 40),
      subgenre: (input.subgenre ?? '').trim().slice(0, 40),
      genres: Array.from(new Set([input.primaryGenre.trim(), ...(input.genres ?? [])].filter(Boolean))).slice(0, 5),
      subgenres: Array.from(new Set([...(input.subgenre ? [input.subgenre.trim()] : []), ...(input.subgenres ?? [])].filter(Boolean))).slice(0, 6),
      themes: Array.from(new Set((input.themes ?? []).map((x) => x.trim()).filter(Boolean))).slice(0, 6),
      moods: Array.from(new Set((input.moods ?? []).map((x) => x.trim()).filter(Boolean))).slice(0, 5),
      tags,
      searchTokens,
      language: (input.language || 'en').slice(0, 12),
      rating: input.rating,
      contentWarnings: (input.contentWarnings ?? []).slice(0, 6),
      license: input.license ?? 'all_rights_reserved',
      rightsDeclaration: (input.rightsDeclaration ?? '').trim().slice(0, 600),
      ...(input.firstPublishedAt || input.visibility === 'public'
        ? {
            firstPublishedAt:
              input.firstPublishedAt || new Date().toISOString(),
          }
        : {}),
      ...(input.publishingTermsAcceptedAt
        ? { publishingTermsAcceptedAt: input.publishingTermsAcceptedAt }
        : {}),
      dedication: (input.dedication ?? '').trim().slice(0, 400),
      acknowledgments: (input.acknowledgments ?? '').trim().slice(0, 800),
      seriesId: input.seriesId ?? '',
      seriesOrder: Math.max(0, input.seriesOrder ?? 0),
      scheduledFor: input.scheduledFor ?? '',
      status: input.status,
      visibility: input.visibility,
      coverUrl: input.coverUrl.trim().slice(0, 500),
      coverTone: input.coverTone.trim().slice(0, 32),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteStory(storyId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'stories', storyId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `stories/${storyId}`);
  }
}

export async function getStory(storyId: string): Promise<Story | null> {
  try {
    const snap = await getDoc(doc(db, 'stories', storyId));
    return snap.exists() ? (snap.data() as Story) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `stories/${storyId}`);
  }
}

export async function listPublicStories(options: StoryQueryOptions = {}): Promise<{
  items: Story[];
  lastDoc: QueryDocumentSnapshot | null;
  hasMore: boolean;
}> {
  const pageSize = Math.min(options.pageSize ?? 12, 30);
  const constraints: QueryConstraint[] = [where('visibility', '==', 'public')];

  const cleanSearch = options.searchTerm?.trim().toLowerCase().replace(/[^a-z0-9\s]/g, '').split(/\s+/)[0] ?? '';
  if (cleanSearch.length >= 2) {
    constraints.push(where('searchTokens', 'array-contains', cleanSearch.slice(0, 24)));
  } else if (options.format && options.format !== 'all') {
    constraints.push(where('format', '==', options.format));
  } else if (options.genre && options.genre !== 'All') {
    constraints.push(where('primaryGenre', '==', options.genre));
  }

  constraints.push(orderBy('updatedAt', 'desc'), orderBy(documentId(), 'desc'));
  if (options.cursor) {
    constraints.push(startAfter(options.cursor));
  }
  constraints.push(limit(pageSize + 1));

  try {
    const snap = await getDocs(query(collection(db, 'stories'), ...constraints));
    const docs = snap.docs;
    const hasMore = docs.length > pageSize;
    const slice = hasMore ? docs.slice(0, pageSize) : docs;
    let items = slice
      .map((d) => d.data() as Story)
      .filter(
        (s) =>
          s.status !== 'removed' &&
          s.moderationState !== 'removed' &&
          s.moderationState !== 'temporarily_hidden'
      );

    if (options.format && options.format !== 'all') {
      items = items.filter((s) => s.format === options.format);
    }
    if (options.genre && options.genre !== 'All') {
      items = items.filter(
        (s) => s.primaryGenre === options.genre || (s.genres ?? []).includes(options.genre!)
      );
    }
    if (options.subgenre && options.subgenre !== 'All') {
      items = items.filter(
        (s) => (s.subgenre ?? '') === options.subgenre || (s.subgenres ?? []).includes(options.subgenre!)
      );
    }
    if (options.mood && options.mood !== 'All') {
      items = items.filter((s) => (s.moods ?? []).includes(options.mood!));
    }
    if (options.theme && options.theme !== 'All') {
      items = items.filter((s) => (s.themes ?? []).includes(options.theme!));
    }
    if (options.language && options.language !== 'All') {
      items = items.filter((s) => (s.language || 'en') === options.language);
    }

    if (options.sort === 'popular') {
      items = [...items].sort((a, b) => b.readCount - a.readCount);
    } else if (options.sort === 'most_loved') {
      items = [...items].sort((a, b) => b.voteCount - a.voteCount);
    } else if (options.sort === 'completed') {
      items = items.filter((s) => s.status === 'completed');
    } else if (options.sort === 'hidden_gems') {
      items = [...items].sort((a, b) => (b.voteCount / Math.max(1, b.readCount)) - (a.voteCount / Math.max(1, a.readCount)));
    }

    return {
      items,
      lastDoc: slice.length > 0 ? slice[slice.length - 1] : null,
      hasMore,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'stories');
  }
}

export async function listStoriesByAuthor(authorId: string, onlyPublic: boolean): Promise<Story[]> {
  try {
    const constraints: QueryConstraint[] = [where('authorId', '==', authorId)];
    if (onlyPublic) constraints.push(where('visibility', '==', 'public'));
    constraints.push(orderBy('updatedAt', 'desc'), limit(40));
    const snap = await getDocs(query(collection(db, 'stories'), ...constraints));
    return snap.docs.map((d) => d.data() as Story);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'stories');
  }
}

export async function recordStoryRead(storyId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'stories', storyId), {
      readCount: increment(1),
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Non-critical analytics
  }
}
