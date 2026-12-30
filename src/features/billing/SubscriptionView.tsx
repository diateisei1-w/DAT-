import { useEffect, useState } from 'react';
import { Check, CreditCard, Globe, Info, ShieldCheck, Wallet } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useI18n } from '../../i18n/I18nContext';
import { Button } from '../../design-system/primitives/Button';
import {
  DEFAULT_PLATFORM_CONFIG,
  formatMoneyCents,
  loadPlatformConfig,
} from '../../services/platformConfigService';
import {
  calculateAnnualSavingsPct,
  canCheckoutExternally,
  getUserEntitlement,
  listBillingTransactions,
} from '../../services/subscriptionService';
import { formatRelativeDate } from '../../lib/textUtils';
import type {
  AppRoute,
  BillingTransaction,
  PlanInterval,
  PlatformConfig,
  SubscriptionPlanConfig,
  UserEntitlement,
} from '../../types/domain';

interface SubscriptionViewProps {
  onNavigate: (route: AppRoute) => void;
  onSignIn: () => void;
}

export function SubscriptionView({ onNavigate, onSignIn }: SubscriptionViewProps) {
  const { user } = useAuth();
  const { dict: t, locale } = useI18n();

  const [config, setConfig] = useState<PlatformConfig>(DEFAULT_PLATFORM_CONFIG);
  const [entitlement, setEntitlement] = useState<UserEntitlement | null>(null);
  const [transactions, setTransactions] = useState<BillingTransaction[]>([]);
  const [interval, setInterval] = useState<PlanInterval>('monthly');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      const [cfg, ent, txs] = await Promise.all([
        loadPlatformConfig(),
        user ? getUserEntitlement(user.uid) : Promise.resolve(null),
        user ? listBillingTransactions(user.uid) : Promise.resolve([]),
      ]);
      if (!active) return;
      setConfig(cfg);
      setEntitlement(ent);
      setTransactions(txs);
      setLoading(false);
    };
    load();
    return () => {
      active = false;
    };
  }, [user]);

  const checkoutReady = canCheckoutExternally(config);
  const currentTier = entitlement?.tier ?? 'free';

  const getPlanName = (p: SubscriptionPlanConfig) =>
    locale === 'fr' ? p.nameFr : locale === 'es' ? p.nameEs : p.nameEn;

  const getPlanHighlights = (p: SubscriptionPlanConfig) =>
    locale === 'fr' ? p.highlightsFr : locale === 'es' ? p.highlightsEs : p.highlightsEn;

  const regionalNotice =
    locale === 'fr'
      ? config.regionalNoticeFr
      : locale === 'es'
        ? config.regionalNoticeEs
        : config.regionalNoticeEn;

  return (
    <div className="mx-auto max-w-5xl space-y-8 px-4 py-6 sm:px-6 sm:py-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="max-w-2xl">
          <h1 className="font-display-serif text-3xl font-medium">{t.billing.title}</h1>
          <p className="vellum-muted mt-1 text-sm leading-relaxed">{t.billing.subtitle}</p>
        </div>
        <div className="vellum-glass vellum-radius-sm inline-flex p-1">
          <button
            type="button"
            onClick={() => setInterval('monthly')}
            className={`vellum-radius-sm px-3 py-1.5 text-xs font-medium transition cursor-pointer ${
              interval === 'monthly' ? 'vellum-accent-bg' : 'vellum-muted hover:text-[var(--vellum-ink)]'
            }`}
          >
            {t.billing.intervalMonthly}
          </button>
          <button
            type="button"
            onClick={() => setInterval('annual')}
            className={`vellum-radius-sm px-3 py-1.5 text-xs font-medium transition cursor-pointer ${
              interval === 'annual' ? 'vellum-accent-bg' : 'vellum-muted hover:text-[var(--vellum-ink)]'
            }`}
          >
            {t.billing.intervalAnnual}
          </button>
        </div>
      </div>

      {/* Honest Gateway Readiness Banner */}
      {!checkoutReady && (
        <div className="vellum-glass-subtle vellum-radius-md flex items-start gap-3 border border-amber-500/30 bg-amber-500/5 p-4 text-xs">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
          <div className="space-y-1">
            <p className="font-medium text-[var(--vellum-ink)]">{t.billing.providerPendingTitle}</p>
            <p className="vellum-muted leading-relaxed">{t.billing.providerPendingBody}</p>
          </div>
        </div>
      )}

      {/* Active Plan Summary */}
      {user && (
        <div className="vellum-glass vellum-radius-md flex flex-wrap items-center justify-between gap-4 p-5">
          <div className="space-y-1">
            <p className="vellum-soft text-xs font-medium">{t.billing.currentPlan}</p>
            <div className="flex items-center gap-2.5">
              <span className="font-display-serif text-xl font-medium capitalize">
                {getPlanName(config.plans.find((p) => p.id === currentTier) ?? config.plans[0])}
              </span>
              <span className="vellum-muted text-xs">
                · {entitlement?.status === 'active' ? t.billing.statusActive : entitlement?.status === 'canceled' ? t.billing.statusCanceled : t.billing.statusFree}
              </span>
            </div>
            <p className="vellum-soft text-xs">{t.billing.cancelRenewalNote}</p>
          </div>
          <Button variant="glass" size="sm" onClick={() => onNavigate({ view: 'offline' })}>
            {t.offline.openManager}
          </Button>
        </div>
      )}

      {/* Plans Comparison Grid */}
      {loading ? (
        <div className="grid gap-4 md:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <div key={i} className="vellum-skeleton vellum-radius-md h-80" />
          ))}
        </div>
      ) : (
        <div className="grid gap-5 md:grid-cols-3">
          {config.plans
            .filter((p) => p.active)
            .map((plan) => {
              const isCurrent = user ? currentTier === plan.id : plan.id === 'free';
              const priceCents =
                interval === 'annual' ? plan.annualPriceCents : plan.monthlyPriceCents;
              const savings = calculateAnnualSavingsPct(plan.monthlyPriceCents, plan.annualPriceCents);

              return (
                <section
                  key={plan.id}
                  className={`vellum-glass vellum-radius-lg flex flex-col justify-between p-6 ${
                    plan.id === 'supporter' ? 'ring-1 ring-[var(--vellum-accent)]/40' : ''
                  }`}
                >
                  <div className="space-y-4">
                    <div>
                      <h2 className="font-display-serif text-xl font-medium">{getPlanName(plan)}</h2>
                      <div className="mt-2 flex items-baseline gap-2">
                        <span className="font-display-serif text-3xl font-medium vellum-tabular">
                          {formatMoneyCents(priceCents, plan.currency, locale)}
                        </span>
                        {priceCents > 0 && (
                          <span className="vellum-muted text-xs">
                            / {interval === 'annual' ? t.billing.intervalAnnual.toLowerCase() : t.billing.intervalMonthly.toLowerCase()}
                          </span>
                        )}
                      </div>
                      {interval === 'annual' && savings > 0 && (
                        <p className="vellum-accent-text mt-1 text-xs font-medium vellum-tabular">
                          {t.billing.savePct.replace('{pct}', String(savings))}
                        </p>
                      )}
                      {plan.trialDays > 0 && (
                        <p className="vellum-soft mt-1 text-xs">
                          {t.billing.trialLabel.replace('{days}', String(plan.trialDays))}
                        </p>
                      )}
                    </div>

                    <p className="vellum-muted border-t vellum-divider pt-3 text-xs vellum-tabular">
                      {t.billing.offlineQuota.replace('{count}', String(plan.offlineStoryLimit))}
                    </p>

                    <ul className="space-y-2.5 text-xs leading-relaxed">
                      {getPlanHighlights(plan).map((item) => (
                        <li key={item} className="flex items-start gap-2">
                          <Check className="vellum-accent-text mt-0.5 h-3.5 w-3.5 shrink-0" />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="mt-6 pt-4 border-t vellum-divider">
                    {isCurrent ? (
                      <Button variant="glass" size="md" className="w-full" disabled>
                        <ShieldCheck className="h-4 w-4" />
                        {t.billing.currentPlan}
                      </Button>
                    ) : !user ? (
                      <Button variant="outline" size="md" className="w-full" onClick={onSignIn}>
                        {t.common.signIn}
                      </Button>
                    ) : (
                      <Button variant="outline" size="md" className="w-full" disabled={!checkoutReady}>
                        <CreditCard className="h-4 w-4" />
                        {t.billing.selectPlanLabel}
                      </Button>
                    )}
                  </div>
                </section>
              );
            })}
        </div>
      )}

      <p className="vellum-soft text-center text-xs">{t.billing.freeForeverNote}</p>

      {/* Author Monetization Readiness */}
      <section className="vellum-glass-subtle vellum-radius-md space-y-2 p-5">
        <div className="flex items-center gap-2">
          <Wallet className="vellum-accent-text h-4 w-4" />
          <h2 className="font-display-serif text-lg font-medium">{t.billing.authorMonetizationTitle}</h2>
        </div>
        <p className="vellum-muted text-xs leading-relaxed">{t.billing.authorMonetizationSubtitle}</p>
        <p className="vellum-soft text-xs vellum-tabular">
          {t.billing.commissionNote.replace('{pct}', String(config.platformCommissionPct))} ·{' '}
          {t.billing.minPayoutNote.replace(
            '{amount}',
            formatMoneyCents(config.minimumPayoutCents, config.plans[0]?.currency ?? 'EUR', locale)
          )}
        </p>
        {!config.monetizationEnabled && (
          <p className="text-xs text-amber-700 dark:text-amber-300">
            {t.billing.authorMonetizationPending}
          </p>
        )}
      </section>

      {/* Billing History */}
      {user && (
        <section className="vellum-glass-subtle vellum-radius-md space-y-3 p-5">
          <h2 className="font-display-serif text-lg font-medium">{t.billing.historyTitle}</h2>
          {transactions.length === 0 ? (
            <p className="vellum-muted text-xs">{t.billing.historyEmpty}</p>
          ) : (
            <div className="divide-y vellum-divider">
              {transactions.map((tx) => (
                <div key={tx.id} className="flex flex-wrap items-center justify-between gap-3 py-2.5 text-xs">
                  <div>
                    <p className="font-medium">{tx.description}</p>
                    <p className="vellum-soft capitalize">
                      {tx.provider} · {tx.status} · {formatRelativeDate(tx.createdAt)}
                    </p>
                  </div>
                  <span className="font-mono font-medium vellum-tabular">
                    {formatMoneyCents(tx.amountCents, tx.currency, locale)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Regional & Legal Notice */}
      <section className="vellum-glass-subtle vellum-radius-md space-y-2 p-5 text-xs">
        <div className="flex items-center gap-2 font-medium">
          <Globe className="vellum-muted h-3.5 w-3.5" />
          <span>{t.billing.regionalNoticeTitle}</span>
        </div>
        <p className="vellum-muted leading-relaxed">{regionalNotice}</p>
        <p className="vellum-soft">
          {config.availableRegions.join(' · ')}
        </p>
      </section>
    </div>
  );
}
