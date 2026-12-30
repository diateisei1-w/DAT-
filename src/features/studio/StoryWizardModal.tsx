import { useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, Check } from 'lucide-react';
import {
  CONTENT_WARNINGS,
  COVER_TEMPLATES,
  COVER_TONES,
  LICENSE_OPTIONS,
  MOOD_OPTIONS,
  STORY_FORMATS,
  STORY_LANGUAGE_OPTIONS,
  STORY_RATINGS,
  STORY_VISIBILITIES,
  THEME_OPTIONS,
} from '../../config/validationConstants';
import { useI18n } from '../../i18n/I18nContext';
import { useAuth } from '../../context/AuthContext';
import { getDefaultGenres, getGenreLabel, listGenres } from '../../services/genreService';
import {
  acceptPublishingTerms,
  getAcceptedPublishingTerms,
} from '../../services/publishingPolicyService';
import { Button } from '../../design-system/primitives/Button';
import { Modal } from '../../design-system/primitives/Modal';
import { formatFormatLabel } from '../../lib/textUtils';
import type { StoryFormInput } from '../../services/storyService';
import type {
  GenreDefinition,
  LicenseId,
  Story,
  StoryFormat,
  StoryRating,
  StorySeries,
  StoryStatus,
  StoryVisibility,
} from '../../types/domain';

interface StoryWizardModalProps {
  open: boolean;
  editingStory: Story | null;
  seriesList: StorySeries[];
  onClose: () => void;
  onSubmit: (form: StoryFormInput) => Promise<void>;
}

const EMPTY_FORM: StoryFormInput = {
  title: '',
  synopsis: '',
  format: 'novel',
  fandom: '',
  primaryGenre: 'Romance',
  subgenre: '',
  genres: ['Romance'],
  subgenres: [],
  themes: [],
  moods: [],
  tagsInput: '',
  language: 'en',
  rating: 'everyone',
  contentWarnings: [],
  license: 'all_rights_reserved',
  rightsDeclaration: '',
  firstPublishedAt: '',
  publishingTermsAcceptedAt: '',
  dedication: '',
  acknowledgments: '',
  seriesId: '',
  seriesOrder: 1,
  scheduledFor: '',
  status: 'ongoing',
  visibility: 'public',
  coverUrl: COVER_TEMPLATES[0].url,
  coverTone: COVER_TEMPLATES[0].tone,
};

