import { useCallback, useEffect, useState } from 'react';
import {
  Ban,
  Bell,
  Download,
  Feather,
  Globe,
  Laptop,
  RotateCcw,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { usePreferences } from '../../context/PreferencesContext';
import { useToast } from '../../context/ToastContext';
import { useI18n } from '../../i18n/I18nContext';
import { LOCALE_OPTIONS, type Locale } from '../../i18n/types';
import { Button } from '../../design-system/primitives/Button';
import { EmptyState } from '../../design-system/primitives/Feedback';
import { listConnectedDevices, revokeDeviceSession } from '../../services/authService';
import { updatePrivacySettings } from '../../services/profileService';
import {
  DEFAULT_NOTIFICATION_PREFS,
  loadNotificationPrefs,
  saveNotificationPrefs,
} from '../../services/notificationService';
import { resetReadingPreferences } from '../../services/goalsService';
import { listBlockedUsers, unblockUser } from '../../services/blockService';
import { clearOfflineChapters } from '../../services/readerToolsService';
import { clearAllOfflineReading, getOfflineStorageSummary } from '../../services/offlineDb';
import { listLibraryEntries } from '../../services/libraryService';
import { listStoriesByAuthor } from '../../services/storyService';
import { formatRelativeDate } from '../../lib/textUtils';
import { getFriendlyErrorMessage } from '../../lib/firestoreErrors';
import type { PerformanceMode } from '../../types/customization';
import type {
  AppRoute,
  BlockedUser,
  DeviceSession,
  DmPolicy,
  NotificationPrefs,
} from '../../types/domain';

interface SettingsViewProps {
  onNavigate?: (route: AppRoute) => void;
  onOpenCustomize: () => void;
  onSignIn: () => void;
}

export function SettingsView({ onNavigate, onOpenCustomize, onSignIn }: SettingsViewProps) {
  const { user, profile, account, refreshProfile } = useAuth();
  const { prefs, updateScope } = usePreferences();
  const { notify } = useToast();
  const { dict: t, locale, setLocale } = useI18n();

  const [devices, setDevices] = useState<DeviceSession[]>([]);
  const [blocked, setBlocked] = useState<BlockedUser[]>([]);
  const [offlineCount, setOfflineCount] = useState(0);
  const [dmPolicy, setDmPolicy] = useState<DmPolicy>('everyone');
  const [showOnline, setShowOnline] = useState(false);
  const [emailDigest, setEmailDigest] = useState(false);
  const [notifPrefs, setNotifPrefs] = useState<NotificationPrefs | null>(null);
  const [saving, setSaving] = useState(false);
  const [savingNotifs, setSavingNotifs] = useState(false);
  const [exporting, setExporting] = useState(false);

  const loadExtras = useCallback(async () => {
    getOfflineStorageSummary()
      .then((sum) => setOfflineCount(sum.chapterCount))
      .catch(() => setOfflineCount(0));
    if (!user) return;
    try {
      const [devList, blockList, nPrefs] = await Promise.all([
        listConnectedDevices(user.uid).catch(() => []),
        listBlockedUsers(user.uid).catch(() => []),
        loadNotificationPrefs(user.uid),
      ]);
      setDevices(devList);
      setBlocked(blockList);
      setNotifPrefs(nPrefs);
    } catch {
      // Quiet fallback
    }
  }, [user]);

  useEffect(() => {
    if (account) {
      setDmPolicy(account.dmPolicy ?? (account.allowDirectMessages ? 'everyone' : 'none'));
      setShowOnline(Boolean(account.showOnlineStatus));
      setEmailDigest(Boolean(account.emailDigest));
    }
    loadExtras();
  }, [account, loadExtras]);

  if (!user) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16">
        <EmptyState
          icon={<ShieldCheck className="h-8 w-8" />}
          title={t.settings.signInTitle}
          description={t.settings.signInDesc}
          actionLabel={t.common.signIn}
          onAction={onSignIn}
        />
      </div>
    );
  }

  const handleSavePrivacy = async () => {
    setSaving(true);
    try {
      await updatePrivacySettings(user.uid, {
        allowDirectMessages: dmPolicy !== 'none',
        dmPolicy,
        showOnlineStatus: showOnline,
        emailDigest,
      });
      await refreshProfile();
      notify(t.settings.savedMessage, 'success');
    } catch (err) {
      notify(getFriendlyErrorMessage(err), 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveNotifPrefs = async () => {
    if (!notifPrefs) return;
    setSavingNotifs(true);
    try {
      await saveNotificationPrefs(notifPrefs);
      notify(t.settings.savedMessage, 'success');
    } catch (err) {
      notify(getFriendlyErrorMessage(err), 'error');
    } finally {
      setSavingNotifs(false);
    }
  };

  const handleResetRecommendations = async () => {
    try {
      await resetReadingPreferences(user.uid);
      notify(t.discover.recommendedResetDone, 'info');
    } catch (err) {
      notify(getFriendlyErrorMessage(err), 'error');
    }
  };

  const handleUnblock = async (targetUid: string) => {
    try {
      await unblockUser(user.uid, targetUid);
      setBlocked((prev) => prev.filter((b) => b.blockedUid !== targetUid));
      notify(t.common.done, 'info');
    } catch (err) {
      notify(getFriendlyErrorMessage(err), 'error');
    }
  };

  const handleRevoke = async (deviceId: string) => {
    try {
      await revokeDeviceSession(user.uid, deviceId);
      setDevices((prev) => prev.map((d) => (d.id === deviceId ? { ...d, revoked: true } : d)));
      notify(t.common.done, 'info');
    } catch (err) {
      notify(getFriendlyErrorMessage(err), 'error');
    }
  };

  const handleExport = async () => {
    setExporting(true);
    try {
      const [stories, library] = await Promise.all([
        listStoriesByAuthor(user.uid, false),
        listLibraryEntries(user.uid),
      ]);
      const payload = {
        exportedAt: new Date().toISOString(),
        profile,
        account: { role: account?.role, subscriptionTier: account?.subscriptionTier },
        stories,
        library,
      };
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `vellum-export-${profile?.handle ?? user.uid}.json`;
      a.click();
      URL.revokeObjectURL(url);
      notify(t.common.saved, 'success');
    } catch (err) {
      notify(getFriendlyErrorMessage(err), 'error');
    } finally {
      setExporting(false);
    }
  };

  const currentNotifs = notifPrefs ?? { uid: user.uid, ...DEFAULT_NOTIFICATION_PREFS };

  return (
    <div className="mx-auto max-w-3xl space-y-6 px-4 py-6 sm:px-6 sm:py-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display-serif text-2xl font-medium">{t.settings.title}</h1>
          <p className="vellum-muted text-xs">{user.email}</p>
        </div>
        <div className="flex items-center gap-2">
          {onNavigate && (
            <Button variant="outline" size="sm" onClick={() => onNavigate({ view: 'studio' })}>
              <Feather className="h-3.5 w-3.5" />
              {t.nav.studio}
            </Button>
          )}
          <Button variant="glass" size="sm" onClick={onOpenCustomize}>
            <SlidersHorizontal className="h-3.5 w-3.5" />
            {t.settings.openCustomizer}
          </Button>
        </div>
      </div>

      {/* Interface Language */}
      <section className="vellum-glass-subtle vellum-radius-md space-y-3 p-5">
        <div className="flex items-center gap-2">
          <Globe className="vellum-accent-text h-4 w-4" />
          <h2 className="font-display-serif text-lg font-medium">{t.settings.sectionLanguage}</h2>
        </div>
        <p className="vellum-muted text-xs">{t.settings.sectionLanguageDesc}</p>
        <div className="grid grid-cols-3 gap-2 pt-1">
          {LOCALE_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setLocale(opt.id as Locale)}
              className={`vellum-radius-sm border px-3 py-2 text-xs font-medium transition cursor-pointer ${
                locale === opt.id
                  ? 'vellum-accent-bg border-transparent'
                  : 'vellum-surface hover:border-[var(--vellum-accent)]'
              }`}
            >
              {opt.nativeLabel}
            </button>
          ))}
        </div>
        <p className="vellum-soft text-[11px]">{t.common.storyLanguageNote}</p>
      </section>

      {/* Glass Appearance & Performance */}
      <section className="vellum-glass-subtle vellum-radius-md space-y-3 p-5">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Sparkles className="vellum-accent-text h-4 w-4" />
            <h2 className="font-display-serif text-lg font-medium">{t.settings.sectionAppearance}</h2>
          </div>
          <Button variant="glass" size="sm" onClick={onOpenCustomize}>
            {t.settings.openCustomizer}
          </Button>
        </div>
        <p className="vellum-muted text-xs">{t.customization.perfHint}</p>
        <div className="grid grid-cols-3 gap-2">
          {([
            ['auto', t.customization.perfAuto],
            ['high', t.customization.perfHigh],
            ['lite', t.customization.perfLite],
          ] as [PerformanceMode, string][]).map(([mode, label]) => (
            <button
              key={mode}
              type="button"
              onClick={() => updateScope('app', { performanceMode: mode })}
              className={`vellum-radius-sm border px-3 py-2 text-xs font-medium transition cursor-pointer ${
                prefs.app.performanceMode === mode
                  ? 'vellum-accent-bg border-transparent'
                  : 'vellum-surface hover:border-[var(--vellum-accent)]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </section>

      {/* Transparent Recommendations Reset */}
      <section className="vellum-glass-subtle vellum-radius-md flex flex-wrap items-center justify-between gap-4 p-5">
        <div className="max-w-lg">
          <h2 className="font-display-serif text-lg font-medium">
            {t.settings.sectionRecommendations}
          </h2>
          <p className="vellum-muted text-xs">{t.settings.sectionRecommendationsDesc}</p>
        </div>
        <Button variant="outline" size="sm" onClick={handleResetRecommendations}>
          <RotateCcw className="h-3.5 w-3.5" />
          {t.settings.resetRecommendations}
        </Button>
      </section>

      {/* Privacy & DM Policy */}
      <section className="vellum-glass-subtle vellum-radius-md space-y-4 p-5">
        <h2 className="font-display-serif text-lg font-medium">{t.settings.sectionPrivacy}</h2>
        <div className="space-y-2">
          <label htmlFor="dm-policy" className="vellum-muted text-xs font-medium">
            {t.settings.dmPolicy}
          </label>
          <select
            id="dm-policy"
            value={dmPolicy}
            onChange={(e) => setDmPolicy(e.target.value as DmPolicy)}
            className="vellum-surface vellum-radius-sm h-9 w-full px-3 text-xs outline-none"
          >
            <option value="everyone">{t.settings.dmEveryone}</option>
            <option value="following">{t.settings.dmFollowing}</option>
            <option value="none">{t.settings.dmNone}</option>
          </select>
        </div>

        <div className="divide-y vellum-divider">
          <label className="flex items-center justify-between gap-4 py-3 cursor-pointer">
            <span className="text-sm font-medium">{t.settings.showOnline}</span>
            <input
              type="checkbox"
              checked={showOnline}
              onChange={(e) => setShowOnline(e.target.checked)}
              className="h-4 w-4 accent-[var(--vellum-accent)]"
            />
          </label>
          <label className="flex items-center justify-between gap-4 py-3 cursor-pointer">
            <span className="text-sm font-medium">{t.settings.notifDigest}</span>
            <input
              type="checkbox"
              checked={emailDigest}
              onChange={(e) => setEmailDigest(e.target.checked)}
              className="h-4 w-4 accent-[var(--vellum-accent)]"
            />
          </label>
        </div>
        <div className="flex justify-end">
          <Button variant="primary" size="sm" loading={saving} onClick={handleSavePrivacy}>
            {t.common.save}
          </Button>
        </div>
      </section>

      {/* Granular Notification Preferences */}
      <section className="vellum-glass-subtle vellum-radius-md space-y-4 p-5">
        <div className="flex items-center gap-2">
          <Bell className="h-4 w-4 vellum-muted" />
          <h2 className="font-display-serif text-lg font-medium">
            {t.settings.sectionNotifications}
          </h2>
        </div>
        <div className="grid gap-5 text-xs sm:grid-cols-3">
          {([
            ['inApp', t.settings.inAppLabel, Object.keys(DEFAULT_NOTIFICATION_PREFS.inApp)],
            ['email', t.settings.emailLabel, Object.keys(DEFAULT_NOTIFICATION_PREFS.email)],
            ['push', t.settings.pushLabel, Object.keys(DEFAULT_NOTIFICATION_PREFS.push)],
          ] as const).map(([channel, heading, keys]) => (
            <div key={channel} className="space-y-2">
              <div className="font-medium vellum-muted">{heading}</div>
              {keys.map((k) => {
                const checked = Boolean((currentNotifs[channel] as Record<string, boolean>)[k]);
                return (
                  <label
                    key={k}
                    className="flex items-center justify-between gap-2 py-0.5 capitalize cursor-pointer"
                  >
                    <span>{k}</span>
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={(e) =>
                        setNotifPrefs({
                          ...currentNotifs,
                          [channel]: {
                            ...currentNotifs[channel],
                            [k]: e.target.checked,
                          },
                        })
                      }
                      className="h-3.5 w-3.5 accent-[var(--vellum-accent)]"
                    />
                  </label>
                );
              })}
            </div>
          ))}
        </div>
        <div className="flex justify-end">
          <Button variant="outline" size="sm" loading={savingNotifs} onClick={handleSaveNotifPrefs}>
            {t.common.save}
          </Button>
        </div>
      </section>

      {/* Blocked Users */}
      <section className="vellum-glass-subtle vellum-radius-md space-y-3 p-5">
        <div className="flex items-center gap-2">
          <Ban className="h-4 w-4 vellum-muted" />
          <h2 className="font-display-serif text-lg font-medium">{t.settings.sectionBlocked}</h2>
        </div>
        {blocked.length === 0 ? (
          <p className="vellum-muted text-xs">{t.settings.noBlockedUsers}</p>
        ) : (
          <div className="divide-y vellum-divider">
            {blocked.map((b) => (
              <div key={b.blockedUid} className="flex items-center justify-between gap-3 py-2.5">
                <div>
                  <p className="text-sm font-medium">{b.displayName}</p>
                  <p className="vellum-soft text-xs">@{b.handle}</p>
                </div>
                <Button variant="outline" size="sm" onClick={() => handleUnblock(b.blockedUid)}>
                  {t.settings.unblock}
                </Button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Offline Reading Cache */}
      <section className="vellum-glass-subtle vellum-radius-md flex flex-wrap items-center justify-between gap-4 p-5">
        <div>
          <h2 className="font-display-serif text-lg font-medium">{t.settings.sectionOffline}</h2>
          <p className="vellum-muted text-xs vellum-tabular">
            {t.settings.offlineCount.replace('{count}', String(offlineCount))}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {onNavigate && (
            <Button variant="glass" size="sm" onClick={() => onNavigate({ view: 'offline' })}>
              {t.offline.openManager}
            </Button>
          )}
          <Button
            variant="outline"
            size="sm"
            disabled={offlineCount === 0}
            onClick={async () => {
              await clearAllOfflineReading();
              clearOfflineChapters();
              setOfflineCount(0);
              notify(t.common.done, 'info');
            }}
          >
            <Trash2 className="h-3.5 w-3.5" />
            {t.settings.clearOffline}
          </Button>
        </div>
      </section>

      {/* Plans & Safety Shortcuts */}
      {onNavigate && (
        <section className="vellum-glass-subtle vellum-radius-md flex flex-wrap items-center justify-between gap-4 p-5">
          <div>
            <h2 className="font-display-serif text-lg font-medium">{t.legal.title}</h2>
            <p className="vellum-muted text-xs">{t.legal.sectionAgeFilterDesc}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="glass" size="sm" onClick={() => onNavigate({ view: 'billing' })}>
              {t.nav.billing}
            </Button>
            <Button variant="outline" size="sm" onClick={() => onNavigate({ view: 'legal', section: 'safety' })}>
              {t.legal.tabSafety}
            </Button>
          </div>
        </section>
      )}

      {/* Connected devices */}
      <section className="vellum-glass-subtle vellum-radius-md space-y-3 p-5">
        <div className="flex items-center gap-2">
          <Laptop className="h-4 w-4 vellum-muted" />
          <h2 className="font-display-serif text-lg font-medium">{t.settings.sectionAccount}</h2>
        </div>
        {devices.length === 0 ? (
          <p className="vellum-muted text-xs">—</p>
        ) : (
          <div className="divide-y vellum-divider">
            {devices.map((d) => (
              <div key={d.id} className="flex items-center justify-between gap-3 py-2.5">
                <div>
                  <p className="text-sm font-medium">{d.label}</p>
                  <p className="vellum-soft text-xs">
                    {d.platform} · {formatRelativeDate(d.lastActiveAt)}
                  </p>
                </div>
                {!d.revoked && (
                  <Button variant="outline" size="sm" onClick={() => handleRevoke(d.id)}>
                    {t.common.remove}
                  </Button>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Data Portability */}
      <section className="vellum-glass-subtle vellum-radius-md flex flex-wrap items-center justify-between gap-4 p-5">
        <div>
          <h2 className="font-display-serif text-lg font-medium">JSON</h2>
          <p className="vellum-muted text-xs">{user.email}</p>
        </div>
        <Button variant="glass" size="sm" loading={exporting} onClick={handleExport}>
          <Download className="h-3.5 w-3.5" />
          Export JSON
        </Button>
      </section>
    </div>
  );
}
