import { useState } from 'react';
import { Check, Feather } from 'lucide-react';
import { DETAILED_GENRE_TAXONOMY } from '../../config/validationConstants';
import { useI18n } from '../../i18n/I18nContext';
import { getGenreLabel } from '../../services/genreService';
import { Button } from '../../design-system/primitives/Button';
import { Modal } from '../../design-system/primitives/Modal';
import { updatePublicProfile } from '../../services/profileService';
import { getFriendlyErrorMessage } from '../../lib/firestoreErrors';
import type { PublicProfile } from '../../types/domain';

interface WriterOnboardingModalProps {
  open: boolean;
  profile: PublicProfile;
  onClose: () => void;
  onComplete: (createFirstStory: boolean) => void;
  onRefreshProfile: () => Promise<void>;
  notify: (msg: string, tone?: 'info' | 'success' | 'error') => void;
}

export function WriterOnboardingModal({
  open,
  profile,
  onClose,
  onComplete,
  onRefreshProfile,
  notify,
}: WriterOnboardingModalProps) {
  const { t, locale } = useI18n();
  const [penName, setPenName] = useState(profile.penName || profile.displayName);
  const [bio, setBio] = useState(profile.bio || '');
  const [favoriteGenres, setFavoriteGenres] = useState<string[]>(profile.favoriteGenres ?? []);
  const [writingInterests, setWritingInterests] = useState(profile.writingInterests || '');
  const [saving, setSaving] = useState(false);

  const toggleGenre = (genre: string) => {
    setFavoriteGenres((prev) =>
      prev.includes(genre) ? prev.filter((g) => g !== genre) : prev.length < 5 ? [...prev, genre] : prev
    );
  };

  const handleSave = async (createFirstStory: boolean) => {
    if (!penName.trim()) {
      notify(t('common.required'), 'error');
      return;
    }
    setSaving(true);
    try {
      await updatePublicProfile(profile.uid, {
        isWriter: true,
        penName: penName.trim().slice(0, 60),
        bio: bio.trim().slice(0, 500),
        favoriteGenres,
        writingInterests: writingInterests.trim().slice(0, 400),
      });
      await onRefreshProfile();
      notify(t('common.saved'), 'success');
      onComplete(createFirstStory);
    } catch (err) {
      notify(getFriendlyErrorMessage(err), 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title={t('studio.onboardingTitle')} maxWidthClass="max-w-xl">
      <div className="space-y-4">
        <div className="vellum-accent-soft vellum-radius-md flex items-start gap-3 p-3.5 text-xs">
          <Feather className="vellum-accent-text mt-0.5 h-4 w-4 shrink-0" />
          <p className="leading-relaxed">{t('studio.onboardingSubtitle')}</p>
        </div>

        <div className="space-y-1">
          <label htmlFor="wo-pen-name" className="text-xs font-medium vellum-muted">
            {t('studio.onboardingPenName')}
          </label>
          <input
            id="wo-pen-name"
            required
            maxLength={60}
            value={penName}
            onChange={(e) => setPenName(e.target.value)}
            placeholder={t('studio.onboardingPenNamePlaceholder')}
            className="vellum-surface vellum-radius-sm h-10 w-full px-3 text-sm outline-none"
          />
        </div>

        <div className="space-y-1">
          <label htmlFor="wo-bio" className="text-xs font-medium vellum-muted">
            {t('studio.onboardingBio')}
          </label>
          <textarea
            id="wo-bio"
            rows={2}
            maxLength={500}
            value={bio}
            onChange={(e) => setBio(e.target.value)}
            placeholder={t('studio.onboardingBioPlaceholder')}
            className="vellum-surface vellum-radius-sm w-full resize-none p-3 text-sm outline-none"
          />
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium vellum-muted">{t('studio.onboardingGenres')}</span>
            <span className="vellum-soft vellum-tabular">{favoriteGenres.length}/5</span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {DETAILED_GENRE_TAXONOMY.map((g) => {
              const active = favoriteGenres.includes(g.nameEn);
              return (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => toggleGenre(g.nameEn)}
                  className={`vellum-radius-sm inline-flex items-center gap-1 border px-2.5 py-1 text-xs transition cursor-pointer ${
                    active
                      ? 'vellum-accent-soft border-[var(--vellum-accent)] font-medium'
                      : 'vellum-surface hover:border-[var(--vellum-border-strong)]'
                  }`}
                >
                  {active && <Check className="h-3 w-3" />}
                  {getGenreLabel(g, locale)}
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-1">
          <label htmlFor="wo-interests" className="text-xs font-medium vellum-muted">
            {t('studio.onboardingInterests')}
          </label>
          <input
            id="wo-interests"
            maxLength={400}
            value={writingInterests}
            onChange={(e) => setWritingInterests(e.target.value)}
            placeholder={t('studio.onboardingInterestsPlaceholder')}
            className="vellum-surface vellum-radius-sm h-9 w-full px-3 text-xs outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 border-t vellum-divider pt-3">
          <Button variant="ghost" size="sm" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button variant="outline" size="sm" loading={saving} onClick={() => handleSave(false)}>
            {t('common.save')}
          </Button>
          <Button variant="primary" size="sm" loading={saving} onClick={() => handleSave(true)}>
            {t('studio.onboardingStart')}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
