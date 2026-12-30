import { useCallback, useEffect, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  BadgeCheck,
  BookMarked,
  Compass,
  Megaphone,
  PenTool,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import type { QueryDocumentSnapshot } from 'firebase/firestore';
import {
  GENRE_CATEGORIES,
  HERO_BANNER_IMAGE,
  MOOD_OPTIONS,
  STORY_LANGUAGE_OPTIONS,
  THEME_OPTIONS,
} from '../../config/validationConstants';
import { listPublicStories } from '../../services/storyService';
import { listPublicProfiles } from '../../services/profileService';
import { listClubs } from '../../services/clubService';
import { listAnnouncements } from '../../services/adminService';
import { getGenreLabel, listGenres } from '../../services/genreService';
import {
  DEFAULT_READING_PREFS,
  loadUserGoals,
  resetReadingPreferences,
  saveUserGoals,
} from '../../services/goalsService';
import { filterStoriesBySafety, loadSafetyPrefs } from '../../services/safetyService';
import { usePreferences } from '../../context/PreferencesContext';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { useI18n } from '../../i18n/I18nContext';
import { getFriendlyErrorMessage } from '../../lib/firestoreErrors';
import { Button } from '../../design-system/primitives/Button';
import { EmptyState, StoryCardSkeleton } from '../../design-system/primitives/Feedback';
import { Modal } from '../../design-system/primitives/Modal';
import { StoryCard } from './StoryCard';
import type {
  AnnouncementItem,
  AppRoute,
  GenreDefinition,
  PublicProfile,
  ReadingClub,
  ReadingPreferences,
  Story,
  StoryFormat,
  StorySortMode,
} from '../../types/domain';

interface DiscoverViewProps {
  onNavigate: (route: AppRoute) => void;
  onOpenCustomize: () => void;
  onSignIn: () => void;
}

export function DiscoverView({ onNavigate, onOpenCustomize, onSignIn }: DiscoverViewProps) {
  const { user } = useAuth();
  const { prefs } = usePreferences();
  const { notify } = useToast();
  const { dict: t, locale } = useI18n();

  const [searchScope, setSearchScope] = useState<'stories' | 'authors' | 'clubs'>('stories');
  const [format, setFormat] = useState<StoryFormat | 'all'>('all');
  const [genre, setGenre] = useState<string>('All');
  const [subgenre, setSubgenre] = useState<string>('All');
  const [mood, setMood] = useState<string>('All');
  const [theme, setTheme] = useState<string>('All');
  const [storyLang, setStoryLang] = useState<string>('All');
  const [sort, setSort] = useState<StorySortMode>('recent');
  const [showFilters, setShowFilters] = useState(false);
  const [searchInput, setSearchInput] = useState('');
  const [activeSearch, setActiveSearch] = useState('');

  const [announcements, setAnnouncements] = useState<AnnouncementItem[]>([]);
  const [dismissedAnnouncement, setDismissedAnnouncement] = useState<string | null>(null);
  const [genres, setGenres] = useState<GenreDefinition[]>([]);
  const [stories, setStories] = useState<Story[]>([]);
  const [authors, setAuthors] = useState<PublicProfile[]>([]);
  const [featuredWriters, setFeaturedWriters] = useState<PublicProfile[]>([]);
  const [clubs, setClubs] = useState<ReadingClub[]>([]);
  const [cursor, setCursor] = useState<QueryDocumentSnapshot | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [readingPrefs, setReadingPrefs] = useState<ReadingPreferences>(DEFAULT_READING_PREFS);
  const [prefsModalOpen, setPrefsModalOpen] = useState(false);
  const [draftPrefs, setDraftPrefs] = useState<ReadingPreferences>(DEFAULT_READING_PREFS);
  const [savingPrefs, setSavingPrefs] = useState(false);

  useEffect(() => {
    listAnnouncements(true).then(setAnnouncements).catch(() => {});
    listGenres(false).then(setGenres).catch(() => {});
    listPublicProfiles(12)
      .then((list) => {
        setFeaturedWriters(
          [...list].sort((a, b) => (b.followerCount ?? 0) - (a.followerCount ?? 0)).slice(0, 6)
        );
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    loadUserGoals(user?.uid ?? null)
      .then((goals) => {
        setReadingPrefs(goals.readingPrefs);
        setDraftPrefs(goals.readingPrefs);
      })
      .catch(() => {});
  }, [user?.uid]);

  const loadStories = useCallback(
    async (reset: boolean, nextCursor: QueryDocumentSnapshot | null = null) => {
      if (reset) setLoading(true);
      else setLoadingMore(true);
      setError(null);
      try {
        const res = await listPublicStories({
          format,
          genre,
          subgenre,
          mood,
          theme,
          language: storyLang,
          sort,
          searchTerm: activeSearch,
          pageSize: 24,
          cursor: reset ? null : nextCursor,
        });
        const safetyPrefs = loadSafetyPrefs();
        const safeItems = filterStoriesBySafety(res.items, safetyPrefs);
        setStories((prev) => (reset ? safeItems : [...prev, ...safeItems]));
        setCursor(res.lastDoc);
        setHasMore(res.hasMore);
      } catch (err) {
        setError(getFriendlyErrorMessage(err));
      } finally {
        setLoading(false);
        setLoadingMore(false);
      }
    },
    [format, genre, subgenre, mood, theme, storyLang, sort, activeSearch]
  );

  useEffect(() => {
    if (searchScope === 'stories') {
      loadStories(true);
    } else if (searchScope === 'authors') {
      setLoading(true);
      listPublicProfiles(40)
        .then((list) => {
          const term = activeSearch.toLowerCase();
          setAuthors(
            term
              ? list.filter(
                  (p) =>
                    p.displayName.toLowerCase().includes(term) ||
                    p.handle.toLowerCase().includes(term) ||
                    (p.penName ?? '').toLowerCase().includes(term)
                )
              : list
          );
        })
        .catch((err) => setError(getFriendlyErrorMessage(err)))
        .finally(() => setLoading(false));
    } else {
      setLoading(true);
      listClubs(activeSearch)
        .then(setClubs)
        .catch((err) => setError(getFriendlyErrorMessage(err)))
        .finally(() => setLoading(false));
    }
  }, [searchScope, activeSearch, loadStories]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setActiveSearch(searchInput.trim());
  };

  const formatTabs: { id: StoryFormat | 'all'; label: string }[] = useMemo(
    () => [
      { id: 'all', label: t.common.all },
      { id: 'novel', label: 'Novels' },
      { id: 'short_story', label: 'Short stories' },
      { id: 'fanfiction', label: 'Fanfiction' },
      { id: 'poetry', label: 'Poetry' },
      { id: 'anthology', label: 'Anthologies' },
    ],
    [t.common.all]
  );

  const sortLabels: Record<StorySortMode, string> = useMemo(
    () => ({
      recent: t.discover.sortRecent,
      popular: t.discover.sortPopular,
      most_loved: t.discover.sortMostLoved,
      completed: t.discover.sortCompleted,
      hidden_gems: t.discover.sortHiddenGems,
    }),
    [t.discover]
  );

  const genreDisplayMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const g of genres) {
      map.set(g.nameEn, getGenreLabel(g, locale));
    }
    return map;
  }, [genres, locale]);

  const activeGenreObj = useMemo(
    () => genres.find((g) => g.nameEn === genre),
    [genres, genre]
  );
  const subgenreOptions = activeGenreObj?.subgenres ?? [];

  const hasFilters =
    Boolean(activeSearch) ||
    format !== 'all' ||
    genre !== 'All' ||
    subgenre !== 'All' ||
    mood !== 'All' ||
    theme !== 'All' ||
    storyLang !== 'All';

  const clearAllFilters = () => {
    setFormat('all');
    setGenre('All');
    setSubgenre('All');
    setMood('All');
    setTheme('All');
    setStoryLang('All');
    setSort('recent');
    setSearchInput('');
    setActiveSearch('');
  };

  const hasReadingPrefs =
    readingPrefs.preferredGenres.length > 0 ||
    readingPrefs.preferredMoods.length > 0 ||
    readingPrefs.preferredLanguages.length > 0;

  const recommendedItems = useMemo(() => {
    if (!hasReadingPrefs || stories.length === 0) return [];
    const scored: { story: Story; score: number; reason: string }[] = [];
    for (const s of stories) {
      let score = 0;
      const reasons: string[] = [];
      const storyGenres = [s.primaryGenre, ...(s.genres ?? [])];
      const matchedGenre = storyGenres.find((g) => readingPrefs.preferredGenres.includes(g));
      if (matchedGenre) {
        score += 3;
        reasons.push(genreDisplayMap.get(matchedGenre) || matchedGenre);
      }
      const matchedMood = (s.moods ?? []).find((m) => readingPrefs.preferredMoods.includes(m));
      if (matchedMood) {
        score += 2;
        reasons.push(matchedMood);
      }
      if (s.language && readingPrefs.preferredLanguages.includes(s.language)) {
        score += 2;
        reasons.push(s.language.toUpperCase());
      }
      if (score > 0) {
        scored.push({
          story: s,
          score,
          reason: `${t.discover.recommendedWhy}: ${reasons.slice(0, 2).join(' · ')}`,
        });
      }
    }
    return scored.sort((a, b) => b.score - a.score).slice(0, 5);
  }, [stories, readingPrefs, hasReadingPrefs, genreDisplayMap, t.discover.recommendedWhy]);

  const editorsPicks = useMemo(
    () => stories.filter((s) => s.editorsPick || s.featured).slice(0, 5),
    [stories]
  );
  const trendingShelf = useMemo(
    () => [...stories].sort((a, b) => (b.readCount + b.voteCount * 2) - (a.readCount + a.voteCount * 2)).slice(0, 5),
    [stories]
  );
  const newReleasesShelf = useMemo(
    () =>
      [...stories]
        .sort((a, b) => {
          const ta = a.createdAt?.toMillis?.() ?? a.updatedAt?.toMillis?.() ?? 0;
          const tb = b.createdAt?.toMillis?.() ?? b.updatedAt?.toMillis?.() ?? 0;
          return tb - ta;
        })
        .slice(0, 5),
    [stories]
  );
  const hiddenGemsShelf = useMemo(
    () =>
      stories
        .filter((s) => s.chapterCount >= 1 && s.readCount <= 120)
        .sort((a, b) => b.voteCount - a.voteCount)
        .slice(0, 5),
    [stories]
  );
  const completedShelf = useMemo(
    () => stories.filter((s) => s.status === 'completed').slice(0, 5),
    [stories]
  );

  const groupedGenres = useMemo(() => {
    return GENRE_CATEGORIES.map((cat) => ({
      ...cat,
      label: locale === 'fr' ? cat.fr : locale === 'es' ? cat.es : cat.en,
      items: genres.filter((g) => g.category === cat.id),
    })).filter((c) => c.items.length > 0);
  }, [genres, locale]);

  const toggleDraftValue = (field: keyof ReadingPreferences, value: string, max: number) => {
    setDraftPrefs((prev) => {
      const list = prev[field];
      if (list.includes(value)) {
        return { ...prev, [field]: list.filter((x) => x !== value) };
      }
      if (list.length >= max) return prev;
      return { ...prev, [field]: [...list, value] };
    });
  };

  const handleSavePrefs = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingPrefs(true);
    try {
      const saved = await saveUserGoals(user?.uid ?? null, { readingPrefs: draftPrefs });
      setReadingPrefs(saved.readingPrefs);
      setPrefsModalOpen(false);
      notify(t.discover.prefsSaved, 'success');
    } catch (err) {
      notify(getFriendlyErrorMessage(err), 'error');
    } finally {
      setSavingPrefs(false);
    }
  };

  const handleResetPrefs = async () => {
    try {
      const reset = await resetReadingPreferences(user?.uid ?? null);
      setReadingPrefs(reset);
      setDraftPrefs(reset);
      notify(t.discover.recommendedResetDone, 'info');
    } catch (err) {
      notify(getFriendlyErrorMessage(err), 'error');
    }
  };

  const visibleAnnouncement =
    announcements.length > 0 && announcements[0].id !== dismissedAnnouncement
      ? announcements[0]
      : null;

  const showEditorialShelves = searchScope === 'stories' && !hasFilters;

  return (
    <div className="mx-auto max-w-6xl space-y-10 px-4 py-6 sm:px-6 sm:py-8">
      {/* Platform Announcements Banner */}
      {visibleAnnouncement && (
        <div className="vellum-glass vellum-radius-md flex items-start gap-3 px-4 py-3 text-xs">
          <Megaphone className="vellum-accent-text mt-0.5 h-4 w-4 shrink-0" />
          <div className="min-w-0 flex-1">
            <span className="font-medium">{visibleAnnouncement.title}</span>
            <span className="vellum-muted ml-2">{visibleAnnouncement.body}</span>
          </div>
          <button
            type="button"
            aria-label={t.discover.dismissAnnouncement}
            onClick={() => setDismissedAnnouncement(visibleAnnouncement.id)}
            className="vellum-soft hover:text-[var(--vellum-ink)] p-0.5 cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Editorial Liquid Glass Hero Split */}
      <section className="grid items-stretch gap-6 lg:grid-cols-12">
        <div className="flex flex-col justify-between py-2 lg:col-span-6 lg:pr-6">
          <div className="space-y-4">
            <p className="vellum-muted text-xs font-medium tracking-wide">
              {t.discover.eyebrow}
            </p>
            <h1 className="font-display-serif text-3xl font-medium leading-[1.1] tracking-tight sm:text-5xl">
              {t.discover.heroTitle}
            </h1>
            <p className="vellum-muted max-w-lg text-[15px] leading-relaxed">
              {t.discover.heroSubtitle}
            </p>
          </div>
          <div className="mt-7 flex flex-wrap items-center gap-3">
            <Button
              variant="primary"
              size="lg"
              onClick={() => (user ? onNavigate({ view: 'studio' }) : onSignIn())}
            >
              <PenTool className="h-4 w-4" />
              {t.discover.writeStory}
            </Button>
            <Button variant="glass" size="lg" onClick={onOpenCustomize}>
              <SlidersHorizontal className="h-4 w-4" />
              {t.nav.customize}
            </Button>
          </div>
        </div>

        <motion.div
          initial={{ opacity: 0, scale: 0.99 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
          className="vellum-radius-lg relative min-h-[220px] overflow-hidden border vellum-divider lg:col-span-6 lg:min-h-[300px]"
        >
          <img
            src={HERO_BANNER_IMAGE}
            alt={t.discover.heroTitle}
            referrerPolicy="no-referrer"
            className="h-full w-full object-cover"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/55 via-black/10 to-transparent"
          />
          <div className="vellum-glass-floating pointer-events-none absolute bottom-3 left-3 right-3 vellum-radius-md px-4 py-3 text-white sm:bottom-4 sm:left-4 sm:right-4">
            <p className="font-display-serif text-sm font-medium text-white">
              {t.common.brand}
            </p>
            <p className="text-xs text-white/80">
              {t.common.storyLanguageNote}
            </p>
          </div>
        </motion.div>
      </section>

      {/* Transparent & Controllable Recommendations */}
      {showEditorialShelves && (
        <section className="vellum-glass-subtle vellum-radius-lg space-y-4 p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="font-display-serif flex items-center gap-2 text-xl font-medium">
                <Sparkles className="vellum-accent-text h-4 w-4" />
                {t.discover.recommendedTitle}
              </h2>
              <p className="vellum-muted mt-0.5 text-xs">
                {t.discover.recommendedSubtitle}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Button
                variant="glass"
                size="sm"
                onClick={() => {
                  setDraftPrefs(readingPrefs);
                  setPrefsModalOpen(true);
                }}
              >
                <Compass className="h-3.5 w-3.5" />
                {t.discover.recommendedAdjust}
              </Button>
              {hasReadingPrefs && (
                <Button variant="ghost" size="sm" onClick={handleResetPrefs}>
                  <RotateCcw className="h-3.5 w-3.5" />
                  {t.discover.recommendedReset}
                </Button>
              )}
            </div>
          </div>

          {!hasReadingPrefs || recommendedItems.length === 0 ? (
            <p className="vellum-muted py-2 text-xs">
              {t.discover.recommendedEmpty}
            </p>
          ) : (
            <div className="grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3 md:grid-cols-5">
              {recommendedItems.map(({ story, reason }, idx) => (
                <StoryCard
                  key={story.id}
                  story={story}
                  index={idx}
                  reasonLabel={reason}
                  genreDisplayName={genreDisplayMap.get(story.primaryGenre)}
                  hoverZoom={prefs.library.coverHoverZoom}
                  onOpen={(storyId) => onNavigate({ view: 'story', storyId })}
                />
              ))}
            </div>
          )}
        </section>
      )}

      {/* Curated Editor's Picks Row */}
      {showEditorialShelves && editorsPicks.length > 0 && (
        <section className="space-y-3 border-t vellum-divider pt-6">
          <div className="flex items-baseline justify-between">
            <h2 className="font-display-serif text-xl font-medium">{t.discover.editorsPicks}</h2>
            <span className="vellum-soft text-xs">{t.discover.editorsPickBadge}</span>
          </div>
          <div className="grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3 md:grid-cols-5">
            {editorsPicks.map((story, idx) => (
              <StoryCard
                key={story.id}
                story={story}
                index={idx}
                genreDisplayName={genreDisplayMap.get(story.primaryGenre)}
                hoverZoom={prefs.library.coverHoverZoom}
                onOpen={(storyId) => onNavigate({ view: 'story', storyId })}
              />
            ))}
          </div>
        </section>
      )}

      {/* Categorized Literary Genre Collections */}
      {showEditorialShelves && groupedGenres.length > 0 && (
        <section className="space-y-4 border-t vellum-divider pt-6">
          <h2 className="font-display-serif text-xl font-medium">
            {t.discover.genreCollectionsTitle}
          </h2>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {groupedGenres.map((group) => (
              <div
                key={group.id}
                className="vellum-glass-subtle vellum-radius-md space-y-2.5 p-4"
              >
                <h3 className="font-display-serif text-base font-medium">{group.label}</h3>
                <div className="flex flex-wrap gap-1.5">
                  {group.items.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setSearchScope('stories');
                        setGenre(item.nameEn);
                        setSubgenre('All');
                        setShowFilters(true);
                        document.getElementById('vellum-catalog-section')?.scrollIntoView({ behavior: 'smooth' });
                      }}
                      className="vellum-glass vellum-radius-sm px-2.5 py-1 text-xs transition hover:border-[var(--vellum-accent)] cursor-pointer"
                    >
                      {getGenreLabel(item, locale)}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Multi-entity Catalog & Advanced Filters */}
      <section
        id="vellum-catalog-section"
        aria-label={t.discover.catalogTitle}
        className="space-y-4 border-t vellum-divider pt-6"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-4 text-sm">
            {([
              ['stories', t.discover.tabStories],
              ['authors', t.discover.tabWriters],
              ['clubs', t.discover.tabClubs],
            ] as const).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setSearchScope(key)}
                className={`border-b-2 pb-1 transition cursor-pointer ${
                  searchScope === key
                    ? 'border-[var(--vellum-accent)] font-medium text-[var(--vellum-ink)]'
                    : 'border-transparent vellum-muted hover:text-[var(--vellum-ink)]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <form onSubmit={handleSearchSubmit} className="relative w-full sm:w-80">
            <Search className="vellum-soft pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2" />
            <input
              type="search"
              value={searchInput}
              onChange={(e) => {
                setSearchInput(e.target.value);
                if (!e.target.value.trim() && activeSearch) setActiveSearch('');
              }}
              placeholder={t.discover.searchPlaceholder}
              className="vellum-glass vellum-radius-sm h-9 w-full pl-8 pr-8 text-xs outline-none placeholder:text-[var(--vellum-ink-soft)]"
            />
            {searchInput && (
              <button
                type="button"
                aria-label={t.common.clear}
                onClick={() => {
                  setSearchInput('');
                  setActiveSearch('');
                }}
                className="vellum-soft hover:text-[var(--vellum-ink)] absolute right-2 top-1/2 -translate-y-1/2 p-0.5 cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </form>
        </div>

        {searchScope === 'stories' && (
          <div className="space-y-3">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <div className="vellum-glass-subtle vellum-radius-sm flex items-center gap-1 overflow-x-auto p-1">
                {formatTabs.map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setFormat(tab.id)}
                    className={`vellum-radius-sm px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-all cursor-pointer ${
                      format === tab.id
                        ? 'bg-white text-[#171614] shadow-sm dark:bg-[#23262e] dark:text-[#f3f1ec]'
                        : 'vellum-muted hover:text-[var(--vellum-ink)]'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Button
                  variant={showFilters || hasFilters ? 'primary' : 'glass'}
                  size="sm"
                  onClick={() => setShowFilters((v) => !v)}
                >
                  <SlidersHorizontal className="h-3.5 w-3.5" />
                  {showFilters ? t.discover.hideFilters : t.discover.filters}
                </Button>

                <select
                  aria-label={t.discover.sortLabel}
                  value={sort}
                  onChange={(e) => setSort(e.target.value as StorySortMode)}
                  className="vellum-glass vellum-radius-sm h-9 px-3 text-xs font-medium outline-none"
                >
                  {(Object.keys(sortLabels) as StorySortMode[]).map((k) => (
                    <option key={k} value={k}>
                      {sortLabels[k]}
                    </option>
                  ))}
                </select>

                {hasFilters && (
                  <Button variant="ghost" size="sm" onClick={clearAllFilters}>
                    <RotateCcw className="h-3.5 w-3.5" />
                    {t.discover.clearFilters}
                  </Button>
                )}
              </div>
            </div>

            {showFilters && (
              <div className="vellum-glass-subtle vellum-radius-md grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-5">
                <select
                  aria-label={t.discover.genreAll}
                  value={genre}
                  onChange={(e) => {
                    setGenre(e.target.value);
                    setSubgenre('All');
                  }}
                  className="vellum-surface vellum-radius-sm h-9 px-3 text-xs outline-none"
                >
                  <option value="All">{t.discover.genreAll}</option>
                  {genres.map((g) => (
                    <option key={g.id} value={g.nameEn}>
                      {getGenreLabel(g, locale)}
                    </option>
                  ))}
                </select>

                <select
                  aria-label={t.discover.subgenreAll}
                  value={subgenre}
                  disabled={subgenreOptions.length === 0}
                  onChange={(e) => setSubgenre(e.target.value)}
                  className="vellum-surface vellum-radius-sm h-9 px-3 text-xs outline-none disabled:opacity-50"
                >
                  <option value="All">{t.discover.subgenreAll}</option>
                  {subgenreOptions.map((sg) => (
                    <option key={sg} value={sg}>
                      {sg}
                    </option>
                  ))}
                </select>

                <select
                  aria-label={t.discover.moodAll}
                  value={mood}
                  onChange={(e) => setMood(e.target.value)}
                  className="vellum-surface vellum-radius-sm h-9 px-3 text-xs outline-none"
                >
                  <option value="All">{t.discover.moodAll}</option>
                  {MOOD_OPTIONS.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>

                <select
                  aria-label={t.discover.themeAll}
                  value={theme}
                  onChange={(e) => setTheme(e.target.value)}
                  className="vellum-surface vellum-radius-sm h-9 px-3 text-xs outline-none"
                >
                  <option value="All">{t.discover.themeAll}</option>
                  {THEME_OPTIONS.map((th) => (
                    <option key={th} value={th}>
                      {th}
                    </option>
                  ))}
                </select>

                <select
                  aria-label={t.discover.languageAll}
                  value={storyLang}
                  onChange={(e) => setStoryLang(e.target.value)}
                  className="vellum-surface vellum-radius-sm h-9 px-3 text-xs outline-none"
                >
                  <option value="All">{t.discover.languageAll}</option>
                  {STORY_LANGUAGE_OPTIONS.map((lang) => (
                    <option key={lang.code} value={lang.code}>
                      {lang.label}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>
        )}

        {error && (
          <div className="vellum-radius-md border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-700 dark:text-rose-300">
            {error}
          </div>
        )}

        {/* Results */}
        {loading ? (
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
            {Array.from({ length: 5 }).map((_, i) => (
              <StoryCardSkeleton key={i} />
            ))}
          </div>
        ) : searchScope === 'authors' ? (
          authors.length === 0 ? (
            <EmptyState
              icon={<Users className="h-8 w-8" />}
              title={t.discover.noWritersFound}
              description={t.discover.noResultsDesc}
            />
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {authors.map((a) => (
                <button
                  key={a.uid}
                  type="button"
                  onClick={() => onNavigate({ view: 'profile', uid: a.uid })}
                  className="vellum-glass-subtle vellum-interactive vellum-radius-md flex items-center gap-3 p-4 text-left cursor-pointer"
                >
                  <div className="vellum-accent-bg flex h-11 w-11 shrink-0 items-center justify-center rounded-full font-display-serif text-base font-medium">
                    {(a.penName || a.displayName).slice(0, 1).toUpperCase()}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1">
                      <span className="truncate text-sm font-medium">
                        {a.penName || a.displayName}
                      </span>
                      {a.isVerifiedAuthor && (
                        <BadgeCheck className="vellum-accent-text h-3.5 w-3.5 shrink-0" />
                      )}
                    </div>
                    <p className="vellum-muted truncate text-xs vellum-tabular">
                      @{a.handle} · {a.followerCount} {t.discover.followers}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          )
        ) : searchScope === 'clubs' ? (
          clubs.length === 0 ? (
            <EmptyState
              icon={<Users className="h-8 w-8" />}
              title={t.discover.noClubsFound}
              description={t.clubs.emptyDesc}
              actionLabel={t.discover.openClub}
              onAction={() => onNavigate({ view: 'clubs' })}
            />
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {clubs.map((club) => (
                <button
                  key={club.id}
                  type="button"
                  onClick={() => onNavigate({ view: 'clubs', clubId: club.id })}
                  className="vellum-glass-subtle vellum-interactive vellum-radius-md p-4 text-left cursor-pointer"
                >
                  <h3 className="font-display-serif text-base font-medium">{club.name}</h3>
                  <p className="vellum-muted mt-1 line-clamp-2 text-xs">{club.description}</p>
                  <p className="vellum-soft mt-3 text-[11px] vellum-tabular">
                    {club.genre} · {club.memberCount} {t.discover.members} · {club.postCount} {t.discover.posts}
                  </p>
                </button>
              ))}
            </div>
          )
        ) : stories.length === 0 ? (
          <EmptyState
            icon={<BookMarked className="h-8 w-8" />}
            title={t.discover.noResultsTitle}
            description={t.discover.noResultsDesc}
            actionLabel={hasFilters ? t.discover.clearFilters : user ? t.nav.studio : t.common.signIn}
            onAction={() => {
              if (hasFilters) clearAllFilters();
              else if (user) onNavigate({ view: 'studio' });
              else onSignIn();
            }}
          />
        ) : (
          <>
            <div className="flex items-center justify-between text-xs vellum-muted vellum-tabular">
              <span>{t.discover.catalogTitle}</span>
              <span>
                {stories.length} {t.discover.resultsCount}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
              {stories.map((story, idx) => (
                <StoryCard
                  key={story.id}
                  story={story}
                  index={idx}
                  genreDisplayName={genreDisplayMap.get(story.primaryGenre)}
                  hoverZoom={prefs.library.coverHoverZoom}
                  onOpen={(storyId) => onNavigate({ view: 'story', storyId })}
                />
              ))}
            </div>
            {hasMore && (
              <div className="flex justify-center pt-4">
                <Button
                  variant="glass"
                  loading={loadingMore}
                  onClick={() => loadStories(false, cursor)}
                >
                  {t.common.viewAll}
                </Button>
              </div>
            )}
          </>
        )}
      </section>

      {/* Trending Shelf */}
      {showEditorialShelves && trendingShelf.length >= 2 && (
        <section className="space-y-3 border-t vellum-divider pt-6">
          <div className="flex items-baseline justify-between">
            <h2 className="font-display-serif text-xl font-medium">{t.discover.trendingTitle}</h2>
            <button
              type="button"
              onClick={() => {
                setSort('popular');
                document.getElementById('vellum-catalog-section')?.scrollIntoView({ behavior: 'smooth' });
              }}
              className="vellum-accent-text text-xs font-medium hover:underline cursor-pointer"
            >
              {t.common.viewAll}
            </button>
          </div>
          <div className="grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3 md:grid-cols-5">
            {trendingShelf.map((story, idx) => (
              <StoryCard
                key={story.id}
                story={story}
                index={idx}
                genreDisplayName={genreDisplayMap.get(story.primaryGenre)}
                hoverZoom={prefs.library.coverHoverZoom}
                onOpen={(storyId) => onNavigate({ view: 'story', storyId })}
              />
            ))}
          </div>
        </section>
      )}

      {/* New Releases Shelf */}
      {showEditorialShelves && newReleasesShelf.length >= 2 && (
        <section className="space-y-3 border-t vellum-divider pt-6">
          <div className="flex items-baseline justify-between">
            <h2 className="font-display-serif text-xl font-medium">{t.discover.newReleasesTitle}</h2>
            <span className="vellum-soft text-xs">{t.discover.recentlyUpdatedTitle}</span>
          </div>
          <div className="grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3 md:grid-cols-5">
            {newReleasesShelf.map((story, idx) => (
              <StoryCard
                key={story.id}
                story={story}
                index={idx}
                genreDisplayName={genreDisplayMap.get(story.primaryGenre)}
                hoverZoom={prefs.library.coverHoverZoom}
                onOpen={(storyId) => onNavigate({ view: 'story', storyId })}
              />
            ))}
          </div>
        </section>
      )}

      {/* Hidden Gems Shelf */}
      {showEditorialShelves && hiddenGemsShelf.length >= 2 && (
        <section className="space-y-3 border-t vellum-divider pt-6">
          <div className="flex items-baseline justify-between">
            <h2 className="font-display-serif text-xl font-medium">{t.discover.hiddenGemsTitle}</h2>
            <button
              type="button"
              onClick={() => {
                setSort('hidden_gems');
                document.getElementById('vellum-catalog-section')?.scrollIntoView({ behavior: 'smooth' });
              }}
              className="vellum-accent-text text-xs font-medium hover:underline cursor-pointer"
            >
              {t.common.viewAll}
            </button>
          </div>
          <div className="grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3 md:grid-cols-5">
            {hiddenGemsShelf.map((story, idx) => (
              <StoryCard
                key={story.id}
                story={story}
                index={idx}
                genreDisplayName={genreDisplayMap.get(story.primaryGenre)}
                hoverZoom={prefs.library.coverHoverZoom}
                onOpen={(storyId) => onNavigate({ view: 'story', storyId })}
              />
            ))}
          </div>
        </section>
      )}

      {/* Completed Reads Shelf */}
      {showEditorialShelves && completedShelf.length > 0 && (
        <section className="space-y-3 border-t vellum-divider pt-6">
          <div className="flex items-baseline justify-between">
            <h2 className="font-display-serif text-xl font-medium">{t.discover.completedTitle}</h2>
            <button
              type="button"
              onClick={() => {
                setSort('completed');
                document.getElementById('vellum-catalog-section')?.scrollIntoView({ behavior: 'smooth' });
              }}
              className="vellum-accent-text text-xs font-medium hover:underline cursor-pointer"
            >
              {t.common.viewAll}
            </button>
          </div>
          <div className="grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3 md:grid-cols-5">
            {completedShelf.map((story, idx) => (
              <StoryCard
                key={story.id}
                story={story}
                index={idx}
                genreDisplayName={genreDisplayMap.get(story.primaryGenre)}
                hoverZoom={prefs.library.coverHoverZoom}
                onOpen={(storyId) => onNavigate({ view: 'story', storyId })}
              />
            ))}
          </div>
        </section>
      )}

      {/* Featured Writers Row */}
      {showEditorialShelves && featuredWriters.length > 0 && (
        <section className="space-y-4 border-t vellum-divider pt-6">
          <div className="flex items-baseline justify-between">
            <h2 className="font-display-serif text-xl font-medium">{t.discover.popularAuthorsTitle}</h2>
            <button
              type="button"
              onClick={() => {
                setSearchScope('authors');
                document.getElementById('vellum-catalog-section')?.scrollIntoView({ behavior: 'smooth' });
              }}
              className="vellum-accent-text text-xs font-medium hover:underline cursor-pointer"
            >
              {t.common.viewAll}
            </button>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {featuredWriters.map((writer) => (
              <button
                key={writer.uid}
                type="button"
                onClick={() => onNavigate({ view: 'profile', uid: writer.uid })}
                className="vellum-glass-subtle vellum-interactive vellum-radius-md flex items-center gap-3 p-3.5 text-left cursor-pointer"
              >
                <div className="vellum-accent-bg flex h-10 w-10 shrink-0 items-center justify-center rounded-full font-display-serif text-sm font-medium">
                  {(writer.penName || writer.displayName).slice(0, 1).toUpperCase()}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1">
                    <span className="truncate text-sm font-medium">
                      {writer.penName || writer.displayName}
                    </span>
                    {writer.isVerifiedAuthor && (
                      <BadgeCheck className="vellum-accent-text h-3.5 w-3.5 shrink-0" />
                    )}
                  </div>
                  <p className="vellum-muted truncate text-xs vellum-tabular">
                    @{writer.handle} · {writer.followerCount} {t.discover.followers}
                  </p>
                </div>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Explicit Reading Preferences Modal */}
      <Modal
        open={prefsModalOpen}
        onClose={() => setPrefsModalOpen(false)}
        title={t.discover.prefsModalTitle}
        subtitle={t.discover.prefsModalSubtitle}
        maxWidthClass="max-w-lg"
      >
        <form onSubmit={handleSavePrefs} className="space-y-5">
          <div className="space-y-2">
            <p className="text-xs font-medium vellum-muted">{t.discover.prefsGenres}</p>
            <div className="flex flex-wrap gap-1.5">
              {genres.map((g) => {
                const selected = draftPrefs.preferredGenres.includes(g.nameEn);
                return (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => toggleDraftValue('preferredGenres', g.nameEn, 10)}
                    className={`vellum-radius-sm border px-2.5 py-1 text-xs transition cursor-pointer ${
                      selected
                        ? 'vellum-accent-bg border-transparent'
                        : 'vellum-surface hover:border-[var(--vellum-accent)]'
                    }`}
                  >
                    {getGenreLabel(g, locale)}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-medium vellum-muted">{t.discover.prefsMoods}</p>
            <div className="flex flex-wrap gap-1.5">
              {MOOD_OPTIONS.map((m) => {
                const selected = draftPrefs.preferredMoods.includes(m);
                return (
                  <button
                    key={m}
                    type="button"
                    onClick={() => toggleDraftValue('preferredMoods', m, 8)}
                    className={`vellum-radius-sm border px-2.5 py-1 text-xs transition cursor-pointer ${
                      selected
                        ? 'vellum-accent-bg border-transparent'
                        : 'vellum-surface hover:border-[var(--vellum-accent)]'
                    }`}
                  >
                    {m}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-medium vellum-muted">{t.discover.prefsLanguages}</p>
            <div className="flex flex-wrap gap-1.5">
              {STORY_LANGUAGE_OPTIONS.map((lang) => {
                const selected = draftPrefs.preferredLanguages.includes(lang.code);
                return (
                  <button
                    key={lang.code}
                    type="button"
                    onClick={() => toggleDraftValue('preferredLanguages', lang.code, 8)}
                    className={`vellum-radius-sm border px-2.5 py-1 text-xs transition cursor-pointer ${
                      selected
                        ? 'vellum-accent-bg border-transparent'
                        : 'vellum-surface hover:border-[var(--vellum-accent)]'
                    }`}
                  >
                    {lang.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex items-center justify-between border-t vellum-divider pt-3">
            <Button type="button" variant="ghost" size="sm" onClick={handleResetPrefs}>
              {t.discover.recommendedReset}
            </Button>
            <div className="flex items-center gap-2">
              <Button type="button" variant="ghost" onClick={() => setPrefsModalOpen(false)}>
                {t.common.cancel}
              </Button>
              <Button type="submit" variant="primary" loading={savingPrefs}>
                {t.discover.prefsSave}
              </Button>
            </div>
          </div>
        </form>
      </Modal>
    </div>
  );
}
