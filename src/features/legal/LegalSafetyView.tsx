import { useCallback, useEffect, useState } from 'react';
import { BookOpen, Copyright, FileText, Info, Scale, ShieldCheck } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { useI18n } from '../../i18n/I18nContext';
import { Button } from '../../design-system/primitives/Button';
import { CONTENT_WARNINGS } from '../../config/validationConstants';
import { DEFAULT_PLATFORM_CONFIG, loadPlatformConfig } from '../../services/platformConfigService';
import { listMyCopyrightReports, submitCopyrightReport } from '../../services/copyrightService';
import { loadSafetyPrefs, saveSafetyPrefs } from '../../services/safetyService';
import { formatRelativeDate } from '../../lib/textUtils';
import { getFriendlyErrorMessage } from '../../lib/firestoreErrors';
import type {
  CopyrightClaimType,
  CopyrightReport,
  PlatformConfig,
  SafetyPreferences,
  StoryRating,
} from '../../types/domain';

type LegalTab = 'terms' | 'privacy' | 'guidelines' | 'copyright' | 'safety' | 'report';

interface LegalSafetyViewProps {
  initialSection?: LegalTab;
  onSignIn: () => void;
}

export function LegalSafetyView({ initialSection = 'terms', onSignIn }: LegalSafetyViewProps) {
  const { user, profile } = useAuth();
  const { notify } = useToast();
  const { dict: t } = useI18n();

  const [tab, setTab] = useState<LegalTab>(initialSection);
  const [config, setConfig] = useState<PlatformConfig>(DEFAULT_PLATFORM_CONFIG);
  const [safety, setSafety] = useState<SafetyPreferences>(() => loadSafetyPrefs());
  const [myClaims, setMyClaims] = useState<CopyrightReport[]>([]);

  // Copyright / appeal form state
  const [claimType, setClaimType] = useState<CopyrightClaimType>('infringement');
  const [claimantName, setClaimantName] = useState('');
  const [claimantEmail, setClaimantEmail] = useState('');
  const [targetStoryId, setTargetStoryId] = useState('');
  const [targetStoryTitle, setTargetStoryTitle] = useState('');
  const [originalWorkRef, setOriginalWorkRef] = useState('');
  const [statement, setStatement] = useState('');
  const [goodFaith, setGoodFaith] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const loadData = useCallback(async () => {
    const cfg = await loadPlatformConfig();
    setConfig(cfg);
    if (user) {
      const claims = await listMyCopyrightReports(user.uid);
      setMyClaims(claims);
      setClaimantName((prev) => prev || profile?.displayName || '');
      setClaimantEmail((prev) => prev || user.email || '');
    }
  }, [user, profile?.displayName]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleSaveSafety = (next: SafetyPreferences) => {
    setSafety(next);
    saveSafetyPrefs(next);
    notify(t.legal.safetySaved, 'success');
  };

  const toggleHiddenWarning = (warning: string) => {
    const exists = safety.hiddenWarnings.includes(warning);
    const nextWarnings = exists
      ? safety.hiddenWarnings.filter((w) => w !== warning)
      : [...safety.hiddenWarnings, warning];
    handleSaveSafety({ ...safety, hiddenWarnings: nextWarnings });
  };

  const handleSubmitClaim = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return onSignIn();
    setSubmitting(true);
    try {
      const created = await submitCopyrightReport({
        claimantId: user.uid,
        claimantName,
        claimantEmail,
        type: claimType,
        targetStoryId,
        targetStoryTitle,
        originalWorkRef,
        statement,
        goodFaithConfirmed: goodFaith,
      });
      setMyClaims((prev) => [created, ...prev]);
      setTargetStoryId('');
      setTargetStoryTitle('');
      setOriginalWorkRef('');
      setStatement('');
      setGoodFaith(false);
      notify(t.legal.claimSubmitted, 'success');
    } catch (err) {
      notify(getFriendlyErrorMessage(err), 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-6 sm:px-6 sm:py-8">
      <div>
        <h1 className="font-display-serif text-3xl font-medium">{t.legal.title}</h1>
        <p className="vellum-muted mt-1 text-sm">{t.legal.subtitle}</p>
      </div>

      {/* Explicit Legal Disclaimer */}
      <div className="vellum-glass-subtle vellum-radius-md flex items-start gap-3 border border-amber-500/30 bg-amber-500/5 p-4 text-xs">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
        <p className="vellum-muted leading-relaxed">{t.legal.disclaimerBanner}</p>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-1 overflow-x-auto border-b vellum-divider">
        {([
          ['terms', t.legal.tabTerms, FileText],
          ['privacy', t.legal.tabPrivacy, ShieldCheck],
          ['guidelines', t.legal.tabGuidelines, BookOpen],
          ['copyright', t.legal.tabCopyright, Copyright],
          ['safety', t.legal.tabSafety, ShieldCheck],
          ['report', t.legal.tabReport, Scale],
        ] as const).map(([key, label, Icon]) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={`inline-flex shrink-0 items-center gap-1.5 border-b-2 px-3.5 py-2.5 text-sm whitespace-nowrap transition cursor-pointer ${
              tab === key
                ? 'border-[var(--vellum-accent)] font-medium text-[var(--vellum-ink)]'
                : 'border-transparent vellum-muted hover:text-[var(--vellum-ink)]'
            }`}
          >
            <Icon className="h-3.5 w-3.5" />
            {label}
          </button>
        ))}
      </div>

      {tab === 'terms' && (
        <section className="vellum-glass vellum-radius-md space-y-3 p-6 text-sm leading-relaxed">
          <p className="vellum-soft text-xs">
            {t.legal.termsUpdated.replace('{date}', config.termsLastUpdated)}
          </p>
          <p>{t.legal.termsBody}</p>
        </section>
      )}

      {tab === 'privacy' && (
        <section className="vellum-glass vellum-radius-md space-y-3 p-6 text-sm leading-relaxed">
          <p>{t.legal.privacyBody}</p>
          <p className="vellum-muted text-xs">
            {t.legal.contactLabel}: {config.privacyContactEmail}
          </p>
        </section>
      )}

      {tab === 'guidelines' && (
        <section className="vellum-glass vellum-radius-md space-y-4 p-6 text-sm leading-relaxed">
          <div>
            <h2 className="font-display-serif text-xl font-medium">{t.policy.openBadgeTitle}</h2>
            <p className="vellum-muted mt-1 text-xs leading-relaxed">{t.policy.openBadgeDesc}</p>
          </div>
          <p>{t.legal.guidelinesBody}</p>
          <div className="border-t vellum-divider pt-4">
            <h3 className="text-sm font-medium">{t.policy.rulesTitle}</h3>
            <ul className="vellum-muted mt-2 space-y-1.5 text-xs leading-relaxed">
              <li>{t.policy.ruleCopyright}</li>
              <li>{t.policy.rulePlagiarism}</li>
              <li>{t.policy.ruleIllegal}</li>
              <li>{t.policy.ruleHarassment}</li>
              <li>{t.policy.ruleMinorSafety}</li>
              <li>{t.policy.ruleAgeRestricted}</li>
              <li>{t.policy.ruleImpersonation}</li>
              <li>{t.policy.ruleLaws}</li>
            </ul>
          </div>
        </section>
      )}

      {tab === 'copyright' && (
        <section className="vellum-glass vellum-radius-md space-y-4 p-6 text-sm leading-relaxed">
          <p>{t.legal.copyrightBody}</p>
          <p className="vellum-muted text-xs leading-relaxed">{t.policy.copyrightDisclaimer}</p>
          <p className="vellum-muted text-xs">
            {t.legal.contactLabel}: {config.copyrightAgentEmail}
          </p>
          <Button variant="primary" size="sm" onClick={() => setTab('report')}>
            {t.legal.tabReport}
          </Button>
        </section>
      )}

      {tab === 'safety' && (
        <section className="vellum-glass vellum-radius-md space-y-5 p-6">
          <div>
            <h2 className="font-display-serif text-xl font-medium">{t.legal.sectionAgeFilter}</h2>
            <p className="vellum-muted mt-1 text-xs">{t.legal.sectionAgeFilterDesc}</p>
          </div>
          <p className="vellum-muted text-xs leading-relaxed">{t.legal.safetyBody}</p>

          <div className="space-y-2">
            <label htmlFor="safety-rating" className="vellum-muted text-xs font-medium">
              {t.legal.maxRatingLabel}
            </label>
            <select
              id="safety-rating"
              value={safety.parentalLockEnabled ? 'teen' : safety.maxRating}
              disabled={safety.parentalLockEnabled}
              onChange={(e) =>
                handleSaveSafety({ ...safety, maxRating: e.target.value as StoryRating })
              }
              className="vellum-surface vellum-radius-sm h-10 w-full px-3 text-xs outline-none"
            >
              <option value="everyone">{t.legal.ratingEveryone}</option>
              <option value="teen">{t.legal.ratingTeen}</option>
              <option value="mature">{t.legal.ratingMature}</option>
            </select>
          </div>

          <div className="divide-y vellum-divider">
            <label className="flex items-center justify-between gap-4 py-3 text-sm cursor-pointer">
              <span>{t.legal.parentalLockLabel}</span>
              <input
                type="checkbox"
                checked={safety.parentalLockEnabled}
                onChange={(e) =>
                  handleSaveSafety({ ...safety, parentalLockEnabled: e.target.checked })
                }
                className="h-4 w-4 accent-[var(--vellum-accent)]"
              />
            </label>
            <label className="flex items-center justify-between gap-4 py-3 text-sm cursor-pointer">
              <div>
                <span className="block">{t.policy.minorAccountLabel}</span>
                <span className="vellum-soft block text-xs">{t.policy.minorAccountHint}</span>
              </div>
              <input
                type="checkbox"
                checked={Boolean(safety.isMinorAccount)}
                onChange={(e) =>
                  handleSaveSafety({ ...safety, isMinorAccount: e.target.checked })
                }
                className="h-4 w-4 accent-[var(--vellum-accent)]"
              />
            </label>
            <label className="flex items-center justify-between gap-4 py-3 text-sm cursor-pointer">
              <span>{t.legal.hideMatureCoversLabel}</span>
              <input
                type="checkbox"
                checked={safety.hideMatureCovers}
                onChange={(e) =>
                  handleSaveSafety({ ...safety, hideMatureCovers: e.target.checked })
                }
                className="h-4 w-4 accent-[var(--vellum-accent)]"
              />
            </label>
          </div>

          <div className="space-y-2">
            <div className="vellum-muted text-xs font-medium">{t.legal.hiddenWarningsLabel}</div>
            <div className="flex flex-wrap gap-2">
              {CONTENT_WARNINGS.map((w) => {
                const blocked = safety.hiddenWarnings.includes(w);
                return (
                  <button
                    key={w}
                    type="button"
                    onClick={() => toggleHiddenWarning(w)}
                    className={`vellum-radius-sm border px-3 py-1.5 text-xs transition cursor-pointer ${
                      blocked
                        ? 'vellum-accent-bg border-transparent'
                        : 'vellum-surface vellum-muted'
                    }`}
                  >
                    {w}
                  </button>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {tab === 'report' && (
        <div className="space-y-6">
          <form onSubmit={handleSubmitClaim} className="vellum-glass vellum-radius-md space-y-4 p-6">
            <div>
              <h2 className="font-display-serif text-xl font-medium">{t.legal.reportTitle}</h2>
              <p className="vellum-muted text-xs">{t.legal.reportSubtitle}</p>
            </div>

            {!user && (
              <div className="vellum-surface vellum-radius-sm flex flex-wrap items-center justify-between gap-3 p-3 text-xs">
                <span>{t.story.signInRequired}</span>
                <Button variant="primary" size="sm" type="button" onClick={onSignIn}>
                  {t.common.signIn}
                </Button>
              </div>
            )}

            <div className="grid gap-3 sm:grid-cols-2">
              <label className="space-y-1 text-xs">
                <span className="vellum-muted font-medium">{t.legal.claimTypeLabel}</span>
                <select
                  value={claimType}
                  onChange={(e) => setClaimType(e.target.value as CopyrightClaimType)}
                  className="vellum-surface vellum-radius-sm h-9 w-full px-3 outline-none"
                >
                  <option value="infringement">{t.legal.claimInfringement}</option>
                  <option value="counter_notice">{t.legal.claimCounter}</option>
                  <option value="attribution_appeal">{t.legal.claimAttribution}</option>
                </select>
              </label>
              <label className="space-y-1 text-xs">
                <span className="vellum-muted font-medium">{t.legal.targetStoryId}</span>
                <input
                  required
                  value={targetStoryId}
                  onChange={(e) => setTargetStoryId(e.target.value)}
                  className="vellum-surface vellum-radius-sm h-9 w-full px-3 outline-none"
                />
              </label>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <label className="space-y-1 text-xs">
                <span className="vellum-muted font-medium">{t.legal.claimantName}</span>
                <input
                  required
                  value={claimantName}
                  onChange={(e) => setClaimantName(e.target.value)}
                  className="vellum-surface vellum-radius-sm h-9 w-full px-3 outline-none"
                />
              </label>
              <label className="space-y-1 text-xs">
                <span className="vellum-muted font-medium">{t.legal.claimantEmail}</span>
                <input
                  type="email"
                  required
                  value={claimantEmail}
                  onChange={(e) => setClaimantEmail(e.target.value)}
                  className="vellum-surface vellum-radius-sm h-9 w-full px-3 outline-none"
                />
              </label>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <label className="space-y-1 text-xs">
                <span className="vellum-muted font-medium">{t.legal.targetStoryTitle}</span>
                <input
                  value={targetStoryTitle}
                  onChange={(e) => setTargetStoryTitle(e.target.value)}
                  className="vellum-surface vellum-radius-sm h-9 w-full px-3 outline-none"
                />
              </label>
              <label className="space-y-1 text-xs">
                <span className="vellum-muted font-medium">{t.legal.originalWorkRef}</span>
                <input
                  value={originalWorkRef}
                  onChange={(e) => setOriginalWorkRef(e.target.value)}
                  className="vellum-surface vellum-radius-sm h-9 w-full px-3 outline-none"
                />
              </label>
            </div>

            <label className="block space-y-1 text-xs">
              <span className="vellum-muted font-medium">{t.legal.statementLabel}</span>
              <textarea
                rows={4}
                required
                minLength={20}
                maxLength={2000}
                value={statement}
                onChange={(e) => setStatement(e.target.value)}
                className="vellum-surface vellum-radius-sm w-full resize-none p-3 outline-none"
              />
            </label>

            <label className="flex items-start gap-2.5 text-xs cursor-pointer">
              <input
                type="checkbox"
                checked={goodFaith}
                onChange={(e) => setGoodFaith(e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-[var(--vellum-accent)]"
              />
              <span>{t.legal.goodFaithLabel}</span>
            </label>

            <div className="flex justify-end">
              <Button type="submit" variant="primary" size="sm" loading={submitting} disabled={!user}>
                {t.legal.submitClaim}
              </Button>
            </div>
          </form>

          {user && (
            <section className="vellum-glass-subtle vellum-radius-md space-y-3 p-5">
              <h3 className="font-display-serif text-lg font-medium">{t.legal.myClaimsTitle}</h3>
              {myClaims.length === 0 ? (
                <p className="vellum-muted text-xs">{t.legal.myClaimsEmpty}</p>
              ) : (
                <div className="divide-y vellum-divider">
                  {myClaims.map((c) => (
                    <div key={c.id} className="space-y-1 py-3 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-medium">{c.targetStoryTitle || c.targetStoryId}</span>
                        <span className="vellum-soft capitalize">
                          {c.type} · {c.status} · {formatRelativeDate(c.createdAt)}
                        </span>
                      </div>
                      {c.resolutionNote && (
                        <p className="vellum-muted">{c.resolutionNote}</p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}
        </div>
      )}
    </div>
  );
}
