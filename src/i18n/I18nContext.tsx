import React, { createContext, useCallback, useContext, useEffect, useMemo } from 'react';
import { en } from './en';
import { fr } from './fr';
import { es } from './es';
import type { Locale, TranslationDict } from './types';
import { usePreferences } from '../context/PreferencesContext';

const DICTIONARIES: Record<Locale, TranslationDict> = { en, fr, es };

export { LOCALE_OPTIONS, type Locale, type TranslationDict } from './types';

function resolvePath(dict: TranslationDict, key: string): string {
  const parts = key.split('.');
  let current: unknown = dict;
  for (const part of parts) {
    if (current && typeof current === 'object' && part in (current as Record<string, unknown>)) {
      current = (current as Record<string, unknown>)[part];
    } else {
      return key;
    }
  }
  return typeof current === 'string' ? current : key;
}

function interpolate(template: string, vars?: Record<string, string | number>): string {
  if (!vars) return template;
  return template.replace(/\{(\w+)\}/g, (match, name: string) =>
    Object.prototype.hasOwnProperty.call(vars, name) ? String(vars[name]) : match
  );
}

interface I18nContextValue {
  locale: Locale;
  setLocale: (next: Locale) => void;
  t: (key: string, vars?: Record<string, string | number>) => string;
  dict: TranslationDict;
  formatNumber: (n: number) => string;
}

const I18nContext = createContext<I18nContextValue | null>(null);

const LOCALE_TAGS: Record<Locale, string> = {
  en: 'en-US',
  fr: 'fr-FR',
  es: 'es-ES',
};

export function I18nProvider({ children }: { children: React.ReactNode }) {
  const { prefs, updateScope } = usePreferences();
  const locale: Locale =
    prefs.app.locale === 'fr' || prefs.app.locale === 'es' ? prefs.app.locale : 'en';

  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.lang = locale;
    }
  }, [locale]);

  const setLocale = useCallback(
    (next: Locale) => {
      updateScope('app', { locale: next });
    },
    [updateScope]
  );

  const dict = DICTIONARIES[locale];

  const t = useCallback(
    (key: string, vars?: Record<string, string | number>): string => {
      const raw = resolvePath(dict, key);
      const fallback = raw === key && locale !== 'en' ? resolvePath(en, key) : raw;
      return interpolate(fallback, vars);
    },
    [dict, locale]
  );

  const formatNumber = useCallback(
    (n: number) => new Intl.NumberFormat(LOCALE_TAGS[locale]).format(n),
    [locale]
  );

  const value = useMemo<I18nContextValue>(
    () => ({ locale, setLocale, t, dict, formatNumber }),
    [locale, setLocale, t, dict, formatNumber]
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nContextValue {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error('useI18n must be used within I18nProvider');
  return ctx;
}
