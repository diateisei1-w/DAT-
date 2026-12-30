import { useState } from 'react';
import { Globe, Monitor, Moon, Plus, RotateCcw, Sun, Trash2 } from 'lucide-react';
import { Modal } from '../../design-system/primitives/Modal';
import { Button } from '../../design-system/primitives/Button';
import { usePreferences } from '../../context/PreferencesContext';
import { LOCALE_OPTIONS, useI18n } from '../../i18n/I18nContext';
import {
  ACCENT_PRESETS,
  READER_PAPERS,
  type CardStylePreset,
  type CustomizationScope,
  type DensityPreset,
  type LibraryLayoutPreset,
  type PerformanceMode,
  type RadiusPreset,
  type ReaderFontChoice,
  type ReaderMeasurePreset,
  type ReaderModePreset,
  type ReaderPaperPreset,
  type ReaderPreset,
  type UiFontChoice,
} from '../../types/customization';

interface CustomizationDrawerProps {
  open: boolean;
  onClose: () => void;
  initialScope?: CustomizationScope;
}

function ToggleRow({
  label,
  description,
  checked,
  onChange,
}: {
  label: string;
  description?: string;
  checked: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-4 py-2">
      <div>
        <div className="text-sm font-medium">{label}</div>
        {description && <p className="vellum-muted text-xs">{description}</p>}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={`relative h-6 w-11 shrink-0 rounded-full transition-colors cursor-pointer ${
          checked ? 'vellum-accent-bg' : 'bg-black/15 dark:bg-white/15'
        }`}
      >
        <span
          className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow-sm transition-transform ${
            checked ? 'left-[22px]' : 'left-0.5'
          }`}
        />
      </button>
    </div>
  );
}

function Segmented<T extends string>({
  options,
  value,
  onChange,
}: {
  options: { id: T; label: string }[];
  value: T;
  onChange: (next: T) => void;
}) {
  return (
    <div className="vellum-radius-sm flex items-center gap-1 bg-black/[0.045] p-1 dark:bg-white/[0.065]">
      {options.map((opt) => (
        <button
          key={opt.id}
          type="button"
          onClick={() => onChange(opt.id)}
          className={`vellum-radius-sm flex-1 px-2 py-1.5 text-xs font-medium whitespace-nowrap transition-all cursor-pointer ${
            value === opt.id
              ? 'bg-white text-[#171614] shadow-sm dark:bg-[#23262e] dark:text-[#f3f1ec]'
              : 'vellum-muted hover:text-[var(--vellum-ink)]'
          }`}
        >
          {opt.label}
        </button>
      ))}
    </div>
  );
}

export function CustomizationDrawer({ open, onClose, initialScope = 'app' }: CustomizationDrawerProps) {
  const { prefs, updateScope, applyDensityPreset, resetScope, resetAll } = usePreferences();
  const { t, locale, setLocale } = useI18n();
  const [scope, setScope] = useState<CustomizationScope>(initialScope);
  const [presetName, setPresetName] = useState('');

  const scopes: { id: CustomizationScope; label: string }[] = [
    { id: 'app', label: t('customization.scopeApp') },
    { id: 'library', label: t('customization.scopeLibrary') },
    { id: 'reader', label: t('customization.scopeReader') },
    { id: 'profile', label: t('customization.scopeProfile') },
    { id: 'navigation', label: t('customization.scopeNavigation') },
  ];

  const handleSavePreset = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = presetName.trim().slice(0, 32);
    if (!clean) return;
    const nextPreset: ReaderPreset = {
      id: `pr_${Date.now().toString(36)}`,
      name: clean,
      paper: prefs.reader.paper,
      customBg: prefs.reader.customBg,
      customText: prefs.reader.customText,
      font: prefs.reader.font,
      fontSize: prefs.reader.fontSize,
      lineHeight: prefs.reader.lineHeight,
      paragraphSpacing: prefs.reader.paragraphSpacing,
      measure: prefs.reader.measure,
      align: prefs.reader.align,
      mode: prefs.reader.mode,
    };
    const nextList = [nextPreset, ...(prefs.reader.savedPresets ?? [])].slice(0, 8);
    updateScope('reader', { savedPresets: nextList });
    setPresetName('');
  };

  const applyPreset = (p: ReaderPreset) => {
    updateScope('reader', {
      paper: p.paper,
      customBg: p.customBg,
      customText: p.customText,
      font: p.font,
      fontSize: p.fontSize,
      lineHeight: p.lineHeight,
      paragraphSpacing: p.paragraphSpacing,
      measure: p.measure,
      align: p.align,
      mode: p.mode,
    });
  };

  const deletePreset = (id: string) => {
    updateScope('reader', {
      savedPresets: (prefs.reader.savedPresets ?? []).filter((p) => p.id !== id),
    });
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      variant="drawer"
      title={t('customization.title')}
      subtitle={t('customization.subtitle')}
    >
      <div className="flex flex-col gap-5">
        <Segmented options={scopes} value={scope} onChange={setScope} />

        {scope === 'app' && (
          <div className="space-y-5">
            <section className="space-y-2">
              <div className="flex items-center gap-1.5 text-xs font-medium vellum-muted">
                <Globe className="h-3.5 w-3.5" />
                {t('customization.interfaceLanguage')}
              </div>
              <Segmented
                value={locale}
                onChange={setLocale}
                options={LOCALE_OPTIONS.map((l) => ({ id: l.id, label: l.nativeLabel }))}
              />
              <p className="vellum-soft text-[11px] leading-relaxed">{t('customization.languageHint')}</p>
            </section>

            <section className="space-y-2 border-t vellum-divider pt-4">
              <div className="text-xs font-medium vellum-muted">{t('customization.themeMode')}</div>
              <div className="grid grid-cols-3 gap-2">
                {[
                  { id: 'light' as const, label: t('customization.themeLight'), icon: Sun },
                  { id: 'dark' as const, label: t('customization.themeDark'), icon: Moon },
                  { id: 'system' as const, label: t('customization.themeSystem'), icon: Monitor },
                ].map(({ id, label, icon: Icon }) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => updateScope('app', { mode: id })}
                    className={`vellum-radius-sm flex items-center justify-center gap-1.5 border py-2 text-xs font-medium transition-colors cursor-pointer ${
                      prefs.app.mode === id
                        ? 'border-[var(--vellum-accent)] vellum-accent-soft'
                        : 'vellum-divider hover:bg-black/[0.03] dark:hover:bg-white/[0.05]'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    {label}
                  </button>
                ))}
              </div>
            </section>

            <section className="space-y-2">
              <div className="text-xs font-medium vellum-muted">{t('customization.density')}</div>
              <Segmented<DensityPreset>
                value={prefs.app.density}
                onChange={applyDensityPreset}
                options={[
                  { id: 'compact', label: t('customization.densityCompact') },
                  { id: 'balanced', label: t('customization.densityBalanced') },
                  { id: 'spacious', label: t('customization.densitySpacious') },
                ]}
              />
            </section>

            <section className="space-y-2">
              <div className="text-xs font-medium vellum-muted">{t('customization.accentColor')}</div>
              <div className="grid grid-cols-6 gap-2">
                {ACCENT_PRESETS.map((accent) => (
                  <button
                    key={accent.id}
                    type="button"
                    title={accent.label}
                    aria-label={accent.label}
                    onClick={() => updateScope('app', { accentHue: accent.hue })}
                    className={`vellum-radius-sm h-9 transition-transform hover:scale-105 cursor-pointer ${
                      prefs.app.accentHue === accent.hue
                        ? 'ring-2 ring-offset-2 ring-[var(--vellum-ink)] dark:ring-offset-[#15171c]'
                        : ''
                    }`}
                    style={{ backgroundColor: `hsl(${accent.hue} 68% 50%)` }}
                  />
                ))}
              </div>
            </section>

            <section className="space-y-3 border-t vellum-divider pt-4">
              <div className="space-y-1.5">
                <div className="text-xs font-medium vellum-muted">{t('customization.glassPerformance')}</div>
                <Segmented<PerformanceMode>
                  value={prefs.app.performanceMode ?? 'auto'}
                  onChange={(performanceMode) => updateScope('app', { performanceMode })}
                  options={[
                    { id: 'auto', label: t('customization.perfAuto') },
                    { id: 'high', label: t('customization.perfHigh') },
                    { id: 'lite', label: t('customization.perfLite') },
                  ]}
                />
                <p className="vellum-soft text-[11px] leading-relaxed">{t('customization.perfHint')}</p>
              </div>

              <label className="block space-y-1.5">
                <div className="flex justify-between text-xs">
                  <span className="vellum-muted font-medium">{t('customization.glassBlur')}</span>
                  <span className="font-mono vellum-tabular">{prefs.app.glassIntensity}px</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={32}
                  step={2}
                  value={prefs.app.glassIntensity}
                  onChange={(e) => updateScope('app', { glassIntensity: Number(e.target.value) })}
                  className="w-full accent-[var(--vellum-accent)]"
                />
              </label>

              <label className="block space-y-1.5">
                <div className="flex justify-between text-xs">
                  <span className="vellum-muted font-medium">{t('customization.glassTransparency')}</span>
                  <span className="font-mono vellum-tabular">{Math.round(prefs.app.transparency * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0.5}
                  max={0.96}
                  step={0.02}
                  value={prefs.app.transparency}
                  onChange={(e) => updateScope('app', { transparency: Number(e.target.value) })}
                  className="w-full accent-[var(--vellum-accent)]"
                />
              </label>

              <label className="block space-y-1.5">
                <div className="flex justify-between text-xs">
                  <span className="vellum-muted font-medium">{t('customization.fontScale')}</span>
                  <span className="font-mono vellum-tabular">{Math.round(prefs.app.fontScale * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0.9}
                  max={1.15}
                  step={0.02}
                  value={prefs.app.fontScale}
                  onChange={(e) => updateScope('app', { fontScale: Number(e.target.value) })}
                  className="w-full accent-[var(--vellum-accent)]"
                />
              </label>
            </section>

            <section className="space-y-2 border-t vellum-divider pt-4">
              <div className="text-xs font-medium vellum-muted">{t('customization.uiFont')}</div>
              <Segmented<UiFontChoice>
                value={prefs.app.uiFont}
                onChange={(uiFont) => updateScope('app', { uiFont })}
                options={[
                  { id: 'sans', label: 'Jakarta Sans' },
                  { id: 'serif', label: 'Lora' },
                  { id: 'editorial', label: 'Source Serif' },
                ]}
              />
            </section>

            <section className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <div className="text-xs font-medium vellum-muted">{t('customization.cornerRadius')}</div>
                <Segmented<RadiusPreset>
                  value={prefs.app.radius}
                  onChange={(radius) => updateScope('app', { radius })}
                  options={[
                    { id: 'sharp', label: t('customization.radiusSharp') },
                    { id: 'refined', label: t('customization.radiusRefined') },
                    { id: 'soft', label: t('customization.radiusSoft') },
                  ]}
                />
              </div>
              <div className="space-y-1.5">
                <div className="text-xs font-medium vellum-muted">{t('customization.cardStyle')}</div>
                <Segmented<CardStylePreset>
                  value={prefs.app.cardStyle}
                  onChange={(cardStyle) => updateScope('app', { cardStyle })}
                  options={[
                    { id: 'glass', label: 'Glass' },
                    { id: 'flat', label: 'Flat' },
                    { id: 'editorial', label: 'Line' },
                  ]}
                />
              </div>
            </section>
          </div>
        )}

        {scope === 'library' && (
          <div className="space-y-4">
            <section className="space-y-2">
              <div className="text-xs font-medium vellum-muted">{t('customization.libraryLayout')}</div>
              <Segmented<LibraryLayoutPreset>
                value={prefs.library.layout}
                onChange={(layout) => updateScope('library', { layout })}
                options={[
                  { id: 'grid', label: 'Grid' },
                  { id: 'list', label: 'List' },
                  { id: 'shelf', label: 'Compact' },
                ]}
              />
            </section>
            <section className="space-y-2">
              <div className="text-xs font-medium vellum-muted">{t('customization.cardStyle')}</div>
              <Segmented<CardStylePreset>
                value={prefs.library.cardStyle}
                onChange={(cardStyle) => updateScope('library', { cardStyle })}
                options={[
                  { id: 'editorial', label: 'Editorial' },
                  { id: 'glass', label: 'Glass' },
                  { id: 'flat', label: 'Minimal' },
                ]}
              />
            </section>
            <div className="divide-y vellum-divider border-t vellum-divider pt-2">
              <ToggleRow
                label={t('customization.showProgress')}
                checked={prefs.library.showProgress}
                onChange={(showProgress) => updateScope('library', { showProgress })}
              />
              <ToggleRow
                label={t('customization.showMeta')}
                checked={prefs.library.showMeta}
                onChange={(showMeta) => updateScope('library', { showMeta })}
              />
              <ToggleRow
                label={t('customization.coverHoverZoom')}
                checked={prefs.library.coverHoverZoom}
                onChange={(coverHoverZoom) => updateScope('library', { coverHoverZoom })}
              />
            </div>
          </div>
        )}

        {scope === 'reader' && (
          <div className="space-y-4">
            <section className="space-y-2">
              <div className="text-xs font-medium vellum-muted">{t('customization.readingMode')}</div>
              <Segmented<ReaderModePreset>
                value={prefs.reader.mode}
                onChange={(mode) => updateScope('reader', { mode })}
                options={[
                  { id: 'scroll', label: t('customization.scroll') },
                  { id: 'paged', label: t('customization.paged') },
                ]}
              />
            </section>

            <section className="space-y-2">
              <div className="text-xs font-medium vellum-muted">{t('customization.paperTheme')}</div>
              <div className="grid grid-cols-6 gap-1.5">
                {(Object.keys(READER_PAPERS) as Exclude<ReaderPaperPreset, 'custom'>[]).map((key) => {
                  const p = READER_PAPERS[key];
                  return (
                    <button
                      key={key}
                      type="button"
                      title={p.label}
                      onClick={() => updateScope('reader', { paper: key })}
                      className={`vellum-radius-sm flex h-10 items-center justify-center border text-xs font-serif cursor-pointer ${
                        prefs.reader.paper === key
                          ? 'ring-2 ring-[var(--vellum-accent)] border-transparent'
                          : 'vellum-divider'
                      }`}
                      style={{ backgroundColor: p.bg, color: p.ink }}
                    >
                      Aa
                    </button>
                  );
                })}
                <button
                  type="button"
                  title={t('common.edit')}
                  onClick={() => updateScope('reader', { paper: 'custom' })}
                  className={`vellum-radius-sm flex h-10 items-center justify-center border text-[10px] font-medium cursor-pointer ${
                    prefs.reader.paper === 'custom'
                      ? 'ring-2 ring-[var(--vellum-accent)] border-transparent'
                      : 'vellum-divider'
                  }`}
                  style={{ backgroundColor: prefs.reader.customBg, color: prefs.reader.customText }}
                >
                  {t('common.edit')}
                </button>
              </div>
              {prefs.reader.paper === 'custom' && (
                <div className="grid grid-cols-2 gap-3 pt-1">
                  <label className="flex items-center justify-between vellum-surface vellum-radius-sm px-2.5 py-1.5 text-xs">
                    <span>{t('customization.customBg')}</span>
                    <input
                      type="color"
                      value={prefs.reader.customBg}
                      onChange={(e) => updateScope('reader', { customBg: e.target.value })}
                      className="h-6 w-8 cursor-pointer bg-transparent"
                    />
                  </label>
                  <label className="flex items-center justify-between vellum-surface vellum-radius-sm px-2.5 py-1.5 text-xs">
                    <span>{t('customization.customText')}</span>
                    <input
                      type="color"
                      value={prefs.reader.customText}
                      onChange={(e) => updateScope('reader', { customText: e.target.value })}
                      className="h-6 w-8 cursor-pointer bg-transparent"
                    />
                  </label>
                </div>
              )}
            </section>

            <section className="space-y-2">
              <div className="text-xs font-medium vellum-muted">{t('customization.readerFont')}</div>
              <Segmented<ReaderFontChoice>
                value={prefs.reader.font}
                onChange={(font) => updateScope('reader', { font })}
                options={[
                  { id: 'lora', label: 'Lora' },
                  { id: 'source-serif', label: 'Source' },
                  { id: 'sans', label: 'Sans' },
                  { id: 'mono', label: 'Mono' },
                ]}
              />
            </section>

            <section className="space-y-3 border-t vellum-divider pt-3">
              <label className="block space-y-1">
                <div className="flex justify-between text-xs">
                  <span className="vellum-muted font-medium">{t('customization.fontSize')}</span>
                  <span className="font-mono vellum-tabular">{prefs.reader.fontSize}px</span>
                </div>
                <input
                  type="range"
                  min={15}
                  max={26}
                  step={1}
                  value={prefs.reader.fontSize}
                  onChange={(e) => updateScope('reader', { fontSize: Number(e.target.value) })}
                  className="w-full accent-[var(--vellum-accent)]"
                />
              </label>
              <label className="block space-y-1">
                <div className="flex justify-between text-xs">
                  <span className="vellum-muted font-medium">{t('customization.lineHeight')}</span>
                  <span className="font-mono vellum-tabular">{prefs.reader.lineHeight.toFixed(2)}</span>
                </div>
                <input
                  type="range"
                  min={1.45}
                  max={2.15}
                  step={0.05}
                  value={prefs.reader.lineHeight}
                  onChange={(e) => updateScope('reader', { lineHeight: Number(e.target.value) })}
                  className="w-full accent-[var(--vellum-accent)]"
                />
              </label>
              <label className="block space-y-1">
                <div className="flex justify-between text-xs">
                  <span className="vellum-muted font-medium">{t('customization.paragraphSpacing')}</span>
                  <span className="font-mono vellum-tabular">{prefs.reader.paragraphSpacing.toFixed(2)}em</span>
                </div>
                <input
                  type="range"
                  min={0.6}
                  max={2.0}
                  step={0.1}
                  value={prefs.reader.paragraphSpacing}
                  onChange={(e) => updateScope('reader', { paragraphSpacing: Number(e.target.value) })}
                  className="w-full accent-[var(--vellum-accent)]"
                />
              </label>
              <label className="block space-y-1">
                <div className="flex justify-between text-xs">
                  <span className="vellum-muted font-medium">{t('customization.margins')}</span>
                  <span className="font-mono vellum-tabular">{prefs.reader.marginPx}px</span>
                </div>
                <input
                  type="range"
                  min={16}
                  max={64}
                  step={4}
                  value={prefs.reader.marginPx}
                  onChange={(e) => updateScope('reader', { marginPx: Number(e.target.value) })}
                  className="w-full accent-[var(--vellum-accent)]"
                />
              </label>
            </section>

            <section className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <div className="text-xs font-medium vellum-muted">{t('customization.measure')}</div>
                <Segmented<ReaderMeasurePreset>
                  value={prefs.reader.measure}
                  onChange={(measure) => updateScope('reader', { measure })}
                  options={[
                    { id: 'narrow', label: 'Narrow' },
                    { id: 'medium', label: 'Book' },
                    { id: 'wide', label: 'Wide' },
                  ]}
                />
              </div>
              <div className="space-y-1.5">
                <div className="text-xs font-medium vellum-muted">{t('customization.alignment')}</div>
                <Segmented
                  value={prefs.reader.align}
                  onChange={(align) => updateScope('reader', { align })}
                  options={[
                    { id: 'left', label: 'Left' },
                    { id: 'justify', label: 'Justify' },
                  ]}
                />
              </div>
            </section>

            <div className="divide-y vellum-divider border-t vellum-divider pt-1">
              <ToggleRow
                label={t('customization.autoHideToolbar')}
                checked={prefs.reader.autoHideToolbar ?? true}
                onChange={(autoHideToolbar) => updateScope('reader', { autoHideToolbar })}
              />
              <ToggleRow
                label={t('customization.ambientGlow')}
                checked={prefs.reader.ambientGlow ?? true}
                onChange={(ambientGlow) => updateScope('reader', { ambientGlow })}
              />
              <ToggleRow
                label={t('customization.dropCap')}
                checked={prefs.reader.dropCap}
                onChange={(dropCap) => updateScope('reader', { dropCap })}
              />
              <ToggleRow
                label={t('customization.showProgressBar')}
                checked={prefs.reader.showProgressBar}
                onChange={(showProgressBar) => updateScope('reader', { showProgressBar })}
              />
              <ToggleRow
                label={t('customization.showParagraphNotes')}
                checked={prefs.reader.showParagraphNotes}
                onChange={(showParagraphNotes) => updateScope('reader', { showParagraphNotes })}
              />
            </div>

            <section className="space-y-2 border-t vellum-divider pt-3">
              <div className="text-xs font-medium vellum-muted">{t('customization.savedPresets')}</div>
              <form onSubmit={handleSavePreset} className="flex gap-2">
                <input
                  type="text"
                  maxLength={32}
                  value={presetName}
                  onChange={(e) => setPresetName(e.target.value)}
                  placeholder={t('customization.presetNamePlaceholder')}
                  className="vellum-surface vellum-radius-sm h-9 flex-1 px-2.5 text-xs outline-none"
                />
                <Button variant="outline" size="sm" type="submit">
                  <Plus className="h-3.5 w-3.5" />
                  {t('common.save')}
                </Button>
              </form>
              {(prefs.reader.savedPresets ?? []).length > 0 && (
                <div className="space-y-1.5 pt-1">
                  {prefs.reader.savedPresets.map((p) => (
                    <div
                      key={p.id}
                      className="vellum-surface vellum-radius-sm flex items-center justify-between gap-2 px-3 py-1.5 text-xs"
                    >
                      <button
                        type="button"
                        onClick={() => applyPreset(p)}
                        className="flex-1 text-left font-medium hover:vellum-accent-text cursor-pointer"
                      >
                        {p.name}
                        <span className="vellum-soft ml-1.5 font-normal">
                          {p.fontSize}px · {p.mode}
                        </span>
                      </button>
                      <button
                        type="button"
                        aria-label={`${t('common.delete')} ${p.name}`}
                        onClick={() => deletePreset(p.id)}
                        className="vellum-soft hover:text-rose-500 p-1 cursor-pointer"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        )}

        {scope === 'profile' && (
          <div className="space-y-4">
            <section className="space-y-2">
              <div className="text-xs font-medium vellum-muted">{t('customization.profileLayout')}</div>
              <Segmented
                value={prefs.profile.layout}
                onChange={(layout) => updateScope('profile', { layout })}
                options={[
                  { id: 'editorial', label: 'Editorial' },
                  { id: 'gallery', label: 'Gallery' },
                  { id: 'compact', label: 'Compact' },
                ]}
              />
            </section>
            <section className="space-y-2">
              <div className="text-xs font-medium vellum-muted">{t('customization.bannerHeight')}</div>
              <Segmented
                value={prefs.profile.bannerHeight}
                onChange={(bannerHeight) => updateScope('profile', { bannerHeight })}
                options={[
                  { id: 'compact', label: 'Compact' },
                  { id: 'standard', label: 'Standard' },
                  { id: 'tall', label: 'Tall' },
                ]}
              />
            </section>
            <div className="divide-y vellum-divider border-t vellum-divider pt-1">
              <ToggleRow
                label={t('customization.showStats')}
                checked={prefs.profile.showStats}
                onChange={(showStats) => updateScope('profile', { showStats })}
              />
              <ToggleRow
                label={t('customization.showReadingLists')}
                checked={prefs.profile.showReadingLists}
                onChange={(showReadingLists) => updateScope('profile', { showReadingLists })}
              />
              <ToggleRow
                label={t('customization.showBioLocation')}
                checked={prefs.profile.showBioLocation}
                onChange={(showBioLocation) => updateScope('profile', { showBioLocation })}
              />
            </div>
          </div>
        )}

        {scope === 'navigation' && (
          <div className="space-y-4">
            <section className="space-y-2">
              <div className="text-xs font-medium vellum-muted">{t('customization.navStyle')}</div>
              <Segmented
                value={prefs.navigation.style}
                onChange={(style) => updateScope('navigation', { style })}
                options={[
                  { id: 'compact', label: 'Compact' },
                  { id: 'classic', label: 'Classic' },
                ]}
              />
            </section>
            <div className="divide-y vellum-divider border-t vellum-divider pt-1">
              <ToggleRow
                label={t('customization.stickyGlass')}
                checked={prefs.navigation.stickyGlass}
                onChange={(stickyGlass) => updateScope('navigation', { stickyGlass })}
              />
              <ToggleRow
                label={t('customization.mobileBottomBar')}
                checked={prefs.navigation.mobileBottomBar}
                onChange={(mobileBottomBar) => updateScope('navigation', { mobileBottomBar })}
              />
              <ToggleRow
                label={t('customization.showLabels')}
                checked={prefs.navigation.showLabels}
                onChange={(showLabels) => updateScope('navigation', { showLabels })}
              />
            </div>
          </div>
        )}

        <div className="flex items-center justify-between border-t vellum-divider pt-4">
          <Button variant="ghost" size="sm" onClick={() => resetScope(scope)}>
            <RotateCcw className="h-3.5 w-3.5" />
            {t('customization.resetScope')}
          </Button>
          <Button variant="outline" size="sm" onClick={resetAll}>
            {t('customization.resetAll')}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
