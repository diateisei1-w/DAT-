import { Suspense, lazy, useEffect, useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AppHeader } from './components/AppHeader';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PreferencesProvider, usePreferences } from './context/PreferencesContext';
import { ToastProvider, useToast } from './context/ToastContext';
import { AuthProvider, useAuth } from './context/AuthContext';
import { I18nProvider, useI18n } from './i18n/I18nContext';
import { CustomizationDrawer } from './features/customization/CustomizationDrawer';
import { DiscoverView } from './features/discover/DiscoverView';
import { StoryDetailView } from './features/story/StoryDetailView';
import { ReaderView } from './features/reader/ReaderView';
import { LibraryView } from './features/library/LibraryView';
import { subscribeToNotifications } from './services/notificationService';
import { flushSyncQueue } from './services/syncEngine';
import { createVellumSyncExecutor } from './services/syncExecutor';
import { getFriendlyErrorMessage } from './lib/firestoreErrors';
import type { CustomizationScope } from './types/customization';
import type { AppRoute, NotificationItem } from './types/domain';

const StudioView = lazy(() =>
  import('./features/studio/StudioView').then((m) => ({ default: m.StudioView }))
);
const ClubsView = lazy(() =>
  import('./features/clubs/ClubsView').then((m) => ({ default: m.ClubsView }))
);
const ProfileView = lazy(() =>
  import('./features/social/ProfileView').then((m) => ({ default: m.ProfileView }))
);
const MessagesView = lazy(() =>
  import('./features/messaging/MessagesView').then((m) => ({ default: m.MessagesView }))
);
const NotificationsView = lazy(() =>
  import('./features/notifications/NotificationsView').then((m) => ({
    default: m.NotificationsView,
  }))
);
const SettingsView = lazy(() =>
  import('./features/settings/SettingsView').then((m) => ({ default: m.SettingsView }))
);
const ModerationView = lazy(() =>
  import('./features/moderation/ModerationView').then((m) => ({ default: m.ModerationView }))
);
const SubscriptionView = lazy(() =>
  import('./features/billing/SubscriptionView').then((m) => ({ default: m.SubscriptionView }))
);
const OfflineManagerView = lazy(() =>
  import('./features/offline/OfflineManagerView').then((m) => ({ default: m.OfflineManagerView }))
);
const LegalSafetyView = lazy(() =>
  import('./features/legal/LegalSafetyView').then((m) => ({ default: m.LegalSafetyView }))
);
const EventsView = lazy(() =>
  import('./features/events/EventsView').then((m) => ({ default: m.EventsView }))
);

function ViewFallback() {
  const { dict: t } = useI18n();
  return (
    <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
      <div className="vellum-glass-subtle vellum-radius-lg flex h-44 items-center justify-center text-sm vellum-muted">
        {t.common.loading}
      </div>
    </div>
  );
}

