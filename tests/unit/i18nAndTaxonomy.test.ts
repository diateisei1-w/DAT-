import { describe, expect, it } from 'vitest';
import { en } from '../../src/i18n/en';
import { fr } from '../../src/i18n/fr';
import { es } from '../../src/i18n/es';
import {
  DETAILED_GENRE_TAXONOMY,
  GENRE_CATEGORIES,
  MOOD_OPTIONS,
  THEME_OPTIONS,
} from '../../src/config/validationConstants';

function collectKeys(obj: Record<string, unknown>, prefix = ''): string[] {
  const keys: string[] = [];
  for (const [k, v] of Object.entries(obj)) {
    const path = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      keys.push(...collectKeys(v as Record<string, unknown>, path));
    } else {
      keys.push(path);
    }
  }
  return keys.sort();
}

describe('i18n dictionaries', () => {
  it('en, fr, and es translation dictionaries have identical key parity', () => {
    const enKeys = collectKeys(en as unknown as Record<string, unknown>);
    const frKeys = collectKeys(fr as unknown as Record<string, unknown>);
    const esKeys = collectKeys(es as unknown as Record<string, unknown>);

    expect(frKeys).toEqual(enKeys);
    expect(esKeys).toEqual(enKeys);
  });

  it('all translated strings are non-empty across en, fr, and es', () => {
    for (const [lang, dict] of [
      ['en', en],
      ['fr', fr],
      ['es', es],
    ] as const) {
      for (const key of collectKeys(dict as unknown as Record<string, unknown>)) {
        const value = key
          .split('.')
          .reduce<unknown>((acc, seg) => (acc as Record<string, unknown>)[seg], dict);
        expect(typeof value, `${lang}.${key} should be a string`).toBe('string');
        expect((value as string).trim().length, `${lang}.${key} must not be empty`).toBeGreaterThan(0);
      }
    }
  });
});

describe('literary genre taxonomy', () => {
  it('covers all required categories and trilingual names', () => {
    const validCats = new Set<string>(GENRE_CATEGORIES.map((c) => c.id));
    const ids = new Set<string>();
    for (const g of DETAILED_GENRE_TAXONOMY) {
      expect(ids.has(g.id), `Duplicate genre id: ${g.id}`).toBe(false);
      ids.add(g.id);
      expect(validCats.has(g.category), `Invalid category for ${g.id}`).toBe(true);
      expect(g.nameEn.trim().length).toBeGreaterThan(0);
      expect(g.nameFr.trim().length).toBeGreaterThan(0);
      expect(g.nameEs.trim().length).toBeGreaterThan(0);
      expect(g.subgenres.length).toBeGreaterThan(0);
    }
    expect(MOOD_OPTIONS.length).toBeGreaterThanOrEqual(6);
    expect(THEME_OPTIONS.length).toBeGreaterThanOrEqual(6);
  });
});
