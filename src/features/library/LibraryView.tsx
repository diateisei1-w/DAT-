import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Bell,
  Bookmark,
  BookOpen,
  Clock,
  Download,
  Highlighter,
  Library,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  Target,
  Trash2,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { usePreferences } from '../../context/PreferencesContext';
import { useToast } from '../../context/ToastContext';
import { useI18n } from '../../i18n/I18nContext';
import { BookCover } from '../../design-system/primitives/BookCover';
import { Button } from '../../design-system/primitives/Button';
import { EmptyState } from '../../design-system/primitives/Feedback';
import { Modal } from '../../design-system/primitives/Modal';
import {
  createReadingList,
  deleteReadingList,
  listLibraryEntries,
  listReadingListItems,
  listReadingLists,
  removeLibraryEntry,
  removeStoryFromReadingList,
} from '../../services/libraryService';
import {
  deleteAnnotation,
  deleteBookmark,
  listAnnotations,
  listBookmarks,
  listFollowedStories,
  listReadingHistory,
} from '../../services/readerToolsService';
import {
  listOfflineChapters,
  removeOfflineChapterRecord,
  type OfflineChapterRecord,
} from '../../services/offlineDb';
import {
  DEFAULT_READING_CHALLENGE,
  loadUserGoals,
  saveUserGoals,
} from '../../services/goalsService';
import { formatRelativeDate } from '../../lib/textUtils';
import { getFriendlyErrorMessage } from '../../lib/firestoreErrors';
import type {
  AnnotationItem,
  AppRoute,
  BookmarkItem,
  LibraryEntry,
  LibraryShelf,
  ReadingChallenge,
  ReadingHistoryEntry,
  ReadingList,
  ReadingListItem,
  StoryFollowItem,
} from '../../types/domain';

interface LibraryViewProps {
  onNavigate: (route: AppRoute) => void;
  onOpenCustomize: () => void;
  onSignIn: () => void;
}

type LibTab =
  | LibraryShelf
  | 'following'
  | 'bookmarks'
  | 'annotations'
  | 'history'
  | 'offline'
  | 'lists'
  | 'challenges';

