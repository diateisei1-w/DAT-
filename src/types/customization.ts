export type ThemeMode = 'light' | 'dark' | 'system';
export type DensityPreset = 'compact' | 'balanced' | 'spacious';
export type UiFontChoice = 'sans' | 'serif' | 'editorial';
export type RadiusPreset = 'sharp' | 'refined' | 'soft';
export type CardStylePreset = 'glass' | 'flat' | 'editorial';
export type LibraryLayoutPreset = 'grid' | 'list' | 'shelf';
export type ReaderPaperPreset = 'paper' | 'sepia' | 'stone' | 'charcoal' | 'obsidian' | 'custom';
export type ReaderFontChoice = 'lora' | 'source-serif' | 'sans' | 'mono';
export type ReaderMeasurePreset = 'narrow' | 'medium' | 'wide';
export type ReaderAlignPreset = 'left' | 'justify';
export type ReaderModePreset = 'scroll' | 'paged';
export type NavStylePreset = 'compact' | 'classic';
export type InterfaceLocale = 'en' | 'fr' | 'es';
export type PerformanceMode = 'auto' | 'high' | 'lite';

export interface ReaderPreset {
  id: string;
  name: string;
  paper: ReaderPaperPreset;
  customBg: string;
  customText: string;
  font: ReaderFontChoice;
  fontSize: number;
  lineHeight: number;
  paragraphSpacing: number;
  measure: ReaderMeasurePreset;
  align: ReaderAlignPreset;
  mode: ReaderModePreset;
}

export interface AppCustomization {
  mode: ThemeMode;
  locale: InterfaceLocale;
  performanceMode: PerformanceMode;
  density: DensityPreset;
  accentHue: number;
  glassIntensity: number; // 0 to 32 px blur
  transparency: number; // 0.45 to 0.96 opacity
  radius: RadiusPreset;
  fontScale: number; // 0.9 to 1.15
  uiFont: UiFontChoice;
  cardStyle: CardStylePreset;
}

export interface LibraryCustomization {
  layout: LibraryLayoutPreset;
  cardStyle: CardStylePreset;
  showProgress: boolean;
  showMeta: boolean;
  coverHoverZoom: boolean;
}

export interface ReaderCustomization {
  paper: ReaderPaperPreset;
  customBg: string;
  customText: string;
  font: ReaderFontChoice;
  fontSize: number; // 15 to 26 px
  lineHeight: number; // 1.45 to 2.15
  paragraphSpacing: number; // 0.6 to 2.0 em
  marginPx: number; // 16 to 64 px
  measure: ReaderMeasurePreset;
  align: ReaderAlignPreset;
  mode: ReaderModePreset;
  showProgressBar: boolean;
  showParagraphNotes: boolean;
  autoHideToolbar: boolean;
  ambientGlow: boolean;
  dropCap: boolean;
  savedPresets: ReaderPreset[];
}

export interface ProfileCustomization {
  layout: 'editorial' | 'gallery' | 'compact';
  showStats: boolean;
  showReadingLists: boolean;
  showBioLocation: boolean;
  bannerHeight: 'compact' | 'standard' | 'tall';
}

export interface NavigationCustomization {
  style: NavStylePreset;
  stickyGlass: boolean;
  mobileBottomBar: boolean;
  showLabels: boolean;
}

export interface CustomizationPreferences {
  app: AppCustomization;
  library: LibraryCustomization;
  reader: ReaderCustomization;
  profile: ProfileCustomization;
  navigation: NavigationCustomization;
}

export const ACCENT_PRESETS = [
  { id: 'lapis', label: 'Lapis Ink', hue: 226 },
  { id: 'slate', label: 'Storm Slate', hue: 210 },
  { id: 'forest', label: 'Forest Ink', hue: 156 },
  { id: 'bronze', label: 'Antique Bronze', hue: 32 },
  { id: 'plum', label: 'Deep Plum', hue: 274 },
  { id: 'burgundy', label: 'Garnet', hue: 348 },
] as const;

export const READER_PAPERS: Record<Exclude<ReaderPaperPreset, 'custom'>, { label: string; bg: string; ink: string; muted: string; border: string }> = {
  paper: { label: 'Alabaster', bg: '#FBFBF9', ink: '#181715', muted: '#645F57', border: 'rgba(24,23,21,0.08)' },
  sepia: { label: 'Warm Parchment', bg: '#F4EDE1', ink: '#2B2218', muted: '#6E5D4B', border: 'rgba(43,34,24,0.1)' },
  stone: { label: 'Soft Stone', bg: '#ECEAE5', ink: '#1D1C1A', muted: '#59554E', border: 'rgba(29,28,26,0.1)' },
  charcoal: { label: 'Charcoal', bg: '#1B1D21', ink: '#E7E4DD', muted: '#9A958B', border: 'rgba(255,255,255,0.09)' },
  obsidian: { label: 'Obsidian', bg: '#0A0B0D', ink: '#E3E1DC', muted: '#8E8A82', border: 'rgba(255,255,255,0.08)' },
};

export function resolveReaderPaper(reader: ReaderCustomization) {
  if (reader.paper === 'custom') {
    return {
      label: 'Custom',
      bg: reader.customBg || '#FBFBF9',
      ink: reader.customText || '#181715',
      muted: `${reader.customText || '#181715'}99`,
      border: `${reader.customText || '#181715'}1a`,
    };
  }
  return READER_PAPERS[reader.paper];
}

export const DEFAULT_PREFERENCES: CustomizationPreferences = {
  app: {
    mode: 'light',
    locale: 'en',
    performanceMode: 'auto',
    density: 'compact',
    accentHue: 226,
    glassIntensity: 20,
    transparency: 0.68,
    radius: 'refined',
    fontScale: 1,
    uiFont: 'sans',
    cardStyle: 'glass',
  },
  library: {
    layout: 'grid',
    cardStyle: 'editorial',
    showProgress: true,
    showMeta: true,
    coverHoverZoom: true,
  },
  reader: {
    paper: 'paper',
    customBg: '#F6F3EC',
    customText: '#1F1B16',
    font: 'lora',
    fontSize: 18,
    lineHeight: 1.82,
    paragraphSpacing: 1.15,
    marginPx: 24,
    measure: 'medium',
    align: 'left',
    mode: 'scroll',
    showProgressBar: true,
    showParagraphNotes: true,
    autoHideToolbar: true,
    ambientGlow: true,
    dropCap: true,
    savedPresets: [],
  },
  profile: {
    layout: 'editorial',
    showStats: true,
    showReadingLists: true,
    showBioLocation: true,
    bannerHeight: 'compact',
  },
  navigation: {
    style: 'compact',
    stickyGlass: true,
    mobileBottomBar: true,
    showLabels: true,
  },
};

export type CustomizationScope = keyof CustomizationPreferences;
