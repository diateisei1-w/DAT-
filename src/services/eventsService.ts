import {
  collection,
  deleteDoc,
  doc,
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
import type { EventCategory, EventEntry, EventStatus, LiteraryEvent } from '../types/domain';

export async function listLiteraryEvents(): Promise<LiteraryEvent[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'events'), orderBy('createdAt', 'desc'), limit(40))
    );
    return snap.docs.map((d) => d.data() as LiteraryEvent);
  } catch {
    return [];
  }
}

export async function createLiteraryEvent(
  organizerId: string,
  input: {
    titleEn: string;
    titleFr: string;
    titleEs: string;
    descriptionEn: string;
    descriptionFr: string;
    descriptionEs: string;
    category: EventCategory;
    status: EventStatus;
    rulesSummary: string;
    startDate: string;
    endDate: string;
    prizeNote?: string;
    featured?: boolean;
  }
): Promise<LiteraryEvent> {
  const id = makeId('ev');
  const payload = {
    id,
    organizerId,
    titleEn: input.titleEn.trim().slice(0, 120),
    titleFr: (input.titleFr.trim() || input.titleEn.trim()).slice(0, 120),
    titleEs: (input.titleEs.trim() || input.titleEn.trim()).slice(0, 120),
    descriptionEn: input.descriptionEn.trim().slice(0, 800),
    descriptionFr: (input.descriptionFr.trim() || input.descriptionEn.trim()).slice(0, 800),
    descriptionEs: (input.descriptionEs.trim() || input.descriptionEn.trim()).slice(0, 800),
    category: input.category,
    status: input.status,
    rulesSummary: input.rulesSummary.trim().slice(0, 1000),
    startDate: input.startDate.trim().slice(0, 20),
    endDate: input.endDate.trim().slice(0, 20),
    prizeNote: (input.prizeNote ?? '').trim().slice(0, 200),
    entryCount: 0,
    featured: Boolean(input.featured),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  try {
    await setDoc(doc(db, 'events', id), payload);
    return { ...payload, createdAt: null, updatedAt: null };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `events/${id}`);
  }
}

export async function updateEventStatus(
  eventId: string,
  status: EventStatus
): Promise<void> {
  try {
    await updateDoc(doc(db, 'events', eventId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `events/${eventId}`);
  }
}

export async function deleteLiteraryEvent(eventId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'events', eventId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `events/${eventId}`);
  }
}

export async function listEventEntries(eventId: string): Promise<EventEntry[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'events', eventId, 'entries'), orderBy('createdAt', 'desc'), limit(60))
    );
    return snap.docs.map((d) => d.data() as EventEntry);
  } catch {
    return [];
  }
}

export async function submitEventEntry(params: {
  eventId: string;
  authorId: string;
  authorName: string;
  storyId: string;
  storyTitle: string;
  note: string;
}): Promise<EventEntry> {
  const id = `${params.authorId}_${params.storyId}`.slice(0, 120);
  const payload = {
    id,
    eventId: params.eventId,
    authorId: params.authorId,
    authorName: params.authorName.trim().slice(0, 60),
    storyId: params.storyId,
    storyTitle: params.storyTitle.trim().slice(0, 120),
    note: params.note.trim().slice(0, 400),
    status: 'submitted' as const,
    createdAt: serverTimestamp(),
  };
  try {
    await setDoc(doc(db, 'events', params.eventId, 'entries', id), payload);
    await updateDoc(doc(db, 'events', params.eventId), {
      entryCount: increment(1),
      updatedAt: serverTimestamp(),
    });
    return { ...payload, createdAt: null };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `events/${params.eventId}/entries/${id}`);
  }
}