export function LibraryView({ onNavigate, onOpenCustomize, onSignIn }: LibraryViewProps) {
  const { user, account } = useAuth();
  const { prefs } = usePreferences();
  const { notify } = useToast();
  const { dict: t } = useI18n();

  const [tab, setTab] = useState<LibTab>('reading');
  const [entries, setEntries] = useState<LibraryEntry[]>([]);
  const [lists, setLists] = useState<ReadingList[]>([]);
  const [activeList, setActiveList] = useState<ReadingList | null>(null);
  const [activeListItems, setActiveListItems] = useState<ReadingListItem[]>([]);
  const [followedStories, setFollowedStories] = useState<StoryFollowItem[]>([]);
  const [bookmarks, setBookmarks] = useState<BookmarkItem[]>([]);
  const [annotations, setAnnotations] = useState<AnnotationItem[]>([]);
  const [history, setHistory] = useState<ReadingHistoryEntry[]>([]);
  const [offlineItems, setOfflineItems] = useState<OfflineChapterRecord[]>([]);
  const [loading, setLoading] = useState(true);

  const [challenge, setChallenge] = useState<ReadingChallenge>(DEFAULT_READING_CHALLENGE);
  const [savingChallenge, setSavingChallenge] = useState(false);

  const [listModalOpen, setListModalOpen] = useState(false);
  const [deleteListTarget, setDeleteListTarget] = useState<string | null>(null);
  const [newTitle, setNewTitle] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newVis, setNewVis] = useState<'public' | 'private'>('public');

  const tabs: { id: LibTab; label: string }[] = useMemo(
    () => [
      { id: 'reading', label: t.library.shelfReading },
      { id: 'saved', label: t.library.shelfSaved },
      { id: 'completed', label: t.library.shelfCompleted },
      { id: 'archived', label: t.library.shelfArchived },
      { id: 'following', label: t.library.tabFollowing },
      { id: 'bookmarks', label: t.library.tabBookmarks },
      { id: 'annotations', label: t.library.tabAnnotations },
      { id: 'history', label: t.library.tabHistory },
      { id: 'offline', label: t.library.tabOffline },
      { id: 'lists', label: t.library.tabLists },
      { id: 'challenges', label: t.library.tabChallenges },
    ],
    [t.library]
  );

  const loadLibrary = useCallback(async () => {
    listOfflineChapters().then(setOfflineItems).catch(() => setOfflineItems([]));
    if (!user) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const [ents, rLists, follows, bms, anns, hist, goals] = await Promise.all([
        listLibraryEntries(user.uid),
        listReadingLists(user.uid, false),
        listFollowedStories(user.uid).catch(() => []),
        listBookmarks(user.uid).catch(() => []),
        listAnnotations(user.uid).catch(() => []),
        listReadingHistory(user.uid).catch(() => []),
        loadUserGoals(user.uid).catch(() => null),
      ]);
      setEntries(ents);
      setLists(rLists);
      setFollowedStories(follows);
      setBookmarks(bms);
      setAnnotations(anns);
      setHistory(hist);
      if (goals?.challenge) setChallenge(goals.challenge);
    } catch (err) {
      notify(getFriendlyErrorMessage(err), 'error');
    } finally {
      setLoading(false);
    }
  }, [user, notify]);

  useEffect(() => {
    loadLibrary();
  }, [loadLibrary]);

  const openList = async (list: ReadingList) => {
    if (!user) return;
    setActiveList(list);
    try {
      const items = await listReadingListItems(user.uid, list.id);
      setActiveListItems(items);
    } catch (err) {
      notify(getFriendlyErrorMessage(err), 'error');
    }
  };

  const handleCreateList = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !newTitle.trim()) return;
    try {
      const created = await createReadingList(user.uid, {
        title: newTitle.trim(),
        description: newDesc.trim(),
        visibility: newVis,
      });
      setLists((prev) => [created, ...prev]);
      setNewTitle('');
      setNewDesc('');
      setListModalOpen(false);
      notify(t.common.saved, 'success');
    } catch (err) {
      notify(getFriendlyErrorMessage(err), 'error');
    }
  };

  const handleDeleteList = (listId: string) => {
    if (!user) return;
    setDeleteListTarget(listId);
  };

  const confirmDeleteList = async () => {
    if (!user || !deleteListTarget) return;
    try {
      await deleteReadingList(user.uid, deleteListTarget);
      setLists((prev) => prev.filter((l) => l.id !== deleteListTarget));
      if (activeList?.id === deleteListTarget) setActiveList(null);
      notify(t.common.done, 'info');
    } catch (err) {
      notify(getFriendlyErrorMessage(err), 'error');
    } finally {
      setDeleteListTarget(null);
    }
  };

  const handleRemoveEntry = async (storyId: string) => {
    if (!user) return;
    try {
      await removeLibraryEntry(user.uid, storyId);
      setEntries((prev) => prev.filter((e) => e.storyId !== storyId));
      notify(t.library.removeFromLibrary, 'info');
    } catch (err) {
      notify(getFriendlyErrorMessage(err), 'error');
    }
  };

  const handleSaveChallenge = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setSavingChallenge(true);
    try {
      const saved = await saveUserGoals(user.uid, { challenge });
      setChallenge(saved.challenge);
      notify(t.library.challengeSaved, 'success');
    } catch (err) {
      notify(getFriendlyErrorMessage(err), 'error');
    } finally {
      setSavingChallenge(false);
    }
  };

  const handleResetChallenge = async () => {
    if (!user) return;
    try {
      const saved = await saveUserGoals(user.uid, { challenge: DEFAULT_READING_CHALLENGE });
      setChallenge(saved.challenge);
      notify(t.library.challengeResetDone, 'info');
    } catch (err) {
      notify(getFriendlyErrorMessage(err), 'error');
    }
  };

  if (!user) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16">
        <EmptyState
          icon={<Library className="h-8 w-8" />}
          title={t.library.signInTitle}
          description={t.library.signInDesc}
          actionLabel={t.common.signIn}
          onAction={onSignIn}
        />
      </div>
    );
  }

  const isShelfTab = tab === 'reading' || tab === 'saved' || tab === 'completed' || tab === 'archived';
  const shelfEntries = isShelfTab ? entries.filter((e) => e.shelf === tab) : [];
  const completedBooksCount = entries.filter((e) => e.shelf === 'completed').length;
  const chaptersRead = account?.chaptersReadTotal ?? 0;
  const minutesRead = account?.readingMinutesTotal ?? 0;

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-6 sm:px-6 sm:py-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display-serif text-2xl font-medium">{t.library.title}</h1>
          <p className="vellum-muted text-xs vellum-tabular">
            {entries.length} {t.library.tabShelves} · {lists.length} {t.library.tabLists} · {bookmarks.length} {t.library.tabBookmarks} · {offlineItems.length} {t.library.tabOffline}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="glass" size="sm" onClick={onOpenCustomize}>
            <SlidersHorizontal className="h-3.5 w-3.5" />
            {t.nav.customize}
          </Button>
          <Button variant="primary" size="sm" onClick={() => setListModalOpen(true)}>
            <Plus className="h-3.5 w-3.5" />
            {t.library.newList}
          </Button>
        </div>
      </div>

      {/* Reading Statistics Strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          { label: t.library.statsBooks, value: completedBooksCount.toLocaleString(), icon: BookOpen },
          { label: t.library.statsChapters, value: chaptersRead.toLocaleString(), icon: Bookmark },
          { label: t.library.statsMinutes, value: minutesRead.toLocaleString(), icon: Clock },
          { label: t.library.tabOffline, value: offlineItems.length.toLocaleString(), icon: Download },
        ].map((stat) => {
          const Icon = stat.icon;
          return (
            <div key={stat.label} className="vellum-glass-subtle vellum-radius-md p-3.5">
              <div className="vellum-muted flex items-center justify-between text-[11px]">
                <span>{stat.label}</span>
                <Icon className="h-3.5 w-3.5 opacity-60" />
              </div>
              <div className="font-display-serif mt-1 text-xl font-medium vellum-tabular">
                {stat.value}
              </div>
            </div>
          );
        })}
      </div>

      {/* Tabs */}
      <div className="vellum-glass-subtle vellum-radius-sm flex max-w-full items-center gap-1 overflow-x-auto p-1">
        {tabs.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => {
              setTab(item.id);
              setActiveList(null);
            }}
            className={`vellum-radius-sm px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition cursor-pointer ${
              tab === item.id
                ? 'bg-white text-[#171614] shadow-sm dark:bg-[#23262e] dark:text-[#f3f1ec]'
                : 'vellum-muted hover:text-[var(--vellum-ink)]'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4 md:grid-cols-5">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="vellum-skeleton vellum-radius-sm aspect-[2/3]" />
          ))}
        </div>
      ) : tab === 'challenges' ? (
        <section className="vellum-glass-subtle vellum-radius-lg space-y-6 p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="font-display-serif flex items-center gap-2 text-xl font-medium">
                <Target className="vellum-accent-text h-4 w-4" />
                {t.library.challengeTitle}
              </h2>
              <p className="vellum-muted mt-0.5 text-xs">{t.library.challengeSubtitle}</p>
              <p className="vellum-soft mt-1 text-[11px]">{t.library.challengeNoGuilt}</p>
            </div>
            <label className="inline-flex items-center gap-2 text-xs font-medium cursor-pointer">
              <input
                type="checkbox"
                checked={challenge.enabled}
                onChange={(e) => setChallenge((c) => ({ ...c, enabled: e.target.checked }))}
                className="h-4 w-4 accent-[var(--vellum-accent)]"
              />
              {t.library.challengeActiveToggle}
            </label>
          </div>

          {challenge.enabled && (
            <div className="grid gap-4 sm:grid-cols-3">
              {[
                {
                  label: t.library.challengeProgressBooks,
                  current: completedBooksCount,
                  goal: Math.max(1, challenge.booksGoal),
                },
                {
                  label: t.library.challengeProgressChapters,
                  current: chaptersRead,
                  goal: Math.max(1, challenge.chaptersGoal),
                },
                {
                  label: t.library.challengeProgressMinutes,
                  current: minutesRead,
                  goal: Math.max(1, challenge.minutesGoal),
                },
              ].map((metric) => {
                const pct = Math.min(100, Math.round((metric.current / metric.goal) * 100));
                const reached = metric.current >= metric.goal;
                return (
                  <div key={metric.label} className="vellum-surface vellum-radius-md space-y-2 p-4">
                    <div className="flex items-baseline justify-between gap-2 text-xs">
                      <span className="vellum-muted">{metric.label}</span>
                      <span className="font-mono vellum-tabular font-medium">
                        {metric.current} / {metric.goal}
                      </span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-black/10 dark:bg-white/10">
                      <div
                        className="vellum-accent-bg h-full transition-all duration-300"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    {reached && (
                      <p className="vellum-accent-text text-[11px] font-medium">
                        {t.library.challengeMilestoneReached}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          <form onSubmit={handleSaveChallenge} className="space-y-4 border-t vellum-divider pt-5">
            <input
              type="text"
              maxLength={80}
              value={challenge.label}
              onChange={(e) => setChallenge((c) => ({ ...c, label: e.target.value }))}
              placeholder={t.library.challengeLabelPlaceholder}
              className="vellum-surface vellum-radius-sm h-10 w-full px-3 text-sm outline-none sm:max-w-md"
            />
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1">
                <label htmlFor="ch-books" className="vellum-muted text-xs font-medium">
                  {t.library.challengeBooksGoal}
                </label>
                <input
                  id="ch-books"
                  type="number"
                  min={1}
                  max={500}
                  value={challenge.booksGoal}
                  onChange={(e) =>
                    setChallenge((c) => ({ ...c, booksGoal: Math.max(1, Number(e.target.value) || 1) }))
                  }
                  className="vellum-surface vellum-radius-sm h-10 w-full px-3 text-sm outline-none vellum-tabular"
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="ch-chapters" className="vellum-muted text-xs font-medium">
                  {t.library.challengeChaptersGoal}
                </label>
                <input
                  id="ch-chapters"
                  type="number"
                  min={1}
                  max={5000}
                  value={challenge.chaptersGoal}
                  onChange={(e) =>
                    setChallenge((c) => ({
                      ...c,
                      chaptersGoal: Math.max(1, Number(e.target.value) || 1),
                    }))
                  }
                  className="vellum-surface vellum-radius-sm h-10 w-full px-3 text-sm outline-none vellum-tabular"
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="ch-minutes" className="vellum-muted text-xs font-medium">
                  {t.library.challengeMinutesGoal}
                </label>
                <input
                  id="ch-minutes"
                  type="number"
                  min={10}
                  max={50000}
                  value={challenge.minutesGoal}
                  onChange={(e) =>
                    setChallenge((c) => ({
                      ...c,
                      minutesGoal: Math.max(10, Number(e.target.value) || 10),
                    }))
                  }
                  className="vellum-surface vellum-radius-sm h-10 w-full px-3 text-sm outline-none vellum-tabular"
                />
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <Button type="submit" variant="primary" size="sm" loading={savingChallenge}>
                {t.library.challengeSave}
              </Button>
              <Button type="button" variant="ghost" size="sm" onClick={handleResetChallenge}>
                <RotateCcw className="h-3.5 w-3.5" />
                {t.library.challengeReset}
              </Button>
            </div>
          </form>
        </section>
      ) : tab === 'following' ? (
        followedStories.length === 0 ? (
          <EmptyState
            icon={<Bell className="h-7 w-7" />}
            title={t.library.emptyFollowingTitle}
            description={t.library.emptyFollowingDesc}
            actionLabel={t.nav.discover}
            onAction={() => onNavigate({ view: 'discover' })}
          />
        ) : (
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-5">
            {followedStories.map((fs) => (
              <button
                key={fs.storyId}
                type="button"
                onClick={() => onNavigate({ view: 'story', storyId: fs.storyId })}
                className="vellum-interactive text-left cursor-pointer"
              >
                <BookCover
                  title={fs.storyTitle}
                  authorName={fs.authorName}
                  coverUrl={fs.coverUrl}
                  coverTone={fs.coverTone}
                  hoverZoom={prefs.library.coverHoverZoom}
                />
                <p className="mt-1.5 truncate text-xs font-medium">{fs.storyTitle}</p>
                <p className="vellum-muted truncate text-[11px]">{fs.authorName}</p>
              </button>
            ))}
          </div>
        )
      ) : tab === 'bookmarks' ? (
        bookmarks.length === 0 ? (
          <EmptyState
            icon={<Bookmark className="h-7 w-7" />}
            title={t.library.emptyBookmarksTitle}
            description={t.library.emptyBookmarksDesc}
          />
        ) : (
          <div className="space-y-3">
            {bookmarks.map((bm) => (
              <div
                key={bm.id}
                className="vellum-glass-subtle vellum-radius-md flex items-start justify-between gap-3 p-4"
              >
                <button
                  type="button"
                  onClick={() => onNavigate({ view: 'reader', storyId: bm.storyId, chapterId: bm.chapterId })}
                  className="min-w-0 flex-1 text-left cursor-pointer"
                >
                  <p className="vellum-accent-text text-xs font-medium">
                    {bm.storyTitle} · Ch. {bm.chapterOrder}: {bm.chapterTitle}
                  </p>
                  <blockquote className="vellum-radius-sm mt-2 bg-black/[0.03] px-3 py-2 font-serif text-sm italic dark:bg-white/[0.05]">
                    &ldquo;{bm.excerpt}&rdquo;
                  </blockquote>
                  {bm.note && <p className="vellum-muted mt-1.5 text-xs">{bm.note}</p>}
                </button>
                <button
                  type="button"
                  aria-label={t.common.delete}
                  onClick={async () => {
                    await deleteBookmark(user.uid, bm.id);
                    setBookmarks((prev) => prev.filter((x) => x.id !== bm.id));
                  }}
                  className="vellum-soft p-1 hover:text-rose-500 cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        )
      ) : tab === 'annotations' ? (
        annotations.length === 0 ? (
          <EmptyState
            icon={<Highlighter className="h-7 w-7" />}
            title={t.library.emptyAnnotationsTitle}
            description={t.library.emptyAnnotationsDesc}
          />
        ) : (
          <div className="space-y-3">
            {annotations.map((ann) => {
              const colorMap = {
                amber: 'bg-amber-500/12 border border-amber-500/25',
                sky: 'bg-sky-500/12 border border-sky-500/25',
                sage: 'bg-emerald-500/12 border border-emerald-500/25',
                rose: 'bg-rose-500/12 border border-rose-500/25',
              };
              return (
                <div
                  key={ann.id}
                  className={`vellum-radius-md flex items-start justify-between gap-3 p-4 ${colorMap[ann.color]}`}
                >
                  <button
                    type="button"
                    onClick={() => onNavigate({ view: 'reader', storyId: ann.storyId, chapterId: ann.chapterId })}
                    className="min-w-0 flex-1 text-left cursor-pointer"
                  >
                    <p className="text-xs font-medium">
                      {ann.storyTitle} · {ann.chapterTitle}
                    </p>
                    <p className="mt-1 font-serif text-sm italic">&ldquo;{ann.highlightedText}&rdquo;</p>
                    {ann.note && <p className="vellum-muted mt-1.5 text-xs">{ann.note}</p>}
                  </button>
                  <button
                    type="button"
                    aria-label={t.common.delete}
                    onClick={async () => {
                      await deleteAnnotation(user.uid, ann.id);
                      setAnnotations((prev) => prev.filter((x) => x.id !== ann.id));
                    }}
                    className="vellum-soft p-1 hover:text-rose-500 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              );
            })}
          </div>
        )
      ) : tab === 'history' ? (
        history.length === 0 ? (
          <EmptyState
            icon={<Clock className="h-7 w-7" />}
            title={t.library.emptyHistoryTitle}
            description={t.library.emptyHistoryDesc}
          />
        ) : (
          <div className="vellum-glass-subtle vellum-radius-md divide-y vellum-divider overflow-hidden">
            {history.map((h) => (
              <button
                key={h.storyId}
                type="button"
                onClick={() => onNavigate({ view: 'reader', storyId: h.storyId, chapterId: h.lastChapterId })}
                className="flex w-full items-center gap-4 p-3.5 text-left hover:bg-black/[0.02] dark:hover:bg-white/[0.03] cursor-pointer"
              >
                <div className="w-10 shrink-0">
                  <BookCover title={h.storyTitle} coverUrl={h.coverUrl} coverTone={h.coverTone} hoverZoom={false} />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{h.storyTitle}</p>
                  <p className="vellum-muted truncate text-xs">
                    {h.authorName} · Ch. {h.lastChapterOrder}: {h.lastChapterTitle}
                  </p>
                </div>
                <div className="vellum-soft shrink-0 text-right text-[11px] vellum-tabular">
                  <div>{formatRelativeDate(h.viewedAt)}</div>
                  {h.minutesSpent > 0 && <div>{h.minutesSpent}m</div>}
                </div>
              </button>
            ))}
          </div>
        )
      ) : tab === 'offline' ? (
        offlineItems.length === 0 ? (
          <EmptyState
            icon={<Download className="h-7 w-7" />}
            title={t.library.emptyOfflineTitle}
            description={t.library.emptyOfflineDesc}
          />
        ) : (
          <div className="vellum-glass-subtle vellum-radius-md divide-y vellum-divider overflow-hidden">
            {offlineItems.map((item) => (
              <div key={`${item.storyId}_${item.chapterId}`} className="flex items-center justify-between gap-3 p-4">
                <button
                  type="button"
                  onClick={() => onNavigate({ view: 'reader', storyId: item.storyId, chapterId: item.chapterId })}
                  className="min-w-0 flex-1 text-left cursor-pointer"
                >
                  <p className="truncate text-sm font-medium">
                    {item.storyTitle} — Ch. {item.chapterOrder}: {item.chapterTitle}
                  </p>
                  <p className="vellum-muted text-xs">{item.authorName}</p>
                </button>
                <button
                  type="button"
                  aria-label={t.common.remove}
                  onClick={async () => {
                    await removeOfflineChapterRecord(item.storyId, item.chapterId);
                    setOfflineItems(await listOfflineChapters());
                  }}
                  className="vellum-soft p-1.5 hover:text-rose-500 cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        )
      ) : tab === 'lists' ? (
        activeList ? (
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-3 border-b vellum-divider pb-3">
              <div>
                <h2 className="font-display-serif text-xl font-medium">{activeList.title}</h2>
                <p className="vellum-muted text-xs">
                  {activeList.visibility} · {activeList.description || ''}
                </p>
              </div>
              <Button variant="ghost" size="sm" onClick={() => setActiveList(null)}>
                {t.common.back}
              </Button>
            </div>
            {activeListItems.length === 0 ? (
              <p className="vellum-muted py-10 text-center text-sm">{t.library.emptyListsDesc}</p>
            ) : (
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-5">
                {activeListItems.map((item) => (
                  <div key={item.storyId} className="group space-y-2">
                    <button
                      type="button"
                      onClick={() => onNavigate({ view: 'story', storyId: item.storyId })}
                      className="w-full text-left cursor-pointer"
                    >
                      <BookCover
                        title={item.storyTitle}
                        authorName={item.authorName}
                        coverUrl={item.coverUrl}
                        coverTone={item.coverTone}
                        hoverZoom={prefs.library.coverHoverZoom}
                      />
                    </button>
                    <div className="flex items-start justify-between gap-1">
                      <div className="min-w-0">
                        <p className="truncate text-xs font-medium">{item.storyTitle}</p>
                        <p className="vellum-muted truncate text-[11px]">{item.authorName}</p>
                      </div>
                      <button
                        type="button"
                        aria-label={t.common.remove}
                        onClick={async () => {
                          await removeStoryFromReadingList(user.uid, activeList.id, item.storyId);
                          setActiveListItems((prev) => prev.filter((x) => x.storyId !== item.storyId));
                        }}
                        className="vellum-soft hover:text-rose-500 p-1 cursor-pointer"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : lists.length === 0 ? (
          <EmptyState
            icon={<Plus className="h-7 w-7" />}
            title={t.library.emptyListsTitle}
            description={t.library.emptyListsDesc}
            actionLabel={t.library.createList}
            onAction={() => setListModalOpen(true)}
          />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {lists.map((list) => (
              <div
                key={list.id}
                className="vellum-glass-subtle vellum-radius-md flex flex-col justify-between p-4"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="font-display-serif text-lg font-medium">{list.title}</h3>
                    <button
                      type="button"
                      aria-label={t.common.delete}
                      onClick={() => handleDeleteList(list.id)}
                      className="vellum-soft hover:text-rose-500 p-1 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <p className="vellum-muted mt-1 line-clamp-2 text-xs">{list.description}</p>
                </div>
                <div className="mt-4 flex items-center justify-between border-t vellum-divider pt-3">
                  <span className="vellum-soft text-xs vellum-tabular">
                    {list.storyCount} · {list.visibility}
                  </span>
                  <Button variant="ghost" size="sm" onClick={() => openList(list)}>
                    {t.common.viewAll}
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )
      ) : shelfEntries.length === 0 ? (
        <EmptyState
          icon={<BookOpen className="h-7 w-7" />}
          title={t.library.emptyShelfTitle}
          description={t.library.emptyShelfDesc}
          actionLabel={t.nav.discover}
          onAction={() => onNavigate({ view: 'discover' })}
        />
      ) : prefs.library.layout === 'list' ? (
        <div className="vellum-glass-subtle vellum-radius-md divide-y vellum-divider overflow-hidden">
          {shelfEntries.map((entry) => (
            <div key={entry.storyId} className="flex items-center gap-4 p-3">
              <div className="w-11 shrink-0">
                <BookCover title={entry.storyTitle} coverUrl={entry.coverUrl} coverTone={entry.coverTone} hoverZoom={false} />
              </div>
              <button
                type="button"
                onClick={() =>
                  onNavigate(
                    entry.lastChapterId
                      ? { view: 'reader', storyId: entry.storyId, chapterId: entry.lastChapterId }
                      : { view: 'story', storyId: entry.storyId }
                  )
                }
                className="min-w-0 flex-1 text-left cursor-pointer"
              >
                <p className="truncate text-sm font-medium">{entry.storyTitle}</p>
                {prefs.library.showMeta && (
                  <p className="vellum-muted truncate text-xs">
                    {entry.authorName} · Ch. {entry.lastChapterOrder || 1}
                  </p>
                )}
              </button>
              {prefs.library.showProgress && (
                <div className="hidden w-28 items-center gap-2 sm:flex">
                  <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-black/10 dark:bg-white/10">
                    <div
                      className="vellum-accent-bg h-full"
                      style={{ width: `${Math.round(entry.scrollProgress * 100)}%` }}
                    />
                  </div>
                  <span className="font-mono text-[11px] vellum-tabular vellum-muted">
                    {Math.round(entry.scrollProgress * 100)}%
                  </span>
                </div>
              )}
              <button
                type="button"
                aria-label={t.library.removeFromLibrary}
                onClick={() => handleRemoveEntry(entry.storyId)}
                className="vellum-soft hover:text-rose-500 p-1.5 cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>
      ) : (
        <div
          className={`grid gap-4 ${
            prefs.library.layout === 'shelf'
              ? 'grid-cols-3 sm:grid-cols-5 md:grid-cols-7'
              : 'grid-cols-2 sm:grid-cols-3 md:grid-cols-5'
          }`}
        >
          {shelfEntries.map((entry) => (
            <div key={entry.storyId} className="vellum-interactive group flex flex-col gap-2">
              <button
                type="button"
                onClick={() =>
                  onNavigate(
                    entry.lastChapterId
                      ? { view: 'reader', storyId: entry.storyId, chapterId: entry.lastChapterId }
                      : { view: 'story', storyId: entry.storyId }
                  )
                }
                className="text-left cursor-pointer"
              >
                <BookCover
                  title={entry.storyTitle}
                  authorName={entry.authorName}
                  coverUrl={entry.coverUrl}
                  coverTone={entry.coverTone}
                  hoverZoom={prefs.library.coverHoverZoom}
                />
                {prefs.library.showProgress && (
                  <div className="mt-2 h-1 w-full overflow-hidden rounded-full bg-black/10 dark:bg-white/10">
                    <div
                      className="vellum-accent-bg h-full"
                      style={{ width: `${Math.round(entry.scrollProgress * 100)}%` }}
                    />
                  </div>
                )}
                {prefs.library.showMeta && (
                  <div className="mt-1.5">
                    <p className="truncate text-xs font-medium">{entry.storyTitle}</p>
                    <p className="vellum-muted truncate text-[11px] vellum-tabular">
                      Ch. {entry.lastChapterOrder || 1} · {Math.round(entry.scrollProgress * 100)}%
                    </p>
                  </div>
                )}
              </button>
            </div>
          ))}
        </div>
      )}

      <Modal open={listModalOpen} onClose={() => setListModalOpen(false)} title={t.library.createList}>
        <form onSubmit={handleCreateList} className="space-y-4">
          <div className="space-y-1">
            <label htmlFor="rl-title" className="vellum-muted text-xs font-medium">
              {t.library.listTitlePlaceholder}
            </label>
            <input
              id="rl-title"
              required
              maxLength={80}
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              className="vellum-surface vellum-radius-sm h-10 w-full px-3 text-sm outline-none"
            />
          </div>
          <div className="space-y-1">
            <label htmlFor="rl-desc" className="vellum-muted text-xs font-medium">
              {t.library.listDescPlaceholder}
            </label>
            <textarea
              id="rl-desc"
              rows={3}
              maxLength={300}
              value={newDesc}
              onChange={(e) => setNewDesc(e.target.value)}
              className="vellum-surface vellum-radius-sm w-full resize-none p-3 text-sm outline-none"
            />
          </div>
          <div className="space-y-1">
            <label htmlFor="rl-vis" className="vellum-muted text-xs font-medium">
              {t.studio.wizardVisibility}
            </label>
            <select
              id="rl-vis"
              value={newVis}
              onChange={(e) => setNewVis(e.target.value as 'public' | 'private')}
              className="vellum-surface vellum-radius-sm h-10 w-full px-3 text-sm outline-none"
            >
              <option value="public">{t.common.public}</option>
              <option value="private">{t.common.private}</option>
            </select>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="ghost" type="button" onClick={() => setListModalOpen(false)}>
              {t.common.cancel}
            </Button>
            <Button variant="primary" type="submit">
              {t.library.createList}
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(deleteListTarget)}
        onClose={() => setDeleteListTarget(null)}
        title={t.common.delete}
      >
        <div className="space-y-4 text-sm">
          <p className="vellum-muted">{t.common.confirmDelete}</p>
          <div className="flex justify-end gap-2 border-t vellum-divider pt-3">
            <Button variant="ghost" onClick={() => setDeleteListTarget(null)}>
              {t.common.cancel}
            </Button>
            <Button variant="primary" onClick={confirmDeleteList}>
              {t.common.delete}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
