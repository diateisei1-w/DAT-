import { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  Bell,
  BellOff,
  Bookmark,
  BookOpen,
  CloudDownload,
  Download,
  Flag,
  Globe,
  Heart,
  ListPlus,
  MessageSquare,
  PenTool,
  Share2,
  UserCheck,
  UserPlus,
} from 'lucide-react';
import { BookCover } from '../../design-system/primitives/BookCover';
import { Button } from '../../design-system/primitives/Button';
import { Modal } from '../../design-system/primitives/Modal';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { useI18n } from '../../i18n/I18nContext';
import { getStory, recordStoryRead } from '../../services/storyService';
import { listChapters } from '../../services/chapterService';
import { getPublicProfile } from '../../services/profileService';
import { getGenreLabel, listGenres } from '../../services/genreService';
import {
  addStoryToReadingList,
  createReadingList,
  getLibraryEntry,
  listReadingLists,
  removeLibraryEntry,
  upsertLibraryEntry,
} from '../../services/libraryService';
import { isFollowing, toggleFollow } from '../../services/socialService';
import { isFollowingStory, toggleFollowStory } from '../../services/readerToolsService';
import { emitNotification } from '../../services/notificationService';
import { canDownloadStoryOffline, listOfflineStories, saveOfflineChapterRecord } from '../../services/offlineDb';
import { getOfflineLimitForTier } from '../../services/subscriptionService';
import { buildStoryMarkdownExport, triggerTextDownload } from '../../services/exportService';
import { loadSafetyPrefs } from '../../services/safetyService';
import { LICENSE_OPTIONS, STORY_LANGUAGE_OPTIONS } from '../../config/validationConstants';
import { getFriendlyErrorMessage } from '../../lib/firestoreErrors';
import {
  formatCompactNumber,
  formatFormatLabel,
  formatRelativeDate,
  formatStatusLabel,
} from '../../lib/textUtils';
import { ReportModal } from '../moderation/ReportModal';
import type {
  AppRoute,
  Chapter,
  GenreDefinition,
  LibraryEntry,
  LibraryShelf,
  PublicProfile,
  ReadingList,
  Story,
} from '../../types/domain';

interface StoryDetailViewProps {
  storyId: string;
  onNavigate: (route: AppRoute) => void;
  onSignIn: () => void;
}

