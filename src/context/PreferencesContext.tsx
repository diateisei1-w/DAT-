import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  DEFAULT_PREFERENCES,
  type CustomizationPreferences,
  type CustomizationScope,
  type DensityPreset,
} from '../types/customization';
import { loadUserPreferences, saveUserPreferences } from '../services/profileService';

const STORAGE_KEY = 'vellum_preferences_v1';

interface PreferencesContextValue {
  prefs: CustomizationPreferences;
  updateScope: <K extends CustomizationScope>(
    scope: K,
    patch: Partial<CustomizationPreferences[K]>
  ) => void;
  applyDensityPreset: (preset: DensityPreset) => void;
  resetScope: (scope: CustomizationScope) => void;
  resetAll: () => void;
  syncForUser: (uid: string | null) => Promise<void>;
}

const PreferencesContext = createContext<PreferencesContextValue | null>(null);

function mergePreferences(raw: Partial<CustomizationPreferences> | null | undefined): CustomizationPreferences {
  if (!raw) return DEFAULT_PREFERENCES;
  return {
    app: { ...DEFAULT_PREFERENCES.app, ...(raw.app ?? {}) },
    library: { ...DEFAULT_PREFERENCES.library, ...(raw.library ?? {}) },
    reader: { ...DEFAULT_PREFERENCES.reader, ...(raw.reader ?? {}) },
    profile: { ...DEFAULT_PREFERENCES.profile, ...(raw.profile ?? {}) },
    navigation: { ...DEFAULT_PREFERENCES.navigation, ...(raw.navigation ?? {}) },
  };
}

function readLocalPreferences(): CustomizationPreferences {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_PREFERENCES;
    return mergePreferences(JSON.parse(raw) as Partial<CustomizationPreferences>);
  } catch {
    return DEFAULT_PREFERENCES;
  }
}

function applyAppTokensToDocument(prefs: CustomizationPreferences): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  const { app } = prefs;

  const prefersDark =
    typeof window !== 'undefined' &&
    window.matchMedia &&
    window.matchMedia('(prefers-color-scheme: dark)').matches;
  const isDark = app.mode === 'dark' || (app.mode === 'system' && prefersDark);
  root.classList.toggle('dark', isDark);

  const navWithMemory =
    typeof navigator !== 'undefined' ? (navigator as Navigator & { deviceMemory?: number }) : undefined;
  const lowMemory = Boolean(navWithMemory?.deviceMemory && navWithMemory.deviceMemory <= 4);
  const reducedMotion =
    typeof window !== 'undefined' &&
    window.matchMedia &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const isLite =
    app.performanceMode === 'lite' ||
    (app.performanceMode === 'auto' && (lowMemory || reducedMotion));
  root.classList.toggle('vellum-perf-lite', isLite);

  root.lang = app.locale === 'fr' || app.locale === 'es' ? app.locale : 'en';

  root.style.setProperty('--vellum-accent-h', String(Math.round(app.accentHue)));
  root.style.setProperty('--vellum-glass-blur', `${isLite ? 6 : Math.round(app.glassIntensity)}px`);
  root.style.setProperty('--vellum-glass-alpha', (isLite ? Math.max(0.88, app.transparency) : app.transparency).toFixed(2));
  root.style.setProperty('--vellum-font-scale', app.fontScale.toFixed(2));

  const radiusMap = {
    sharp: ['4px', '6px', '10px'],
    refined: ['8px', '12px', '18px'],
    soft: ['12px', '18px', '26px'],
  }[app.radius];
  root.style.setProperty('--vellum-radius-sm', radiusMap[0]);
  root.style.setProperty('--vellum-radius-md', radiusMap[1]);
  root.style.setProperty('--vellum-radius-lg', radiusMap[2]);

  const densityMap = {
    compact: { pad: '12px', gap: '12px' },
    balanced: { pad: '18px', gap: '18px' },
    spacious: { pad: '26px', gap: '24px' },
  }[app.density];
  root.style.setProperty('--vellum-density-pad', densityMap.pad);
  root.style.setProperty('--vellum-density-gap', densityMap.gap);

  const fontMap = {
    sans: '"Plus Jakarta Sans", ui-sans-serif, system-ui, sans-serif',
    serif: '"Lora", Georgia, serif',
    editorial: '"Source Serif 4", Georgia, serif',
  }[app.uiFont];
  root.style.setProperty('--vellum-ui-font', fontMap);
}

export function PreferencesProvider({ children }: { children: React.ReactNode }) {
  const [prefs, setPrefs] = useState<CustomizationPreferences>(() => readLocalPreferences());
  const uidRef = useRef<string | null>(null);
  const saveTimerRef = useRef<number | null>(null);

  useEffect(() => {
    applyAppTokensToDocument(prefs);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
    } catch {
      // Ignore storage quota errors in restricted frames
    }
  }, [prefs]);

  useEffect(() => {
    if (prefs.app.mode !== 'system' || typeof window === 'undefined') return;
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = () => applyAppTokensToDocument(prefs);
    media.addEventListener('change', onChange);
    return () => media.removeEventListener('change', onChange);
  }, [prefs]);

  const scheduleCloudSave = useCallback((next: CustomizationPreferences) => {
    const uid = uidRef.current;
    if (!uid) return;
    if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
    // Debounce writes >= 1.2s to protect Firestore daily write quota
    saveTimerRef.current = window.setTimeout(() => {
      saveUserPreferences(uid, next).catch(() => {});
    }, 1200);
  }, []);

  const updateScope = useCallback(
    <K extends CustomizationScope>(scope: K, patch: Partial<CustomizationPreferences[K]>) => {
      setPrefs((prev) => {
        const next: CustomizationPreferences = {
          ...prev,
          [scope]: { ...prev[scope], ...patch },
        };
        scheduleCloudSave(next);
        return next;
      });
    },
    [scheduleCloudSave]
  );

  const applyDensityPreset = useCallback(
    (preset: DensityPreset) => {
      const fontScale = preset === 'compact' ? 0.96 : preset === 'balanced' ? 1 : 1.04;
      updateScope('app', { density: preset, fontScale });
    },
    [updateScope]
  );

  const resetScope = useCallback(
    (scope: CustomizationScope) => {
      setPrefs((prev) => {
        const next: CustomizationPreferences = { ...prev, [scope]: DEFAULT_PREFERENCES[scope] };
        scheduleCloudSave(next);
        return next;
      });
    },
    [scheduleCloudSave]
  );

  const resetAll = useCallback(() => {
    setPrefs(DEFAULT_PREFERENCES);
    scheduleCloudSave(DEFAULT_PREFERENCES);
  }, [scheduleCloudSave]);

  const syncForUser = useCallback(async (uid: string | null) => {
    uidRef.current = uid;
    if (!uid) return;
    try {
      const remote = await loadUserPreferences(uid);
      if (remote) {
        setPrefs(mergePreferences(remote));
      }
    } catch {
      // Fall back quietly to local preferences
    }
  }, []);

  return (
    <PreferencesContext.Provider
      value={{ prefs, updateScope, applyDensityPreset, resetScope, resetAll, syncForUser }}
    >
      {children}
    </PreferencesContext.Provider>
  );
}

export function usePreferences(): PreferencesContextValue {
  const ctx = useContext(PreferencesContext);
  if (!ctx) throw new Error('usePreferences must be used within PreferencesProvider');
  return ctx;
}
