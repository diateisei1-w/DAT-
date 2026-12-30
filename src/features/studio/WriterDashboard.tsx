import { useEffect, useState } from 'react';
import { BookOpen, Eye, Heart, MessageSquare, RotateCcw, Target, Type, Wallet } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { useI18n } from '../../i18n/I18nContext';
import { Button } from '../../design-system/primitives/Button';
import { DEFAULT_WRITER_GOAL, loadUserGoals, saveUserGoals } from '../../services/goalsService';
import { DEFAULT_PLATFORM_CONFIG, formatMoneyCents, loadPlatformConfig } from '../../services/platformConfigService';
import { formatFormatLabel, formatStatusLabel } from '../../lib/textUtils';
import type { PlatformConfig, Story, WriterGoal } from '../../types/domain';

interface WriterDashboardProps {
  stories: Story[];
  onOpenStory: (story: Story) => void;
}

export function WriterDashboard({ stories, onOpenStory }: WriterDashboardProps) {
  const { user } = useAuth();
  const { notify } = useToast();
  const { t, dict, locale, formatNumber } = useI18n();

  const [goal, setGoal] = useState<WriterGoal>(DEFAULT_WRITER_GOAL);
  const [platformConfig, setPlatformConfig] = useState<PlatformConfig>(DEFAULT_PLATFORM_CONFIG);
  const [savingGoal, setSavingGoal] = useState(false);

  useEffect(() => {
    loadUserGoals(user?.uid ?? null).then((res) => setGoal(res.writerGoal)).catch(() => {});
    loadPlatformConfig().then(setPlatformConfig).catch(() => {});
  }, [user?.uid]);

  const totalReads = stories.reduce((sum, s) => sum + (s.readCount || 0), 0);
  const totalVotes = stories.reduce((sum, s) => sum + (s.voteCount || 0), 0);
  const totalComments = stories.reduce((sum, s) => sum + (s.commentCount || 0), 0);
  const totalWords = stories.reduce((sum, s) => sum + (s.wordCount || 0), 0);
  const totalChapters = stories.reduce((sum, s) => sum + (s.chapterCount || 0), 0);
  const maxReads = Math.max(1, ...stories.map((s) => s.readCount || 0));
  const projectPct = Math.min(100, Math.round((totalWords / Math.max(1, goal.projectWordTarget)) * 100));

  const handleSaveGoal = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingGoal(true);
    try {
      await saveUserGoals(user?.uid ?? null, { writerGoal: goal });
      notify(t('studio.goalsSaved'), 'success');
    } finally {
      setSavingGoal(false);
    }
  };

  const handleResetGoal = async () => {
    setGoal(DEFAULT_WRITER_GOAL);
    await saveUserGoals(user?.uid ?? null, { writerGoal: DEFAULT_WRITER_GOAL });
    notify(t('common.reset'), 'info');
  };

  return (
    <div className="space-y-6">
      {/* KPI row */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        {[
          { label: t('studio.dashboardReads'), value: formatNumber(totalReads), icon: Eye },
          { label: t('studio.dashboardVotes'), value: formatNumber(totalVotes), icon: Heart },
          { label: t('studio.dashboardComments'), value: formatNumber(totalComments), icon: MessageSquare },
          { label: t('studio.dashboardWords'), value: formatNumber(totalWords), icon: Type },
          { label: t('studio.dashboardChapters'), value: formatNumber(totalChapters), icon: BookOpen },
        ].map((stat) => {
          const Icon = stat.icon;
          return (
            <div key={stat.label} className="vellum-glass vellum-radius-md p-4">
              <div className="flex items-center justify-between vellum-muted">
                <span className="text-[11px] font-medium">{stat.label}</span>
                <Icon className="h-3.5 w-3.5 opacity-70" />
              </div>
              <div className="font-display-serif mt-2 text-2xl font-medium vellum-tabular">
                {stat.value}
              </div>
            </div>
          );
        })}
      </div>

      {/* Author Writing Goals */}
      <form onSubmit={handleSaveGoal} className="vellum-glass vellum-radius-md space-y-4 p-5">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h3 className="font-display-serif flex items-center gap-2 text-lg font-medium">
              <Target className="vellum-accent-text h-4 w-4" />
              {t('studio.goalsTitle')}
            </h3>
            <p className="vellum-muted text-xs">{t('studio.goalsSubtitle')}</p>
          </div>
          <Button type="button" variant="ghost" size="sm" onClick={handleResetGoal}>
            <RotateCcw className="h-3.5 w-3.5" />
            {t('studio.goalsReset')}
          </Button>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <label className="space-y-1 text-xs">
            <span className="vellum-muted font-medium">{t('studio.goalsDailyTarget')}</span>
            <input
              type="number"
              min={50}
              max={20000}
              value={goal.dailyWordTarget}
              onChange={(e) =>
                setGoal((g) => ({ ...g, dailyWordTarget: Math.max(50, Number(e.target.value) || 50) }))
              }
              className="vellum-surface vellum-radius-sm h-9 w-full px-3 text-sm vellum-tabular outline-none"
            />
          </label>
          <label className="space-y-1 text-xs">
            <span className="vellum-muted font-medium">{t('studio.goalsProjectTarget')}</span>
            <input
              type="number"
              min={500}
              max={500000}
              value={goal.projectWordTarget}
              onChange={(e) =>
                setGoal((g) => ({ ...g, projectWordTarget: Math.max(500, Number(e.target.value) || 500) }))
              }
              className="vellum-surface vellum-radius-sm h-9 w-full px-3 text-sm vellum-tabular outline-none"
            />
          </label>
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs vellum-muted vellum-tabular">
            <span>{t('studio.goalsCurrentWords')}</span>
            <span>
              {formatNumber(totalWords)} / {formatNumber(goal.projectWordTarget)} ({projectPct}%)
            </span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-black/8 dark:bg-white/10">
            <div
              className="h-full rounded-full vellum-accent-bg transition-[width] duration-300"
              style={{ width: `${projectPct}%` }}
            />
          </div>
        </div>

        <div className="flex justify-end">
          <Button type="submit" variant="primary" size="sm" loading={savingGoal}>
            {t('studio.goalsSave')}
          </Button>
        </div>
      </form>

      {/* Per-story breakdown */}
      <div className="vellum-glass vellum-radius-md overflow-hidden">
        <div className="border-b vellum-divider px-4 py-3 text-xs font-medium vellum-muted">
          {t('studio.dashboardTopStories')}
        </div>
        {stories.length === 0 ? (
          <p className="vellum-muted p-6 text-center text-xs">{t('studio.noStoriesDesc')}</p>
        ) : (
          <div className="divide-y vellum-divider">
            {stories.map((story) => {
              const barPct = Math.round(((story.readCount || 0) / maxReads) * 100);
              return (
                <button
                  key={story.id}
                  type="button"
                  onClick={() => onOpenStory(story)}
                  className="flex w-full flex-col gap-2 px-4 py-3.5 text-left transition hover:bg-black/[0.02] dark:hover:bg-white/[0.03] cursor-pointer"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0">
                      <span className="font-display-serif text-sm font-medium">{story.title}</span>
                      <span className="vellum-soft ml-2 text-[11px]">
                        {formatFormatLabel(story.format)} · {formatStatusLabel(story.status)}
                      </span>
                    </div>
                    <div className="vellum-muted flex items-center gap-3 text-xs vellum-tabular">
                      <span>{formatNumber(story.readCount || 0)} {t('common.reads')}</span>
                      <span>{formatNumber(story.voteCount || 0)} {t('common.votes')}</span>
                      <span>{formatNumber(story.commentCount || 0)} {t('common.comments')}</span>
                    </div>
                  </div>
                  <div className="h-1.5 overflow-hidden rounded-full bg-black/5 dark:bg-white/10">
                    <div
                      className="h-full rounded-full bg-[var(--vellum-accent)] transition-all"
                      style={{ width: `${Math.max(barPct, story.readCount > 0 ? 4 : 0)}%` }}
                    />
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>
      {/* Author Monetization Readiness */}
      <section className="vellum-glass-subtle vellum-radius-md space-y-2 p-5">
        <div className="flex items-center gap-2">
          <Wallet className="vellum-accent-text h-4 w-4" />
          <h3 className="font-display-serif text-lg font-medium">{dict.billing.authorMonetizationTitle}</h3>
        </div>
        <p className="vellum-muted text-xs leading-relaxed">{dict.billing.authorMonetizationSubtitle}</p>
        <p className="vellum-soft text-xs vellum-tabular">
          {dict.billing.commissionNote.replace('{pct}', String(platformConfig.platformCommissionPct))} ·{' '}
          {dict.billing.minPayoutNote.replace(
            '{amount}',
            formatMoneyCents(platformConfig.minimumPayoutCents, platformConfig.plans[0]?.currency ?? 'EUR', locale)
          )}
        </p>
        {!platformConfig.monetizationEnabled && (
          <p className="text-xs text-amber-700 dark:text-amber-300">
            {dict.billing.authorMonetizationPending}
          </p>
        )}
      </section>
    </div>
  );
}