export function StoryDetailView({ storyId, onNavigate, onSignIn }: StoryDetailViewProps) {
  const { user, profile, account } = useAuth();
  const { notify } = useToast();
  const { dict: t, locale } = useI18n();

  const [story, setStory] = useState<Story | null>(null);
  const [authorProfile, setAuthorProfile] = useState<PublicProfile | null>(null);
  const [chapters, setChapters] = useState<Chapter[]>([]);
  const [genres, setGenres] = useState<GenreDefinition[]>([]);
  const [libraryEntry, setLibraryEntry] = useState<LibraryEntry | null>(null);
  const [following, setFollowing] = useState(false);
  const [followingStory, setFollowingStory] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reportTarget, setReportTarget] = useState<{
    type: 'story' | 'chapter';
    id: string;
    title: string;
  } | null>(null);
  const [ageGateOpen, setAgeGateOpen] = useState(false);
  const [ageGateConfirmed, setAgeGateConfirmed] = useState(false);
  const [listModalOpen, setListModalOpen] = useState(false);
  const [readingLists, setReadingLists] = useState<ReadingList[]>([]);
  const [newListTitle, setNewListTitle] = useState('');
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [downloadingOffline, setDownloadingOffline] = useState(false);

  useEffect(() => {
    listGenres(false).then(setGenres).catch(() => {});
  }, []);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const s = await getStory(storyId);
      if (!s) {
        setError(t.story.notFoundDesc);
        setLoading(false);
        return;
      }
      setStory(s);
      const isAuthor = Boolean(user && s.authorId === user.uid);
      if (!isAuthor && s.rating === 'mature') {
        setAgeGateOpen(true);
      }
      const [ch, ap] = await Promise.all([
        listChapters(storyId, isAuthor),
        getPublicProfile(s.authorId),
      ]);
      setChapters(ch);
      setAuthorProfile(ap);

      if (user) {
        const [entry, fol, sFol] = await Promise.all([
          getLibraryEntry(user.uid, storyId).catch(() => null),
          s.authorId !== user.uid ? isFollowing(user.uid, s.authorId).catch(() => false) : Promise.resolve(false),
          isFollowingStory(user.uid, storyId),
        ]);
        setLibraryEntry(entry);
        setFollowing(fol);
        setFollowingStory(sFol);
      }
      if (!isAuthor && s.visibility === 'public') {
        recordStoryRead(storyId).catch(() => {});
      }
    } catch (err) {
      setError(getFriendlyErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [storyId, user, t.story.notFoundDesc]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleShelfChange = async (shelf: LibraryShelf | 'remove') => {
    if (!user) return onSignIn();
    if (!story) return;
    setBusyAction('shelf');
    try {
      if (shelf === 'remove') {
        await removeLibraryEntry(user.uid, story.id);
        setLibraryEntry(null);
        notify(t.library.removeFromLibrary, 'info');
      } else {
        await upsertLibraryEntry(user.uid, story, shelf);
        const fresh = await getLibraryEntry(user.uid, story.id);
        setLibraryEntry(fresh);
        notify(t.story.addedToShelf, 'success');
      }
    } catch (err) {
      notify(getFriendlyErrorMessage(err), 'error');
    } finally {
      setBusyAction(null);
    }
  };

  const handleFollowToggle = async () => {
    if (!user) return onSignIn();
    if (!authorProfile || !profile) return;
    setBusyAction('follow');
    try {
      const next = await toggleFollow(user.uid, authorProfile, following);
      setFollowing(next);
      setAuthorProfile((prev) =>
        prev ? { ...prev, followerCount: Math.max(0, prev.followerCount + (next ? 1 : -1)) } : prev
      );
      if (next) {
        emitNotification({
          recipientId: authorProfile.uid,
          actorId: user.uid,
          type: 'follow',
          summary: `${profile.displayName} started following you.`,
          targetPath: `/profile/${user.uid}`,
        });
      }
      notify(next ? `${t.profile.following} ${authorProfile.displayName}` : t.profile.follow, 'info');
    } catch (err) {
      notify(getFriendlyErrorMessage(err), 'error');
    } finally {
      setBusyAction(null);
    }
  };

  const handleFollowStory = async () => {
    if (!user) return onSignIn();
    if (!story) return;
    try {
      const next = await toggleFollowStory(user.uid, story, followingStory);
      setFollowingStory(next);
      notify(next ? t.story.followingStory : t.story.followStory, 'info');
    } catch (err) {
      notify(getFriendlyErrorMessage(err), 'error');
    }
  };

  const handleShare = () => {
    const shareUrl = `${window.location.origin}?story=${storyId}`;
    navigator.clipboard?.writeText(shareUrl).then(
      () => notify(t.common.copied, 'success'),
      () => notify(t.common.errorGeneric, 'info')
    );
  };

  const handleDownloadStoryOffline = async () => {
    if (!story) return;
    const existing = await listOfflineStories();
    const limitCount = getOfflineLimitForTier(account?.subscriptionTier ?? 'free');
    const eligibility = canDownloadStoryOffline({
      storyId: story.id,
      downloadAllowed: story.downloadAllowed,
      existingStoryIds: existing.map((s) => s.storyId),
      storyLimit: limitCount,
    });
    if (!eligibility.allowed) {
      notify(
        eligibility.reason === 'disabled'
          ? t.offline.downloadDisabled
          : `${t.billing.offlineQuota.replace('{count}', String(limitCount))}`,
        'info'
      );
      return;
    }
    const readable = chapters.filter((c) => c.status === 'published');
    if (readable.length === 0) return;
    setDownloadingOffline(true);
    try {
      for (const ch of readable) {
        await saveOfflineChapterRecord({
          storyId: story.id,
          storyTitle: story.title,
          authorName: story.authorName,
          coverTone: story.coverTone,
          coverUrl: story.coverUrl,
          chapterId: ch.id,
          chapterTitle: ch.title,
          chapterOrder: ch.order,
          contentMarkdown: ch.contentMarkdown,
          authorNote: ch.authorNote,
        });
      }
      notify(t.offline.downloadStoryDone.replace('{count}', String(readable.length)), 'success');
    } catch (err) {
      notify(getFriendlyErrorMessage(err), 'error');
    } finally {
      setDownloadingOffline(false);
    }
  };

  const handleExportMarkdown = () => {
    if (!story) return;
    const md = buildStoryMarkdownExport(story, chapters);
    const slug = story.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40) || 'manuscript';
    triggerTextDownload(`${slug}.md`, md);
    notify(t.common.saved, 'success');
  };

  const openReadingListModal = async () => {
    if (!user) return onSignIn();
    setListModalOpen(true);
    try {
      const lists = await listReadingLists(user.uid, false);
      setReadingLists(lists);
    } catch (err) {
      notify(getFriendlyErrorMessage(err), 'error');
    }
  };

  const handleAddToList = async (listId: string) => {
    if (!user || !story) return;
    try {
      await addStoryToReadingList(user.uid, listId, story);
      setReadingLists((prev) =>
        prev.map((l) => (l.id === listId ? { ...l, storyCount: l.storyCount + 1 } : l))
      );
      notify(t.common.saved, 'success');
    } catch (err) {
      notify(getFriendlyErrorMessage(err), 'error');
    }
  };

  const handleCreateAndAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !story || !newListTitle.trim()) return;
    try {
      const created = await createReadingList(user.uid, {
        title: newListTitle.trim(),
        description: '',
        visibility: 'public',
      });
      await addStoryToReadingList(user.uid, created.id, story);
      setReadingLists((prev) => [{ ...created, storyCount: 1 }, ...prev]);
      setNewListTitle('');
      notify(t.common.saved, 'success');
    } catch (err) {
      notify(getFriendlyErrorMessage(err), 'error');
    }
  };

  const localizeGenre = (nameEn: string) => {
    const found = genres.find((g) => g.nameEn === nameEn);
    return found ? getGenreLabel(found, locale) : nameEn;
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
        <div className="grid gap-8 md:grid-cols-12">
          <div className="vellum-skeleton vellum-radius-sm aspect-[2/3] md:col-span-4" />
          <div className="space-y-4 md:col-span-8">
            <div className="vellum-skeleton h-8 w-2/3 rounded" />
            <div className="vellum-skeleton h-28 w-full rounded" />
          </div>
        </div>
      </div>
    );
  }

  if (error || !story) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center">
        <h1 className="font-display-serif text-2xl font-medium">{t.story.notFound}</h1>
        <p className="vellum-muted mt-2 text-sm">{error ?? t.story.notFoundDesc}</p>
        <Button variant="glass" className="mt-6" onClick={() => onNavigate({ view: 'discover' })}>
          <ArrowLeft className="h-4 w-4" />
          {t.story.backToDiscover}
        </Button>
      </div>
    );
  }

  const isAuthor = Boolean(user && story.authorId === user.uid);
  const firstReadableChapter =
    chapters.find((c) => c.id === libraryEntry?.lastChapterId) ??
    chapters.find((c) => c.status === 'published') ??
    (isAuthor ? chapters[0] : undefined);
  const licenseLabel =
    LICENSE_OPTIONS.find((l) => l.id === story.license)?.label ?? 'All Rights Reserved';
  const originalLangLabel =
    STORY_LANGUAGE_OPTIONS.find((l) => l.code === story.language)?.label ??
    (story.language || 'en').toUpperCase();

  const allGenres = Array.from(new Set([story.primaryGenre, ...(story.genres ?? [])].filter(Boolean)));
  const allSubgenres = Array.from(new Set([story.subgenre, ...(story.subgenres ?? [])].filter(Boolean)));

  return (
    <div className="mx-auto max-w-5xl space-y-10 px-4 py-6 sm:px-6 sm:py-8">
      <button
        type="button"
        onClick={() => onNavigate({ view: 'discover' })}
        className="vellum-muted hover:text-[var(--vellum-ink)] inline-flex items-center gap-1.5 text-xs font-medium transition-colors cursor-pointer"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        {t.story.backToDiscover}
      </button>

      <div className="grid gap-8 md:grid-cols-12">
        <div className="md:col-span-4">
          <div className="mx-auto max-w-[260px] md:max-w-none">
            <BookCover
              title={story.title}
              authorName={story.authorName}
              coverUrl={story.coverUrl}
              coverTone={story.coverTone}
              hoverZoom={false}
            />
          </div>
        </div>

        <div className="flex flex-col justify-between space-y-6 md:col-span-8">
          <div className="space-y-4">
            <p className="vellum-muted flex flex-wrap items-center gap-1.5 text-xs">
              <span>{formatFormatLabel(story.format)}</span>
              <span aria-hidden="true">·</span>
              <span>{localizeGenre(story.primaryGenre)}</span>
              {story.fandom && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{story.fandom}</span>
                </>
              )}
              <span aria-hidden="true">·</span>
              <span>{formatStatusLabel(story.status)}</span>
              <span aria-hidden="true">·</span>
              <span className="capitalize">{story.rating}</span>
            </p>

            <h1 className="font-display-serif text-3xl font-medium leading-tight sm:text-4xl">
              {story.title}
            </h1>

            <div className="flex flex-wrap items-center justify-between gap-3 border-y vellum-divider py-3">
              <button
                type="button"
                onClick={() => onNavigate({ view: 'profile', uid: story.authorId })}
                className="text-left hover:vellum-accent-text transition-colors cursor-pointer"
              >
                <div className="text-sm font-medium">
                  {story.authorName}
                  {(story.coAuthors?.length ?? 0) > 0 && (
                    <span className="vellum-muted font-normal"> · {story.coAuthors!.join(', ')}</span>
                  )}
                </div>
                <div className="vellum-muted text-xs">@{story.authorHandle}</div>
              </button>
              {!isAuthor && (
                <div className="flex items-center gap-2">
                  <Button
                    variant={following ? 'glass' : 'outline'}
                    size="sm"
                    loading={busyAction === 'follow'}
                    onClick={handleFollowToggle}
                  >
                    {following ? <UserCheck className="h-3.5 w-3.5" /> : <UserPlus className="h-3.5 w-3.5" />}
                    {following ? t.profile.following : t.profile.follow}
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() =>
                      user
                        ? onNavigate({ view: 'messages', targetUid: story.authorId, targetName: story.authorName })
                        : onSignIn()
                    }
                  >
                    <MessageSquare className="h-3.5 w-3.5" />
                    {t.profile.message}
                  </Button>
                </div>
              )}
            </div>

            <div className="grid grid-cols-4 gap-4 text-center sm:text-left">
              {[
                { label: t.common.reads, value: formatCompactNumber(story.readCount) },
                { label: t.common.votes, value: formatCompactNumber(story.voteCount) },
                { label: t.common.chapters, value: formatCompactNumber(story.chapterCount) },
                { label: t.common.words, value: formatCompactNumber(story.wordCount) },
              ].map((stat) => (
                <div key={stat.label}>
                  <div className="font-mono text-base font-medium vellum-tabular">{stat.value}</div>
                  <div className="vellum-muted text-xs">{stat.label}</div>
                </div>
              ))}
            </div>

            <p className="max-w-prose whitespace-pre-line text-sm leading-relaxed text-[var(--vellum-ink)]/90">
              {story.synopsis}
            </p>

            {/* Detailed Taxonomy & Original Language Notice */}
            <div className="vellum-glass-subtle vellum-radius-md space-y-2 p-4 text-xs">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                <span className="inline-flex items-center gap-1.5 font-medium">
                  <Globe className="vellum-accent-text h-3.5 w-3.5" />
                  {t.story.originalLanguage}: {originalLangLabel}
                </span>
                <span className="vellum-soft">{t.common.storyLanguageNote}</span>
              </div>

              <div className="grid gap-1.5 pt-1 sm:grid-cols-2">
                <div>
                  <span className="vellum-soft">{t.story.genres}: </span>
                  <span>{allGenres.map(localizeGenre).join(' · ')}</span>
                </div>
                {allSubgenres.length > 0 && (
                  <div>
                    <span className="vellum-soft">{t.story.subgenres}: </span>
                    <span>{allSubgenres.join(' · ')}</span>
                  </div>
                )}
                {(story.themes?.length ?? 0) > 0 && (
                  <div>
                    <span className="vellum-soft">{t.story.themes}: </span>
                    <span>{story.themes!.join(' · ')}</span>
                  </div>
                )}
                {(story.moods?.length ?? 0) > 0 && (
                  <div>
                    <span className="vellum-soft">{t.story.moods}: </span>
                    <span>{story.moods!.join(' · ')}</span>
                  </div>
                )}
              </div>

              <p className="vellum-soft pt-1">
                {t.story.license}: {licenseLabel}
                {story.firstPublishedAt &&
                  ` · ${t.policy.firstPublishedLabel} ${story.firstPublishedAt.slice(0, 10)}`}
                {story.scheduledFor && ` · ${t.story.scheduledLabel} ${story.scheduledFor}`}
                {story.tags.length > 0 && ` · ${story.tags.map((tg) => `#${tg}`).join(' ')}`}
              </p>
              {story.rightsDeclaration && (
                <p className="vellum-muted text-[11px] leading-relaxed">
                  {story.rightsDeclaration}
                </p>
              )}
            </div>

            {(story.contentWarnings?.length ?? 0) > 0 && (
              <p className="text-xs text-amber-700 dark:text-amber-300">
                {t.story.contentWarnings}: {story.contentWarnings!.join(' · ')}
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2.5 pt-2">
            {firstReadableChapter && (
              <Button
                variant="primary"
                size="lg"
                onClick={() =>
                  onNavigate({ view: 'reader', storyId: story.id, chapterId: firstReadableChapter.id })
                }
              >
                <BookOpen className="h-4 w-4" />
                {libraryEntry?.lastChapterId ? t.story.continueReading : t.story.readFirst}
              </Button>
            )}

            <select
              aria-label={t.story.addToLibrary}
              disabled={busyAction === 'shelf'}
              value={libraryEntry?.shelf ?? ''}
              onChange={(e) => {
                const val = e.target.value;
                if (val === 'remove') handleShelfChange('remove');
                else if (val) handleShelfChange(val as LibraryShelf);
              }}
              className="vellum-glass vellum-radius-sm min-h-[44px] px-3 text-sm font-medium outline-none cursor-pointer"
            >
              <option value="">{libraryEntry ? t.story.inLibrary : t.story.addToLibrary}</option>
              <option value="reading">{t.story.shelfReading}</option>
              <option value="saved">{t.story.shelfSaved}</option>
              <option value="completed">{t.story.shelfCompleted}</option>
              <option value="archived">{t.story.shelfArchived}</option>
              {libraryEntry && <option value="remove">{t.library.removeFromLibrary}</option>}
            </select>

            <Button variant="glass" size="lg" onClick={handleFollowStory}>
              {followingStory ? <BellOff className="h-4 w-4" /> : <Bell className="h-4 w-4" />}
              {followingStory ? t.story.followingStory : t.story.followStory}
            </Button>

            <Button
              variant="glass"
              size="icon"
              title={t.story.addToList}
              aria-label={t.story.addToList}
              onClick={openReadingListModal}
            >
              <ListPlus className="h-4 w-4" />
            </Button>

            <Button
              variant="glass"
              size="icon"
              title={t.offline.downloadStory}
              aria-label={t.offline.downloadStory}
              loading={downloadingOffline}
              onClick={handleDownloadStoryOffline}
            >
              <CloudDownload className="h-4 w-4" />
            </Button>

            <Button
              variant="glass"
              size="icon"
              title={t.common.share}
              aria-label={t.common.share}
              onClick={handleShare}
            >
              <Share2 className="h-4 w-4" />
            </Button>

            {isAuthor ? (
              <>
                <Button
                  variant="glass"
                  size="icon"
                  title="Export Markdown"
                  aria-label="Export Markdown"
                  onClick={handleExportMarkdown}
                >
                  <Download className="h-4 w-4" />
                </Button>
                <Button
                  variant="outline"
                  size="lg"
                  onClick={() => onNavigate({ view: 'studio', storyId: story.id })}
                >
                  <PenTool className="h-4 w-4" />
                  {t.story.editInStudio}
                </Button>
              </>
            ) : (
              <Button
                variant="ghost"
                size="icon"
                title={t.story.reportStory}
                aria-label={t.story.reportStory}
                onClick={() =>
                  user
                    ? setReportTarget({ type: 'story', id: story.id, title: story.title })
                    : onSignIn()
                }
              >
                <Flag className="h-4 w-4 vellum-muted" />
              </Button>
            )}
          </div>
        </div>
      </div>

      {/* Dedication & Acknowledgments */}
      {(story.dedication || story.acknowledgments) && (
        <section className="grid gap-6 border-t vellum-divider pt-6 sm:grid-cols-2">
          {story.dedication && (
            <div>
              <h2 className="font-display-serif text-sm font-medium vellum-muted">
                {t.story.dedication}
              </h2>
              <p className="mt-1.5 font-serif text-sm italic leading-relaxed">{story.dedication}</p>
            </div>
          )}
          {story.acknowledgments && (
            <div>
              <h2 className="font-display-serif text-sm font-medium vellum-muted">
                {t.story.acknowledgments}
              </h2>
              <p className="mt-1.5 text-sm leading-relaxed vellum-muted">{story.acknowledgments}</p>
            </div>
          )}
        </section>
      )}

      {/* Table of Contents */}
      <section className="space-y-4 border-t vellum-divider pt-8">
        <div className="flex items-center justify-between">
          <h2 className="font-display-serif text-xl font-medium">{t.story.tableOfContents}</h2>
          <span className="vellum-muted text-xs vellum-tabular">
            {chapters.length} {t.common.chapters}
          </span>
        </div>

        {chapters.length === 0 ? (
          <div className="vellum-glass-subtle vellum-radius-md p-6 text-center text-sm vellum-muted">
            {t.story.noChaptersDesc}
          </div>
        ) : (
          <div className="vellum-glass-subtle vellum-radius-md divide-y vellum-divider overflow-hidden">
            {chapters.map((chapter) => (
              <div
                key={chapter.id}
                className="flex w-full items-center justify-between gap-2 px-5 py-3.5 transition-colors hover:bg-black/[0.03] dark:hover:bg-white/[0.04]"
              >
                <button
                  type="button"
                  onClick={() =>
                    onNavigate({ view: 'reader', storyId: story.id, chapterId: chapter.id })
                  }
                  className="flex min-w-0 flex-1 items-center justify-between gap-4 text-left cursor-pointer"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2.5">
                      <span className="vellum-soft font-mono text-xs vellum-tabular">
                        {String(chapter.order).padStart(2, '0')}
                      </span>
                      <span className="truncate text-sm font-medium">{chapter.title}</span>
                      {chapter.status === 'draft' && (
                        <span className="vellum-soft text-[11px] italic">({t.discover.draft})</span>
                      )}
                    </div>
                    <p className="vellum-soft mt-0.5 pl-7 text-xs vellum-tabular">
                      {formatCompactNumber(chapter.wordCount)} {t.common.words} · {chapter.readMinutes} {t.common.minRead} · {formatRelativeDate(chapter.updatedAt)}
                    </p>
                  </div>
                  <div className="vellum-muted flex shrink-0 items-center gap-3 text-xs vellum-tabular">
                    <span className="inline-flex items-center gap-1">
                      <Heart className="h-3.5 w-3.5" />
                      {formatCompactNumber(chapter.voteCount)}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <MessageSquare className="h-3.5 w-3.5" />
                      {formatCompactNumber(chapter.commentCount)}
                    </span>
                  </div>
                </button>
                {!isAuthor && (
                  <button
                    type="button"
                    aria-label={t.policy.reportChapter}
                    title={t.policy.reportChapter}
                    onClick={() =>
                      user
                        ? setReportTarget({
                            type: 'chapter',
                            id: chapter.id,
                            title: `${story.title} — ${chapter.title}`,
                          })
                        : onSignIn()
                    }
                    className="vellum-soft p-1.5 hover:text-rose-500 cursor-pointer"
                  >
                    <Flag className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      <ReportModal
        open={Boolean(reportTarget)}
        onClose={() => setReportTarget(null)}
        targetType={reportTarget?.type ?? 'story'}
        targetId={reportTarget?.id ?? story.id}
        targetTitle={reportTarget?.title ?? story.title}
      />

      <Modal
        open={ageGateOpen && !ageGateConfirmed}
        onClose={() => onNavigate({ view: 'discover' })}
        title={t.policy.ageGateTitle}
        subtitle={story.title}
        maxWidthClass="max-w-md"
      >
        {(() => {
          const safety = loadSafetyPrefs();
          const restricted = Boolean(safety.parentalLockEnabled || safety.isMinorAccount);
          return (
            <div className="space-y-4 text-sm">
              <p className="vellum-muted leading-relaxed">
                {restricted ? t.policy.ageGateBlockedMinor : t.policy.ageGateBody}
              </p>
              <div className="flex flex-wrap justify-end gap-2 border-t vellum-divider pt-3">
                <Button variant="ghost" onClick={() => onNavigate({ view: 'discover' })}>
                  {t.policy.ageGateCancel}
                </Button>
                {!restricted && (
                  <Button
                    variant="primary"
                    onClick={() => {
                      setAgeGateConfirmed(true);
                      setAgeGateOpen(false);
                    }}
                  >
                    {t.policy.ageGateConfirm}
                  </Button>
                )}
              </div>
            </div>
          );
        })()}
      </Modal>

      <Modal
        open={listModalOpen}
        onClose={() => setListModalOpen(false)}
        title={t.story.addToList}
        subtitle={story.title}
      >
        <div className="space-y-4">
          <form onSubmit={handleCreateAndAdd} className="flex gap-2">
            <input
              type="text"
              value={newListTitle}
              onChange={(e) => setNewListTitle(e.target.value)}
              maxLength={80}
              placeholder={t.library.listTitlePlaceholder}
              className="vellum-surface vellum-radius-sm h-10 flex-1 px-3 text-sm outline-none"
            />
            <Button variant="primary" size="md" type="submit">
              {t.common.create}
            </Button>
          </form>
          {readingLists.length === 0 ? (
            <p className="vellum-muted py-4 text-center text-sm">{t.story.noListsYet}</p>
          ) : (
            <div className="divide-y vellum-divider">
              {readingLists.map((list) => (
                <div key={list.id} className="flex items-center justify-between gap-3 py-2.5">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{list.title}</p>
                    <p className="vellum-soft text-xs vellum-tabular">
                      {list.storyCount} · {list.visibility}
                    </p>
                  </div>
                  <Button variant="outline" size="sm" onClick={() => handleAddToList(list.id)}>
                    <Bookmark className="h-3.5 w-3.5" />
                    {t.common.add}
                  </Button>
                </div>
              ))}
            </div>
          )}
        </div>
      </Modal>
    </div>
  );
}
