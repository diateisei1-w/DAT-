import { useCallback, useEffect, useState } from 'react';
import {
  BadgeCheck,
  Edit3,
  Feather,
  Globe,
  MapPin,
  MessageSquare,
  Share2,
  SlidersHorizontal,
  UserCheck,
  UserPlus,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { usePreferences } from '../../context/PreferencesContext';
import { useToast } from '../../context/ToastContext';
import { useI18n } from '../../i18n/I18nContext';
import { Button } from '../../design-system/primitives/Button';
import { Modal } from '../../design-system/primitives/Modal';
import { EmptyState } from '../../design-system/primitives/Feedback';
import { getPublicProfile, updatePublicProfile } from '../../services/profileService';
import { listStoriesByAuthor } from '../../services/storyService';
import { listReadingLists } from '../../services/libraryService';
import { isFollowing, listFollowing, toggleFollow } from '../../services/socialService';
import { StoryCard } from '../discover/StoryCard';
import { formatCompactNumber } from '../../lib/textUtils';
import { getFriendlyErrorMessage } from '../../lib/firestoreErrors';
import type {
  AppRoute,
  FollowEdge,
  ProfileLayout,
  PublicProfile,
  ReadingList,
  Story,
} from '../../types/domain';

interface ProfileViewProps {
  uid?: string;
  onNavigate: (route: AppRoute) => void;
  onOpenCustomize: () => void;
  onSignIn: () => void;
}

export function ProfileView({ uid, onNavigate, onOpenCustomize, onSignIn }: ProfileViewProps) {
  const { user, profile: ownProfile, refreshProfile } = useAuth();
  const { prefs } = usePreferences();
  const { notify } = useToast();
  const { dict: t } = useI18n();

  const targetUid = uid ?? user?.uid;
  const isSelf = Boolean(user && targetUid === user.uid);

  const [profile, setProfile] = useState<PublicProfile | null>(null);
  const [stories, setStories] = useState<Story[]>([]);
  const [lists, setLists] = useState<ReadingList[]>([]);
  const [following, setFollowing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [editOpen, setEditOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  const [followingModalOpen, setFollowingModalOpen] = useState(false);
  const [followingList, setFollowingList] = useState<FollowEdge[]>([]);

  const [form, setForm] = useState({
    displayName: '',
    penName: '',
    handle: '',
    bio: '',
    writingInterests: '',
    location: '',
    websiteUrl: '',
    avatarUrl: '',
    bannerUrl: '',
    profileLayout: 'editorial' as ProfileLayout,
    profileAccent: '',
    showStats: true,
    showReadingLists: true,
    showActivity: true,
  });

  const load = useCallback(async () => {
    if (!targetUid) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const [p, s, r] = await Promise.all([
        getPublicProfile(targetUid),
        listStoriesByAuthor(targetUid, !isSelf),
        listReadingLists(targetUid, !isSelf).catch(() => []),
      ]);
      setProfile(p);
      setStories(s);
      setLists(r);
      if (p && isSelf) {
        setForm({
          displayName: p.displayName,
          penName: p.penName ?? '',
          handle: p.handle,
          bio: p.bio,
          writingInterests: p.writingInterests ?? '',
          location: p.location ?? '',
          websiteUrl: p.websiteUrl ?? '',
          avatarUrl: p.avatarUrl ?? '',
          bannerUrl: p.bannerUrl ?? '',
          profileLayout: p.profileLayout ?? 'editorial',
          profileAccent: p.profileAccent ?? '',
          showStats: p.showStats ?? true,
          showReadingLists: p.showReadingLists ?? true,
          showActivity: p.showActivity ?? true,
        });
      }
      if (user && !isSelf && p) {
        isFollowing(user.uid, p.uid).then(setFollowing).catch(() => setFollowing(false));
      }
    } catch (err) {
      notify(getFriendlyErrorMessage(err), 'error');
    } finally {
      setLoading(false);
    }
  }, [targetUid, isSelf, user, notify]);

  useEffect(() => {
    load();
  }, [load]);

  const handleSave = async (e: React.FormEvent) => {
    if (!user) return;
    e.preventDefault();
    setSaving(true);
    try {
      await updatePublicProfile(user.uid, form);
      await refreshProfile();
      await load();
      setEditOpen(false);
      notify(t.profile.profileSaved, 'success');
    } catch (err) {
      notify(getFriendlyErrorMessage(err), 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleFollow = async () => {
    if (!user) return onSignIn();
    if (!profile) return;
    try {
      const next = await toggleFollow(user.uid, profile, following);
      setFollowing(next);
      setProfile((prev) =>
        prev ? { ...prev, followerCount: Math.max(0, prev.followerCount + (next ? 1 : -1)) } : prev
      );
    } catch (err) {
      notify(getFriendlyErrorMessage(err), 'error');
    }
  };

  const openFollowingList = async () => {
    if (!targetUid) return;
    setFollowingModalOpen(true);
    try {
      const edges = await listFollowing(targetUid);
      setFollowingList(edges);
    } catch {
      setFollowingList([]);
    }
  };

  const handleShare = async () => {
    if (!display) return;
    const url = `${window.location.origin}/#profile/${display.uid}`;
    try {
      await navigator.clipboard.writeText(url);
      notify(t.common.copied, 'success');
    } catch {
      notify(url, 'info');
    }
  };

  if (!targetUid) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16">
        <EmptyState
          title={t.nav.profile}
          description={t.profile.signInPrompt}
          actionLabel={t.common.signIn}
          onAction={onSignIn}
        />
      </div>
    );
  }

  if (loading) {
    return (
      <div className="mx-auto max-w-5xl space-y-6 px-4 py-8 sm:px-6">
        <div className="vellum-skeleton vellum-radius-lg h-36" />
        <div className="vellum-skeleton h-8 w-48 rounded" />
      </div>
    );
  }

  const display = profile ?? ownProfile;
  if (!display) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center">
        <h1 className="font-display-serif text-xl font-medium">{t.profile.noStories}</h1>
      </div>
    );
  }

  const bannerHeightClass = {
    compact: 'h-28 sm:h-32',
    standard: 'h-36 sm:h-44',
    tall: 'h-48 sm:h-56',
  }[prefs.profile.bannerHeight];

  return (
    <div className="mx-auto max-w-5xl space-y-8 px-4 py-6 sm:px-6 sm:py-8">
      <section className="vellum-glass-subtle vellum-radius-lg overflow-hidden">
        <div
          className={`relative w-full ${bannerHeightClass}`}
          style={{
            background: display.bannerUrl
              ? undefined
              : `linear-gradient(125deg, hsl(${prefs.app.accentHue} 36% 24%) 0%, hsl(${prefs.app.accentHue} 22% 14%) 100%)`,
          }}
        >
          {display.bannerUrl && (
            <img
              src={display.bannerUrl}
              alt=""
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover"
            />
          )}
        </div>

        <div className="p-5 sm:p-6">
          <div className="-mt-12 mb-4 flex flex-wrap items-end justify-between gap-4 sm:-mt-14">
            {display.avatarUrl ? (
              <img
                src={display.avatarUrl}
                alt={display.displayName}
                referrerPolicy="no-referrer"
                className="h-20 w-20 rounded-full border-4 border-[var(--vellum-bg-solid)] object-cover shadow-md"
              />
            ) : (
              <div className="vellum-accent-bg flex h-20 w-20 items-center justify-center rounded-full border-4 border-[var(--vellum-bg-solid)] font-display-serif text-2xl font-medium shadow-md">
                {(display.penName || display.displayName).slice(0, 1).toUpperCase()}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2 pt-4">
              <Button variant="ghost" size="sm" onClick={handleShare} aria-label={t.profile.shareProfile}>
                <Share2 className="h-3.5 w-3.5" />
              </Button>
              {isSelf ? (
                <>
                  <Button variant="glass" size="sm" onClick={onOpenCustomize}>
                    <SlidersHorizontal className="h-3.5 w-3.5" />
                    {t.nav.customize}
                  </Button>
                  <Button variant="primary" size="sm" onClick={() => setEditOpen(true)}>
                    <Edit3 className="h-3.5 w-3.5" />
                    {t.profile.editProfile}
                  </Button>
                </>
              ) : (
                <>
                  <Button variant={following ? 'glass' : 'primary'} size="sm" onClick={handleFollow}>
                    {following ? <UserCheck className="h-3.5 w-3.5" /> : <UserPlus className="h-3.5 w-3.5" />}
                    {following ? t.profile.following : t.profile.follow}
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() =>
                      user
                        ? onNavigate({
                            view: 'messages',
                            targetUid: display.uid,
                            targetName: display.penName || display.displayName,
                          })
                        : onSignIn()
                    }
                  >
                    <MessageSquare className="h-3.5 w-3.5" />
                    {t.profile.message}
                  </Button>
                </>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <h1 className="font-display-serif text-2xl font-medium">
              {display.penName || display.displayName}
            </h1>
            {display.isVerifiedAuthor && (
              <BadgeCheck className="vellum-accent-text h-5 w-5" aria-label={t.profile.verifiedAuthor} />
            )}
            {display.isWriter && (
              <span className="vellum-muted inline-flex items-center gap-1 text-xs">
                <Feather className="h-3 w-3" /> {t.profile.verifiedAuthor}
              </span>
            )}
          </div>
          <p className="vellum-muted text-xs">
            @{display.handle}
            {display.penName && display.penName !== display.displayName
              ? ` · ${display.displayName}`
              : ''}
          </p>

          {display.bio && (
            <p className="mt-3 max-w-2xl whitespace-pre-line text-sm leading-relaxed">
              {display.bio}
            </p>
          )}

          {display.writingInterests && (
            <p className="vellum-muted mt-2 text-xs">
              <span className="font-medium">{t.profile.writingInterests}:</span> {display.writingInterests}
            </p>
          )}

          {display.favoriteGenres && display.favoriteGenres.length > 0 && (
            <p className="vellum-soft mt-1.5 text-xs">
              {display.favoriteGenres.join(' · ')}
            </p>
          )}

          {prefs.profile.showBioLocation && (display.location || display.websiteUrl) && (
            <div className="vellum-muted mt-3 flex flex-wrap items-center gap-4 text-xs">
              {display.location && (
                <span className="inline-flex items-center gap-1">
                  <MapPin className="h-3.5 w-3.5" />
                  {display.location}
                </span>
              )}
              {display.websiteUrl && (
                <a
                  href={display.websiteUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="vellum-accent-text inline-flex items-center gap-1 hover:underline"
                >
                  <Globe className="h-3.5 w-3.5" />
                  {display.websiteUrl.replace(/^https?:\/\//, '')}
                </a>
              )}
            </div>
          )}

          {prefs.profile.showStats && (
            <div className="mt-5 flex flex-wrap gap-6 border-t vellum-divider pt-4 text-sm vellum-tabular">
              <span>
                <strong>{formatCompactNumber(stories.filter((s) => s.visibility === 'public').length)}</strong>{' '}
                <span className="vellum-muted">{t.profile.published}</span>
              </span>
              <span>
                <strong>{formatCompactNumber(display.followerCount)}</strong>{' '}
                <span className="vellum-muted">{t.profile.followers}</span>
              </span>
              <button
                type="button"
                onClick={openFollowingList}
                className="hover:text-[var(--vellum-accent)] cursor-pointer"
              >
                <strong>{formatCompactNumber(display.followingCount)}</strong>{' '}
                <span className="vellum-muted">{t.profile.followingLabel}</span>
              </button>
            </div>
          )}
        </div>
      </section>

      <section className="space-y-4">
        <h2 className="font-display-serif text-xl font-medium">{t.profile.tabStories}</h2>
        {stories.length === 0 ? (
          <EmptyState
            title={t.profile.noStories}
            description={t.studio.noStoriesDesc}
            actionLabel={isSelf ? t.nav.studio : undefined}
            onAction={isSelf ? () => onNavigate({ view: 'studio' }) : undefined}
          />
        ) : (
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-5">
            {stories.map((story, idx) => (
              <StoryCard
                key={story.id}
                story={story}
                index={idx}
                onOpen={(storyId) => onNavigate({ view: 'story', storyId })}
              />
            ))}
          </div>
        )}
      </section>

      {prefs.profile.showReadingLists && lists.length > 0 && (
        <section className="space-y-4 border-t vellum-divider pt-6">
          <h2 className="font-display-serif text-xl font-medium">{t.profile.tabLists}</h2>
          <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-3">
            {lists.map((list) => (
              <div key={list.id} className="vellum-glass-subtle vellum-radius-md p-4">
                <h3 className="font-display-serif text-base font-medium">{list.title}</h3>
                <p className="vellum-muted mt-1 line-clamp-2 text-xs">{list.description}</p>
                <p className="vellum-soft mt-3 text-[11px] vellum-tabular">
                  {list.storyCount} · {list.visibility}
                </p>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Following Modal */}
      <Modal
        open={followingModalOpen}
        onClose={() => setFollowingModalOpen(false)}
        title={t.profile.followingModalTitle}
        maxWidthClass="max-w-sm"
      >
        {followingList.length === 0 ? (
          <p className="vellum-muted py-6 text-center text-xs">{t.profile.emptyFollowing}</p>
        ) : (
          <div className="max-h-80 divide-y vellum-divider overflow-y-auto">
            {followingList.map((edge) => (
              <button
                key={edge.targetId}
                type="button"
                onClick={() => {
                  setFollowingModalOpen(false);
                  onNavigate({ view: 'profile', uid: edge.targetId });
                }}
                className="flex w-full items-center justify-between py-2.5 text-left hover:text-[var(--vellum-accent)] cursor-pointer"
              >
                <div>
                  <div className="text-sm font-medium">{edge.targetName}</div>
                  <div className="vellum-soft text-xs">@{edge.targetHandle}</div>
                </div>
              </button>
            ))}
          </div>
        )}
      </Modal>

      {/* Edit Profile Modal */}
      <Modal open={editOpen} onClose={() => setEditOpen(false)} title={t.profile.editProfile}>
        <form onSubmit={handleSave} className="max-h-[68vh] space-y-3.5 overflow-y-auto pr-1">
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label htmlFor="pf-name" className="vellum-muted text-xs font-medium">{t.profile.penName}</label>
              <input
                id="pf-name"
                required
                maxLength={60}
                value={form.displayName}
                onChange={(e) => setForm((f) => ({ ...f, displayName: e.target.value }))}
                className="vellum-surface vellum-radius-sm h-9 w-full px-3 text-xs outline-none"
              />
            </div>
            <div className="space-y-1">
              <label htmlFor="pf-pen" className="vellum-muted text-xs font-medium">{t.studio.onboardingPenName}</label>
              <input
                id="pf-pen"
                maxLength={60}
                value={form.penName}
                onChange={(e) => setForm((f) => ({ ...f, penName: e.target.value }))}
                className="vellum-surface vellum-radius-sm h-9 w-full px-3 text-xs outline-none"
              />
            </div>
          </div>
          <div className="space-y-1">
            <label htmlFor="pf-handle" className="vellum-muted text-xs font-medium">@handle</label>
            <input
              id="pf-handle"
              required
              maxLength={32}
              value={form.handle}
              onChange={(e) => setForm((f) => ({ ...f, handle: e.target.value.toLowerCase() }))}
              className="vellum-surface vellum-radius-sm h-9 w-full px-3 text-xs outline-none"
            />
          </div>
          <div className="space-y-1">
            <label htmlFor="pf-bio" className="vellum-muted text-xs font-medium">{t.profile.bio}</label>
            <textarea
              id="pf-bio"
              rows={3}
              maxLength={500}
              value={form.bio}
              onChange={(e) => setForm((f) => ({ ...f, bio: e.target.value }))}
              className="vellum-surface vellum-radius-sm w-full resize-none p-3 text-xs outline-none"
            />
          </div>
          <div className="space-y-1">
            <label htmlFor="pf-interests" className="vellum-muted text-xs font-medium">{t.profile.writingInterests}</label>
            <input
              id="pf-interests"
              maxLength={400}
              value={form.writingInterests}
              onChange={(e) => setForm((f) => ({ ...f, writingInterests: e.target.value }))}
              className="vellum-surface vellum-radius-sm h-9 w-full px-3 text-xs outline-none"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label htmlFor="pf-loc" className="vellum-muted text-xs font-medium">{t.profile.location}</label>
              <input
                id="pf-loc"
                maxLength={80}
                value={form.location}
                onChange={(e) => setForm((f) => ({ ...f, location: e.target.value }))}
                className="vellum-surface vellum-radius-sm h-9 w-full px-3 text-xs outline-none"
              />
            </div>
            <div className="space-y-1">
              <label htmlFor="pf-web" className="vellum-muted text-xs font-medium">{t.profile.website}</label>
              <input
                id="pf-web"
                maxLength={200}
                placeholder="https://"
                value={form.websiteUrl}
                onChange={(e) => setForm((f) => ({ ...f, websiteUrl: e.target.value }))}
                className="vellum-surface vellum-radius-sm h-9 w-full px-3 text-xs outline-none"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label htmlFor="pf-avatar" className="vellum-muted text-xs font-medium">Avatar URL</label>
              <input
                id="pf-avatar"
                maxLength={500}
                placeholder="https://"
                value={form.avatarUrl}
                onChange={(e) => setForm((f) => ({ ...f, avatarUrl: e.target.value }))}
                className="vellum-surface vellum-radius-sm h-9 w-full px-3 text-xs outline-none"
              />
            </div>
            <div className="space-y-1">
              <label htmlFor="pf-banner" className="vellum-muted text-xs font-medium">Banner URL</label>
              <input
                id="pf-banner"
                maxLength={500}
                placeholder="https://"
                value={form.bannerUrl}
                onChange={(e) => setForm((f) => ({ ...f, bannerUrl: e.target.value }))}
                className="vellum-surface vellum-radius-sm h-9 w-full px-3 text-xs outline-none"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 border-t vellum-divider pt-3">
            <Button variant="ghost" type="button" onClick={() => setEditOpen(false)}>
              {t.common.cancel}
            </Button>
            <Button variant="primary" type="submit" loading={saving}>
              {t.common.save}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
