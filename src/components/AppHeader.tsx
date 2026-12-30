import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Award,
  Bell,
  BookOpen,
  CloudOff,
  Compass,
  CreditCard,
  Globe,
  Library,
  LogOut,
  MessageSquare,
  PenTool,
  Scale,
  Settings,
  Shield,
  SlidersHorizontal,
  User,
  Users,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { usePreferences } from '../context/PreferencesContext';
import { useI18n } from '../i18n/I18nContext';
import { LOCALE_OPTIONS, type Locale } from '../i18n/types';
import { Button } from '../design-system/primitives/Button';
import type { AppRoute } from '../types/domain';

interface AppHeaderProps {
  route: AppRoute;
  unreadCount: number;
  onNavigate: (next: AppRoute) => void;
  onOpenCustomize: () => void;
  onSignIn: () => void;
}

export function AppHeader({ route, unreadCount, onNavigate, onOpenCustomize, onSignIn }: AppHeaderProps) {
  const { user, profile, isModerator, signOut, signingIn } = useAuth();
  const { prefs } = usePreferences();
  const { dict: t, locale, setLocale } = useI18n();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const onDocClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, [menuOpen]);

  const navItems: {
    id: 'discover' | 'library' | 'clubs' | 'studio' | 'messages';
    label: string;
    icon: typeof Compass;
  }[] = [
    { id: 'discover', label: t.nav.discover, icon: Compass },
    { id: 'library', label: t.nav.library, icon: Library },
    { id: 'clubs', label: t.nav.clubs, icon: Users },
    { id: 'studio', label: t.nav.studio, icon: PenTool },
    { id: 'messages', label: t.nav.messages, icon: MessageSquare },
  ];

  const activeNav =
    route.view === 'story' || route.view === 'reader' ? 'discover' : route.view;

  return (
    <>
      <header
        className={`${
          prefs.navigation.stickyGlass
            ? 'sticky top-0 z-40 vellum-glass-bar'
            : 'relative border-b vellum-divider bg-[var(--vellum-bg)]'
        }`}
      >
        <div
          className={`mx-auto flex max-w-6xl items-center justify-between gap-8 px-4 sm:px-6 ${
            prefs.navigation.style === 'compact' ? 'h-14' : 'h-16'
          }`}
        >
          {/* Zone 1: Single-line Brand Wordmark */}
          <button
            type="button"
            onClick={() => onNavigate({ view: 'discover' })}
            className="font-display-serif text-xl font-semibold tracking-tight whitespace-nowrap shrink-0 cursor-pointer"
          >
            {t.common.brand}
          </button>

          {/* Zone 2: Primary text links */}
          <nav aria-label="Primary" className="hidden items-center gap-7 md:flex">
            {navItems.map((item) => {
              const isActive = activeNav === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onNavigate({ view: item.id })}
                  className={`relative py-1.5 text-sm font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    isActive ? 'text-[var(--vellum-ink)]' : 'vellum-muted hover:text-[var(--vellum-ink)]'
                  }`}
                >
                  {item.label}
                  {isActive && (
                    <motion.span
                      layoutId="nav-active-underline"
                      transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                      className="vellum-accent-bg absolute inset-x-0 -bottom-0.5 h-[1.5px] rounded-full"
                    />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Language & account controls */}
          <div className="relative flex shrink-0 items-center gap-2" ref={menuRef}>
            {!user ? (
              <>
                <select
                  aria-label={t.common.interfaceLanguage}
                  value={locale}
                  onChange={(e) => setLocale(e.target.value as Locale)}
                  className="vellum-glass vellum-radius-sm h-9 px-2 text-xs font-medium outline-none cursor-pointer"
                >
                  {LOCALE_OPTIONS.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.short}
                    </option>
                  ))}
                </select>
                <Button variant="primary" size="sm" loading={signingIn} onClick={onSignIn}>
                  {t.common.signIn}
                </Button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => setMenuOpen((o) => !o)}
                  aria-expanded={menuOpen}
                  aria-haspopup="menu"
                  className="vellum-glass vellum-radius-sm flex items-center gap-2 py-1 pl-1 pr-2.5 text-xs font-medium whitespace-nowrap shrink-0 transition hover:brightness-[0.98] dark:hover:brightness-110 cursor-pointer"
                >
                  {profile?.avatarUrl ? (
                    <img
                      src={profile.avatarUrl}
                      alt={profile.displayName}
                      referrerPolicy="no-referrer"
                      className="h-6 w-6 rounded-full object-cover"
                    />
                  ) : (
                    <span className="vellum-accent-bg flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-semibold">
                      {(profile?.displayName ?? 'R').slice(0, 1).toUpperCase()}
                    </span>
                  )}
                  <span className="hidden max-w-[100px] truncate sm:inline">
                    {profile?.displayName ?? t.nav.account}
                  </span>
                </button>

                <AnimatePresence>
                  {menuOpen && (
                    <motion.div
                      role="menu"
                      initial={{ opacity: 0, y: 6, scale: 0.98 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: 4, scale: 0.98 }}
                      transition={{ duration: 0.14, ease: [0.16, 1, 0.3, 1] }}
                      className="vellum-glass-panel vellum-radius-md absolute right-0 top-11 z-50 w-60 overflow-hidden p-1.5"
                    >
                      <div className="mb-1 border-b vellum-divider px-3 py-2">
                        <p className="truncate text-sm font-medium">{profile?.displayName}</p>
                        <p className="vellum-muted truncate text-xs">@{profile?.handle}</p>
                      </div>
                      {[
                        { label: t.nav.profile, icon: User, action: () => onNavigate({ view: 'profile' }) },
                        {
                          label: unreadCount > 0 ? `${t.nav.notifications} (${unreadCount})` : t.nav.notifications,
                          icon: Bell,
                          action: () => onNavigate({ view: 'notifications' }),
                        },
                        { label: t.nav.events, icon: Award, action: () => onNavigate({ view: 'events' }) },
                        { label: t.nav.offline, icon: CloudOff, action: () => onNavigate({ view: 'offline' }) },
                        { label: t.nav.billing, icon: CreditCard, action: () => onNavigate({ view: 'billing' }) },
                        { label: t.nav.legal, icon: Scale, action: () => onNavigate({ view: 'legal' }) },
                        { label: t.nav.customize, icon: SlidersHorizontal, action: onOpenCustomize },
                        { label: t.nav.settings, icon: Settings, action: () => onNavigate({ view: 'settings' }) },
                        ...(isModerator
                          ? [{ label: t.nav.moderation, icon: Shield, action: () => onNavigate({ view: 'moderation' }) }]
                          : []),
                      ].map(({ label, icon: Icon, action }) => (
                        <button
                          key={label}
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setMenuOpen(false);
                            action();
                          }}
                          className="vellum-radius-sm flex w-full items-center gap-2.5 px-3 py-2 text-left text-sm transition-colors hover:bg-black/[0.04] dark:hover:bg-white/[0.06] cursor-pointer"
                        >
                          <Icon className="h-4 w-4 shrink-0 vellum-muted" />
                          <span className="truncate">{label}</span>
                        </button>
                      ))}

                      <div className="my-1 border-t vellum-divider" />
                      <div className="flex items-center justify-between gap-2 px-3 py-1.5">
                        <span className="vellum-muted inline-flex items-center gap-1.5 text-xs">
                          <Globe className="h-3.5 w-3.5" />
                          {t.common.language}
                        </span>
                        <div className="flex items-center gap-1">
                          {LOCALE_OPTIONS.map((opt) => (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() => setLocale(opt.id)}
                              className={`vellum-radius-sm px-2 py-0.5 text-[11px] font-medium transition cursor-pointer ${
                                locale === opt.id
                                  ? 'vellum-accent-bg'
                                  : 'vellum-muted hover:text-[var(--vellum-ink)]'
                              }`}
                            >
                              {opt.short}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="my-1 border-t vellum-divider" />
                      <button
                        type="button"
                        role="menuitem"
                        onClick={async () => {
                          setMenuOpen(false);
                          await signOut();
                          onNavigate({ view: 'discover' });
                        }}
                        className="vellum-radius-sm flex w-full items-center gap-2.5 px-3 py-2 text-left text-sm text-rose-600 transition-colors hover:bg-rose-500/10 dark:text-rose-400 cursor-pointer"
                      >
                        <LogOut className="h-4 w-4 shrink-0" />
                        <span>{t.common.signOut}</span>
                      </button>
                    </motion.div>
                  )}
                </AnimatePresence>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Mobile bottom thumb navigation */}
      {prefs.navigation.mobileBottomBar && (
        <nav
          aria-label="Mobile navigation"
          className="vellum-glass-floating fixed inset-x-0 bottom-0 z-40 flex h-14 items-center justify-around border-x-0 border-b-0 md:hidden"
        >
          {navItems.map(({ id, label, icon: Icon }) => {
            const isActive = activeNav === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => onNavigate({ view: id })}
                className={`flex min-h-[44px] min-w-[52px] flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors cursor-pointer ${
                  isActive ? 'vellum-accent-text' : 'vellum-muted'
                }`}
              >
                <Icon className="h-[18px] w-[18px]" />
                {prefs.navigation.showLabels && <span className="max-w-[54px] truncate">{label}</span>}
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => (user ? onNavigate({ view: 'profile' }) : onOpenCustomize())}
            className={`flex min-h-[44px] min-w-[52px] flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors cursor-pointer ${
              activeNav === 'profile' ? 'vellum-accent-text' : 'vellum-muted'
            }`}
          >
            {user ? <BookOpen className="h-[18px] w-[18px]" /> : <SlidersHorizontal className="h-[18px] w-[18px]" />}
            {prefs.navigation.showLabels && (
              <span className="max-w-[54px] truncate">{user ? t.nav.profile : t.nav.customize}</span>
            )}
          </button>
        </nav>
      )}
    </>
  );
}
