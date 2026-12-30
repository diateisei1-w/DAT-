import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { db } from '../config/firebase';
import { DETAILED_GENRE_TAXONOMY, type GenreCategoryId } from '../config/validationConstants';
import { handleFirestoreError, OperationType } from '../lib/firestoreErrors';
import type { Locale } from '../i18n/types';
import type { GenreDefinition } from '../types/domain';

function slugifyGenreId(raw: string): string {
  return raw
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48) || `genre-${Date.now()}`;
}

export function getGenreLabel(genre: Pick<GenreDefinition, 'nameEn' | 'nameFr' | 'nameEs'>, locale: Locale): string {
  if (locale === 'fr' && genre.nameFr) return genre.nameFr;
  if (locale === 'es' && genre.nameEs) return genre.nameEs;
  return genre.nameEn;
}

export function getDefaultGenres(): GenreDefinition[] {
  return DETAILED_GENRE_TAXONOMY.map((g) => ({ ...g }));
}

/**
 * Loads admin-managed genres from Firestore and merges seamlessly with the built-in default taxonomy
 * so Discover and Writer Studio always stay populated without requiring initial seeding.
 */
export async function listGenres(includeInactive = false): Promise<GenreDefinition[]> {
  try {
    const snap = await getDocs(query(collection(db, 'genres'), limit(120)));
    const map = new Map<string, GenreDefinition>();
    for (const def of DETAILED_GENRE_TAXONOMY) {
      map.set(def.id, { ...def });
    }
    for (const d of snap.docs) {
      const data = d.data() as GenreDefinition;
      map.set(d.id, {
        ...data,
        id: d.id,
        subgenres: Array.isArray(data.subgenres) ? data.subgenres : [],
        active: data.active !== false,
      });
    }
    const items = Array.from(map.values());
    return includeInactive ? items : items.filter((g) => g.active);
  } catch {
    return getDefaultGenres();
  }
}

export interface GenreInput {
  id?: string;
  category: GenreCategoryId;
  nameEn: string;
  nameFr: string;
  nameEs: string;
  subgenres: string[];
  active: boolean;
}

export async function upsertGenre(input: GenreInput): Promise<GenreDefinition> {
  const id = input.id?.trim() ? slugifyGenreId(input.id) : slugifyGenreId(input.nameEn);
  const cleanSubs = Array.from(
    new Set(input.subgenres.map((s) => s.trim()).filter(Boolean))
  ).slice(0, 24);
  const payload = {
    id,
    category: input.category,
    nameEn: input.nameEn.trim().slice(0, 48),
    nameFr: (input.nameFr.trim() || input.nameEn.trim()).slice(0, 48),
    nameEs: (input.nameEs.trim() || input.nameEn.trim()).slice(0, 48),
    subgenres: cleanSubs,
    active: Boolean(input.active),
    updatedAt: serverTimestamp(),
  };
  try {
    await setDoc(doc(db, 'genres', id), payload);
    return {
      ...payload,
      updatedAt: null,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `genres/${id}`);
  }
}

export async function toggleGenreActive(id: string, active: boolean): Promise<void> {
  try {
    await updateDoc(doc(db, 'genres', id), {
      active,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `genres/${id}`);
  }
}

export async function deleteGenre(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'genres', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `genres/${id}`);
  }
}

export async function seedDefaultGenresToFirestore(): Promise<void> {
  try {
    const batch = writeBatch(db);
    for (const g of DETAILED_GENRE_TAXONOMY) {
      batch.set(
        doc(db, 'genres', g.id),
        {
          id: g.id,
          category: g.category,
          nameEn: g.nameEn,
          nameFr: g.nameFr,
          nameEs: g.nameEs,
          subgenres: g.subgenres,
          active: true,
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'genres');
  }
}