function VellumShell() {
  const { user, profile, authReady, connectionError, signIn } = useAuth();
  const { prefs } = usePreferences();
  const { notify } = useToast();
  const { dict: t } = useI18n();

  const [route, setRoute] = useState<AppRoute>({ view: 'discover' });
  const [customizeOpen, setCustomizeOpen] = useState(false);
  const [customizeScope, setCustomizeScope] = useState<CustomizationScope>('app');
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);

  useEffect(() => {
    if (!authReady || !user) {
      setNotifications([]);
      return;
    }
    const unsub = subscribeToNotifications(
      user.uid,
      setNotifications,
      (err) => console.error('Notification stream error:', getFriendlyErrorMessage(err))
    );
    return unsub;
  }, [authReady, user]);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, [route.view]);

  useEffect(() => {
    if (!authReady || !user) return;
    let cancelled = false;
    const runSync = async () => {
      if (cancelled || (typeof navigator !== 'undefined' && navigator.onLine === false)) return;
      const res = await flushSyncQueue(
        createVellumSyncExecutor({
          uid: user.uid,
          authorName: profile?.penName || profile?.displayName,
          authorHandle: profile?.handle,
        })
      );
      if (cancelled) return;
      if (res.synced > 0 || res.conflicts > 0) {
        notify(
          `${t.offline.syncComplete} (${res.synced}${res.conflicts ? `, ${res.conflicts} ${t.offline.conflictBadge}` : ''})`,
          res.conflicts > 0 ? 'info' : 'success'
        );
      }
    };
    runSync();
    window.addEventListener('online', runSync);
    return () => {
      cancelled = true;
      window.removeEventListener('online', runSync);
    };
  }, [authReady, user, profile, notify, t]);

  const unreadCount = notifications.filter((n) => !n.read).length;

  const openCustomize = (scope: CustomizationScope = 'app') => {
    setCustomizeScope(scope);
    setCustomizeOpen(true);
  };

  const handleSignIn = async () => {
    try {
      await signIn();
      notify(t.common.saved, 'success');
    } catch (err) {
      notify(getFriendlyErrorMessage(err), 'error');
    }
  };

  const isReader = route.view === 'reader';

  return (
    <div
      className={`flex min-h-screen flex-col ${
        prefs.navigation.mobileBottomBar && !isReader ? 'pb-16 md:pb-0' : ''
      }`}
    >
      {connectionError && (
        <div
          role="alert"
          className="border-b border-amber-500/30 bg-amber-500/10 px-4 py-2 text-center text-xs text-amber-800 dark:text-amber-200"
        >
          {connectionError}
        </div>
      )}

      {!isReader && (
        <>
          <AppHeader
            route={route}
            unreadCount={unreadCount}
            onNavigate={setRoute}
            onOpenCustomize={() => openCustomize('app')}
            onSignIn={handleSignIn}
          />
          <OfflineIndicator onOpenOfflineManager={() => setRoute({ view: 'offline' })} />
        </>
      )}

      <main className="flex-1">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={
              route.view === 'story'
                ? `story-${route.storyId}`
                : route.view === 'reader'
                  ? `reader-${route.storyId}-${route.chapterId}`
                  : route.view
            }
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
          >
            <Suspense fallback={<ViewFallback />}>
              {route.view === 'discover' && (
                <DiscoverView
                  onNavigate={setRoute}
                  onOpenCustomize={() => openCustomize('app')}
                  onSignIn={handleSignIn}
                />
              )}
              {route.view === 'story' && (
                <StoryDetailView
                  storyId={route.storyId}
                  onNavigate={setRoute}
                  onSignIn={handleSignIn}
                />
              )}
              {route.view === 'reader' && (
                <ReaderView
                  storyId={route.storyId}
                  chapterId={route.chapterId}
                  onNavigate={setRoute}
                  onOpenReaderSettings={() => openCustomize('reader')}
                  onSignIn={handleSignIn}
                />
              )}
              {route.view === 'studio' && (
                <StudioView
                  initialStoryId={route.storyId}
                  initialChapterId={route.chapterId}
                  initialTab={route.tab}
                  onNavigate={setRoute}
                  onSignIn={handleSignIn}
                />
              )}
              {route.view === 'library' && (
                <LibraryView
                  onNavigate={setRoute}
                  onOpenCustomize={() => openCustomize('library')}
                  onSignIn={handleSignIn}
                />
              )}
              {route.view === 'clubs' && (
                <ClubsView
                  initialClubId={route.clubId}
                  onNavigate={setRoute}
                  onSignIn={handleSignIn}
                />
              )}
              {route.view === 'profile' && (
                <ProfileView
                  uid={route.uid}
                  onNavigate={setRoute}
                  onOpenCustomize={() => openCustomize('profile')}
                  onSignIn={handleSignIn}
                />
              )}
              {route.view === 'messages' && (
                <MessagesView
                  initialTargetUid={route.targetUid}
                  initialTargetName={route.targetName}
                  onSignIn={handleSignIn}
                />
              )}
              {route.view === 'notifications' && (
                <NotificationsView
                  items={notifications}
                  onNavigate={setRoute}
                  onSignIn={handleSignIn}
                />
              )}
              {route.view === 'settings' && (
                <SettingsView
                  onNavigate={setRoute}
                  onOpenCustomize={() => openCustomize('app')}
                  onSignIn={handleSignIn}
                />
              )}
              {route.view === 'events' && <EventsView onSignIn={handleSignIn} />}
              {route.view === 'offline' && <OfflineManagerView onNavigate={setRoute} />}
              {route.view === 'billing' && (
                <SubscriptionView onNavigate={setRoute} onSignIn={handleSignIn} />
              )}
              {route.view === 'legal' && (
                <LegalSafetyView initialSection={route.section} onSignIn={handleSignIn} />
              )}
              {route.view === 'moderation' && <ModerationView />}
            </Suspense>
          </motion.div>
        </AnimatePresence>
      </main>

      {!isReader && (
        <footer className="mt-16 border-t vellum-divider">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-6 text-xs vellum-muted sm:px-6">
            <div>
              <span className="font-display-serif text-sm font-medium text-[var(--vellum-ink)]">
                {t.common.brand}
              </span>
              <span className="vellum-soft ml-2 hidden sm:inline">{t.footer.tagline}</span>
            </div>
            <div className="flex flex-wrap items-center gap-5">
              <button
                type="button"
                onClick={() => setRoute({ view: 'discover' })}
                className="hover:text-[var(--vellum-ink)] cursor-pointer"
              >
                {t.nav.discover}
              </button>
              <button
                type="button"
                onClick={() => setRoute({ view: 'clubs' })}
                className="hover:text-[var(--vellum-ink)] cursor-pointer"
              >
                {t.nav.clubs}
              </button>
              <button
                type="button"
                onClick={() => setRoute({ view: 'studio' })}
                className="hover:text-[var(--vellum-ink)] cursor-pointer"
              >
                {t.nav.studio}
              </button>
              <button
                type="button"
                onClick={() => openCustomize('app')}
                className="hover:text-[var(--vellum-ink)] cursor-pointer"
              >
                {t.nav.customize}
              </button>
              <button
                type="button"
                onClick={() => setRoute({ view: 'events' })}
                className="hover:text-[var(--vellum-ink)] cursor-pointer"
              >
                {t.nav.events}
              </button>
              <button
                type="button"
                onClick={() => setRoute({ view: 'offline' })}
                className="hover:text-[var(--vellum-ink)] cursor-pointer"
              >
                {t.nav.offline}
              </button>
              <button
                type="button"
                onClick={() => setRoute({ view: 'billing' })}
                className="hover:text-[var(--vellum-ink)] cursor-pointer"
              >
                {t.nav.billing}
              </button>
              <button
                type="button"
                onClick={() => setRoute({ view: 'legal' })}
                className="hover:text-[var(--vellum-ink)] cursor-pointer"
              >
                {t.nav.legal}
              </button>
              <button
                type="button"
                onClick={() => setRoute({ view: 'settings' })}
                className="hover:text-[var(--vellum-ink)] cursor-pointer"
              >
                {t.nav.settings}
              </button>
            </div>
            <span>
              © {new Date().getFullYear()} {t.common.brand}
            </span>
          </div>
        </footer>
      )}

      <CustomizationDrawer
        key={customizeScope}
        open={customizeOpen}
        initialScope={customizeScope}
        onClose={() => setCustomizeOpen(false)}
      />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <MotionConfig reducedMotion="user">
        <PreferencesProvider>
          <I18nProvider>
            <ToastProvider>
              <AuthProvider>
                <VellumShell />
              </AuthProvider>
            </ToastProvider>
          </I18nProvider>
        </PreferencesProvider>
      </MotionConfig>
    </ErrorBoundary>
  );
}