export function StoryWizardModal({
  open,
  editingStory,
  seriesList,
  onClose,
  onSubmit,
}: StoryWizardModalProps) {
  const { user } = useAuth();
  const { t, dict, locale } = useI18n();
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [form, setForm] = useState<StoryFormInput>(EMPTY_FORM);
  const [genreCatalog, setGenreCatalog] = useState<GenreDefinition[]>(() => getDefaultGenres());
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [termsError, setTermsError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setTermsError(null);
    listGenres(false).then(setGenreCatalog).catch(() => {});
    if (user) {
      getAcceptedPublishingTerms(user.uid)
        .then((res) => setTermsAccepted(res.accepted || Boolean(editingStory?.publishingTermsAcceptedAt)))
        .catch(() => {});
    }
    setStep(editingStory ? 2 : 1);
    if (editingStory) {
      setForm({
        title: editingStory.title,
        synopsis: editingStory.synopsis,
        format: editingStory.format,
        fandom: editingStory.fandom ?? '',
        primaryGenre: editingStory.primaryGenre,
        subgenre: editingStory.subgenre ?? '',
        genres: editingStory.genres ?? [editingStory.primaryGenre],
        subgenres: editingStory.subgenres ?? (editingStory.subgenre ? [editingStory.subgenre] : []),
        themes: editingStory.themes ?? [],
        moods: editingStory.moods ?? [],
        tagsInput: editingStory.tags.join(', '),
        language: editingStory.language || 'en',
        rating: editingStory.rating,
        contentWarnings: editingStory.contentWarnings ?? [],
        license: editingStory.license ?? 'all_rights_reserved',
        rightsDeclaration: editingStory.rightsDeclaration ?? '',
        firstPublishedAt: editingStory.firstPublishedAt ?? '',
        publishingTermsAcceptedAt: editingStory.publishingTermsAcceptedAt ?? '',
        dedication: editingStory.dedication ?? '',
        acknowledgments: editingStory.acknowledgments ?? '',
        seriesId: editingStory.seriesId ?? '',
        seriesOrder: editingStory.seriesOrder ?? 1,
        scheduledFor: editingStory.scheduledFor ?? '',
        status: editingStory.status === 'removed' ? 'draft' : editingStory.status,
        visibility: editingStory.visibility,
        coverUrl: editingStory.coverUrl ?? '',
        coverTone: editingStory.coverTone || COVER_TEMPLATES[0].tone,
      });
    } else {
      setForm({ ...EMPTY_FORM, language: locale });
    }
  }, [open, editingStory, locale, user]);

  const primaryGenreDef = genreCatalog.find((g) => g.nameEn === form.primaryGenre);
  const availableSubgenres = primaryGenreDef?.subgenres ?? [];

  const toggleListValue = (
    field: 'genres' | 'subgenres' | 'themes' | 'moods' | 'contentWarnings',
    value: string,
    max: number
  ) => {
    setForm((prev) => {
      const current = prev[field] ?? [];
      if (current.includes(value)) {
        return { ...prev, [field]: current.filter((v) => v !== value) };
      }
      if (current.length >= max) return prev;
      return { ...prev, [field]: [...current, value] };
    });
  };

  const handleFinalSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title.trim()) {
      setStep(2);
      return;
    }
    if (form.visibility === 'public' && !termsAccepted) {
      setTermsError(dict.policy.termsRequiredError);
      setStep(3);
      return;
    }
    setTermsError(null);
    setSaving(true);
    try {
      let acceptedAt = form.publishingTermsAcceptedAt;
      if (termsAccepted && user && !acceptedAt) {
        acceptedAt = await acceptPublishingTerms(user.uid);
      }
      await onSubmit({
        ...form,
        publishingTermsAcceptedAt: acceptedAt || '',
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={editingStory ? t('studio.wizardTitleEdit') : t('studio.wizardTitleNew')}
      maxWidthClass="max-w-2xl"
    >
      <form onSubmit={handleFinalSubmit} className="space-y-5">
        {/* Stepper */}
        <div className="flex items-center gap-2 border-b vellum-divider pb-3 text-xs">
          {([
            [1, t('studio.wizardStepBasics')],
            [2, t('studio.wizardStepClassify')],
            [3, t('studio.wizardStepCover')],
          ] as const).map(([num, label]) => (
            <button
              key={num}
              type="button"
              onClick={() => setStep(num)}
              className={`flex items-center gap-1.5 rounded-full px-3 py-1 transition cursor-pointer ${
                step === num ? 'vellum-accent-soft font-medium' : 'vellum-muted'
              }`}
            >
              <span
                className={`inline-flex h-4 w-4 items-center justify-center rounded-full text-[10px] ${
                  step === num
                    ? 'bg-[var(--vellum-accent)] text-white'
                    : num < step
                      ? 'bg-emerald-500/20 text-emerald-600 dark:text-emerald-400'
                      : 'border vellum-divider'
                }`}
              >
                {num < step ? <Check className="h-2.5 w-2.5" /> : num}
              </span>
              <span className="hidden sm:inline">{label}</span>
            </button>
          ))}
        </div>

        {/* Step 1: Basics & Format */}
        {step === 1 && (
          <div className="space-y-4">
            <div className="space-y-2">
              <div className="text-xs font-medium vellum-muted">{t('studio.wizardFormat')}</div>
              <div className="grid gap-2.5 sm:grid-cols-2">
                {STORY_FORMATS.map((fmt) => {
                  const selected = form.format === fmt;
                  return (
                    <button
                      key={fmt}
                      type="button"
                      onClick={() => setForm((f) => ({ ...f, format: fmt as StoryFormat }))}
                      className={`vellum-radius-md border p-3.5 text-left transition cursor-pointer ${
                        selected
                          ? 'vellum-accent-soft border-[var(--vellum-accent)]'
                          : 'vellum-surface hover:border-[var(--vellum-border-strong)]'
                      }`}
                    >
                      <div className="text-sm font-medium">{formatFormatLabel(fmt)}</div>
                    </button>
                  );
                })}
              </div>
            </div>

            {seriesList.length > 0 && (
              <div className="grid gap-3 border-t vellum-divider pt-3 sm:grid-cols-3">
                <div className="space-y-1 sm:col-span-2">
                  <label htmlFor="wiz-series" className="text-xs font-medium vellum-muted">
                    {t('studio.wizardSeries')}
                  </label>
                  <select
                    id="wiz-series"
                    value={form.seriesId ?? ''}
                    onChange={(e) => setForm((f) => ({ ...f, seriesId: e.target.value }))}
                    className="vellum-surface vellum-radius-sm h-9 w-full px-2.5 text-xs outline-none"
                  >
                    <option value="">{t('common.none')}</option>
                    {seriesList.map((ser) => (
                      <option key={ser.id} value={ser.id}>
                        {ser.title}
                      </option>
                    ))}
                  </select>
                </div>
                {form.seriesId && (
                  <div className="space-y-1">
                    <label htmlFor="wiz-ser-order" className="text-xs font-medium vellum-muted">#</label>
                    <input
                      id="wiz-ser-order"
                      type="number"
                      min={1}
                      max={99}
                      value={form.seriesOrder ?? 1}
                      onChange={(e) =>
                        setForm((f) => ({ ...f, seriesOrder: Math.max(1, Number(e.target.value) || 1) }))
                      }
                      className="vellum-surface vellum-radius-sm h-9 w-full px-2.5 text-xs outline-none"
                    />
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* Step 2: Details, Multi-Genre, Subgenres, Themes, Moods */}
        {step === 2 && (
          <div className="max-h-[58vh] space-y-3.5 overflow-y-auto pr-1">
            <div className="space-y-1">
              <label htmlFor="wiz-title" className="text-xs font-medium vellum-muted">
                {t('studio.wizardStoryTitle')}
              </label>
              <input
                id="wiz-title"
                required
                maxLength={120}
                value={form.title}
                onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
                placeholder={t('studio.wizardStoryTitle')}
                className="vellum-surface vellum-radius-sm h-10 w-full px-3 text-sm outline-none"
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <label htmlFor="wiz-genre" className="text-xs font-medium vellum-muted">
                  {t('studio.wizardPrimaryGenre')}
                </label>
                <select
                  id="wiz-genre"
                  value={form.primaryGenre}
                  onChange={(e) =>
                    setForm((f) => ({
                      ...f,
                      primaryGenre: e.target.value,
                      subgenre: '',
                      genres: Array.from(new Set([e.target.value, ...(f.genres ?? [])])).slice(0, 5),
                    }))
                  }
                  className="vellum-surface vellum-radius-sm h-9 w-full px-2.5 text-xs outline-none"
                >
                  {genreCatalog.map((g) => (
                    <option key={g.id} value={g.nameEn}>
                      {getGenreLabel(g, locale)}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <label htmlFor="wiz-subgenre" className="text-xs font-medium vellum-muted">
                  {t('studio.wizardSubgenres')}
                </label>
                <select
                  id="wiz-subgenre"
                  value={form.subgenre ?? ''}
                  onChange={(e) => setForm((f) => ({ ...f, subgenre: e.target.value }))}
                  className="vellum-surface vellum-radius-sm h-9 w-full px-2.5 text-xs outline-none"
                >
                  <option value="">{t('common.none')}</option>
                  {availableSubgenres.map((sg) => (
                    <option key={sg} value={sg}>
                      {sg}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="text-xs font-medium vellum-muted">{t('studio.wizardAdditionalGenres')}</div>
              <div className="flex flex-wrap gap-1.5">
                {genreCatalog.map((g) => {
                  const active = (form.genres ?? []).includes(g.nameEn);
                  return (
                    <button
                      key={g.id}
                      type="button"
                      onClick={() => toggleListValue('genres', g.nameEn, 5)}
                      className={`vellum-radius-sm border px-2 py-1 text-[11px] transition cursor-pointer ${
                        active
                          ? 'vellum-accent-soft border-[var(--vellum-accent)] font-medium'
                          : 'vellum-surface vellum-muted'
                      }`}
                    >
                      {getGenreLabel(g, locale)}
                    </button>
                  );
                })}
              </div>
            </div>

            {availableSubgenres.length > 0 && (
              <div className="space-y-1.5">
                <div className="text-xs font-medium vellum-muted">{t('studio.wizardSubgenres')}</div>
                <div className="flex flex-wrap gap-1.5">
                  {availableSubgenres.map((sg) => {
                    const active = (form.subgenres ?? []).includes(sg);
                    return (
                      <button
                        key={sg}
                        type="button"
                        onClick={() => toggleListValue('subgenres', sg, 6)}
                        className={`vellum-radius-sm border px-2 py-1 text-[11px] transition cursor-pointer ${
                          active
                            ? 'vellum-accent-soft border-[var(--vellum-accent)] font-medium'
                            : 'vellum-surface vellum-muted'
                        }`}
                      >
                        {sg}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="space-y-1.5">
              <div className="text-xs font-medium vellum-muted">{t('studio.wizardMoods')}</div>
              <div className="flex flex-wrap gap-1.5">
                {MOOD_OPTIONS.map((m) => {
                  const active = (form.moods ?? []).includes(m);
                  return (
                    <button
                      key={m}
                      type="button"
                      onClick={() => toggleListValue('moods', m, 5)}
                      className={`vellum-radius-sm border px-2 py-1 text-[11px] transition cursor-pointer ${
                        active
                          ? 'vellum-accent-soft border-[var(--vellum-accent)] font-medium'
                          : 'vellum-surface vellum-muted'
                      }`}
                    >
                      {m}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="text-xs font-medium vellum-muted">{t('studio.wizardThemes')}</div>
              <div className="flex flex-wrap gap-1.5">
                {THEME_OPTIONS.map((th) => {
                  const active = (form.themes ?? []).includes(th);
                  return (
                    <button
                      key={th}
                      type="button"
                      onClick={() => toggleListValue('themes', th, 6)}
                      className={`vellum-radius-sm border px-2 py-1 text-[11px] transition cursor-pointer ${
                        active
                          ? 'vellum-accent-soft border-[var(--vellum-accent)] font-medium'
                          : 'vellum-surface vellum-muted'
                      }`}
                    >
                      {th}
                    </button>
                  );
                })}
              </div>
            </div>

            {form.format === 'fanfiction' && (
              <div className="space-y-1">
                <label htmlFor="wiz-fandom" className="text-xs font-medium vellum-muted">
                  {t('studio.wizardFandom')}
                </label>
                <input
                  id="wiz-fandom"
                  maxLength={80}
                  value={form.fandom}
                  onChange={(e) => setForm((f) => ({ ...f, fandom: e.target.value }))}
                  className="vellum-surface vellum-radius-sm h-9 w-full px-3 text-xs outline-none"
                />
              </div>
            )}

            <div className="space-y-1">
              <label htmlFor="wiz-synopsis" className="text-xs font-medium vellum-muted">
                {t('studio.wizardSynopsis')}
              </label>
              <textarea
                id="wiz-synopsis"
                rows={3}
                maxLength={2000}
                value={form.synopsis}
                onChange={(e) => setForm((f) => ({ ...f, synopsis: e.target.value }))}
                className="vellum-surface vellum-radius-sm w-full resize-none p-3 text-sm outline-none"
              />
            </div>

            <div className="space-y-1">
              <label htmlFor="wiz-tags" className="text-xs font-medium vellum-muted">
                {t('studio.wizardTags')}
              </label>
              <input
                id="wiz-tags"
                value={form.tagsInput}
                onChange={(e) => setForm((f) => ({ ...f, tagsInput: e.target.value }))}
                placeholder={t('studio.wizardTagsPlaceholder')}
                className="vellum-surface vellum-radius-sm h-9 w-full px-3 text-xs outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <div className="text-xs font-medium vellum-muted">{t('studio.wizardWarnings')}</div>
              <div className="flex flex-wrap gap-1.5">
                {CONTENT_WARNINGS.map((w) => {
                  const active = (form.contentWarnings ?? []).includes(w);
                  return (
                    <button
                      key={w}
                      type="button"
                      onClick={() => toggleListValue('contentWarnings', w, 6)}
                      className={`vellum-radius-sm border px-2.5 py-1 text-[11px] transition cursor-pointer ${
                        active
                          ? 'border-amber-500/50 bg-amber-500/15 text-amber-700 dark:text-amber-300'
                          : 'vellum-surface vellum-muted'
                      }`}
                    >
                      {w}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-1">
              <label htmlFor="wiz-license" className="text-xs font-medium vellum-muted">
                {t('studio.wizardLicense')}
              </label>
              <select
                id="wiz-license"
                value={form.license ?? 'all_rights_reserved'}
                onChange={(e) => setForm((f) => ({ ...f, license: e.target.value as LicenseId }))}
                className="vellum-surface vellum-radius-sm h-9 w-full px-2.5 text-xs outline-none"
              >
                {LICENSE_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label htmlFor="wiz-rights" className="text-xs font-medium vellum-muted">
                {dict.policy.rightsDeclarationLabel}
              </label>
              <input
                id="wiz-rights"
                maxLength={600}
                value={form.rightsDeclaration ?? ''}
                onChange={(e) => setForm((f) => ({ ...f, rightsDeclaration: e.target.value }))}
                placeholder={dict.policy.rightsDeclarationPlaceholder}
                className="vellum-surface vellum-radius-sm h-9 w-full px-3 text-xs outline-none"
              />
              <p className="vellum-soft text-[11px]">{dict.policy.copyrightDisclaimer}</p>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <label htmlFor="wiz-dedication" className="text-xs font-medium vellum-muted">
                  {t('studio.wizardDedication')}
                </label>
                <input
                  id="wiz-dedication"
                  maxLength={400}
                  value={form.dedication ?? ''}
                  onChange={(e) => setForm((f) => ({ ...f, dedication: e.target.value }))}
                  className="vellum-surface vellum-radius-sm h-9 w-full px-3 text-xs outline-none"
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="wiz-ack" className="text-xs font-medium vellum-muted">
                  {t('studio.wizardAcknowledgments')}
                </label>
                <input
                  id="wiz-ack"
                  maxLength={800}
                  value={form.acknowledgments ?? ''}
                  onChange={(e) => setForm((f) => ({ ...f, acknowledgments: e.target.value }))}
                  className="vellum-surface vellum-radius-sm h-9 w-full px-3 text-xs outline-none"
                />
              </div>
            </div>
          </div>
        )}

        {/* Step 3: Cover, Rating, Separate Story Language, Visibility, Schedule */}
        {step === 3 && (
          <div className="space-y-4">
            <div className="space-y-2">
              <div className="text-xs font-medium vellum-muted">{t('studio.wizardCoverTemplates')}</div>
              <div className="grid grid-cols-5 gap-2">
                {COVER_TEMPLATES.map((tpl) => (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => setForm((f) => ({ ...f, coverUrl: tpl.url, coverTone: tpl.tone }))}
                    className={`vellum-radius-sm aspect-[2/3] overflow-hidden border transition cursor-pointer ${
                      form.coverUrl === tpl.url
                        ? 'ring-2 ring-[var(--vellum-accent)] border-transparent'
                        : 'vellum-divider'
                    }`}
                  >
                    <img
                      src={tpl.url}
                      alt={tpl.label}
                      loading="lazy"
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover"
                      style={tpl.cropScale > 1 ? { transform: `scale(${tpl.cropScale})` } : undefined}
                    />
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setForm((f) => ({ ...f, coverUrl: '' }))}
                  className={`vellum-radius-sm flex aspect-[2/3] items-center justify-center border text-[11px] font-medium text-white cursor-pointer ${
                    !form.coverUrl ? 'ring-2 ring-[var(--vellum-accent)] border-transparent' : 'vellum-divider'
                  }`}
                  style={{ backgroundColor: form.coverTone }}
                >
                  Type
                </button>
              </div>
              <div className="flex flex-wrap items-center gap-2 pt-1">
                {COVER_TONES.map((tone) => (
                  <button
                    key={tone.id}
                    type="button"
                    aria-label={tone.label}
                    onClick={() => setForm((f) => ({ ...f, coverTone: tone.id }))}
                    className={`h-6 w-6 rounded-full transition-transform cursor-pointer ${
                      form.coverTone === tone.id
                        ? 'scale-110 ring-2 ring-[var(--vellum-ink)] ring-offset-2 dark:ring-offset-[#15171c]'
                        : ''
                    }`}
                    style={{ backgroundColor: tone.id }}
                  />
                ))}
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <label htmlFor="wiz-rating" className="text-xs font-medium vellum-muted">
                  {t('studio.wizardRating')}
                </label>
                <select
                  id="wiz-rating"
                  value={form.rating}
                  onChange={(e) => setForm((f) => ({ ...f, rating: e.target.value as StoryRating }))}
                  className="vellum-surface vellum-radius-sm h-9 w-full px-2.5 text-xs capitalize outline-none"
                >
                  {STORY_RATINGS.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <label htmlFor="wiz-lang" className="text-xs font-medium vellum-muted">
                  {t('common.storyLanguage')}
                </label>
                <select
                  id="wiz-lang"
                  value={form.language}
                  onChange={(e) => setForm((f) => ({ ...f, language: e.target.value }))}
                  className="vellum-surface vellum-radius-sm h-9 w-full px-2.5 text-xs outline-none"
                >
                  {STORY_LANGUAGE_OPTIONS.map((lang) => (
                    <option key={lang.code} value={lang.code}>
                      {lang.label} ({lang.code})
                    </option>
                  ))}
                </select>
                <p className="vellum-soft text-[11px]">{t('common.storyLanguageNote')}</p>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1">
                <label htmlFor="wiz-status" className="text-xs font-medium vellum-muted">
                  {t('studio.wizardStatus')}
                </label>
                <select
                  id="wiz-status"
                  value={form.status}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, status: e.target.value as Exclude<StoryStatus, 'removed'> }))
                  }
                  className="vellum-surface vellum-radius-sm h-9 w-full px-2.5 text-xs outline-none"
                >
                  <option value="draft">{t('discover.draft')}</option>
                  <option value="ongoing">{t('discover.ongoing')}</option>
                  <option value="completed">{t('discover.completed')}</option>
                  <option value="hiatus">{t('discover.hiatus')}</option>
                </select>
              </div>
              <div className="space-y-1">
                <label htmlFor="wiz-visibility" className="text-xs font-medium vellum-muted">
                  {t('studio.wizardVisibility')}
                </label>
                <select
                  id="wiz-visibility"
                  value={form.visibility}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, visibility: e.target.value as StoryVisibility }))
                  }
                  className="vellum-surface vellum-radius-sm h-9 w-full px-2.5 text-xs capitalize outline-none"
                >
                  {STORY_VISIBILITIES.map((v) => (
                    <option key={v} value={v}>
                      {v}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <label htmlFor="wiz-schedule" className="text-xs font-medium vellum-muted">
                  {t('studio.wizardSchedule')}
                </label>
                <input
                  id="wiz-schedule"
                  type="date"
                  value={form.scheduledFor ?? ''}
                  onChange={(e) => setForm((f) => ({ ...f, scheduledFor: e.target.value }))}
                  className="vellum-surface vellum-radius-sm h-9 w-full px-2.5 text-xs outline-none"
                />
              </div>
            </div>

            {/* Open Literary Publication Policy */}
            <div className="vellum-glass-subtle vellum-radius-md space-y-2.5 p-3.5 text-xs">
              <p className="font-medium">{dict.policy.openBadgeTitle}</p>
              <p className="vellum-muted leading-relaxed">{dict.policy.openBadgeDesc}</p>
              {!user?.emailVerified && form.visibility === 'public' && (
                <p className="text-amber-700 dark:text-amber-300">{dict.policy.verifyEmailNote}</p>
              )}
              <label className="flex items-start gap-2.5 pt-1 cursor-pointer">
                <input
                  type="checkbox"
                  checked={termsAccepted}
                  onChange={(e) => {
                    setTermsAccepted(e.target.checked);
                    if (e.target.checked) setTermsError(null);
                  }}
                  className="mt-0.5 h-4 w-4 accent-[var(--vellum-accent)]"
                />
                <span className="leading-relaxed">{dict.policy.termsAcceptLabel}</span>
              </label>
              {termsError && (
                <p className="text-rose-600 dark:text-rose-400">{termsError}</p>
              )}
              <p className="vellum-soft text-[11px] leading-relaxed">
                {dict.policy.copyrightDisclaimer}
              </p>
            </div>
          </div>
        )}

        <div className="flex items-center justify-between border-t vellum-divider pt-3">
          <div>
            {step > 1 ? (
              <Button variant="ghost" size="sm" type="button" onClick={() => setStep((s) => (s - 1) as 1 | 2)}>
                <ArrowLeft className="h-3.5 w-3.5" />
                {t('common.back')}
              </Button>
            ) : (
              <Button variant="ghost" size="sm" type="button" onClick={onClose}>
                {t('common.cancel')}
              </Button>
            )}
          </div>
          <div className="flex items-center gap-2">
            {step < 3 ? (
              <Button
                variant="primary"
                size="sm"
                type="button"
                onClick={() => {
                  if (step === 2 && !form.title.trim()) return;
                  setStep((s) => (s + 1) as 2 | 3);
                }}
              >
                {t('common.next')}
                <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            ) : (
              <Button variant="primary" size="sm" type="submit" loading={saving}>
                {t('studio.wizardSave')}
              </Button>
            )}
          </div>
        </div>
      </form>
    </Modal>
  );
}
