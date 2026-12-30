import { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  MessageSquare,
  Plus,
  Search,
  Send,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
} from 'lucide-react';
import { getGenreLabel, listGenres } from '../../services/genreService';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { useI18n } from '../../i18n/I18nContext';
import { Button } from '../../design-system/primitives/Button';
import { EmptyState } from '../../design-system/primitives/Feedback';
import { Modal } from '../../design-system/primitives/Modal';
import {
  createClub,
  createClubPost,
  deleteClubPost,
  isClubMember,
  listClubPosts,
  listClubs,
  toggleClubMembership,
} from '../../services/clubService';
import { formatRelativeDate } from '../../lib/textUtils';
import { getFriendlyErrorMessage } from '../../lib/firestoreErrors';
import type { AppRoute, ClubPost, GenreDefinition, ReadingClub } from '../../types/domain';

interface ClubsViewProps {
  initialClubId?: string;
  onNavigate: (route: AppRoute) => void;
  onSignIn: () => void;
}

const CATEGORY_LABELS: Record<ReadingClub['category'], string> = {
  book_club: 'Book Club',
  writing_circle: 'Writing Circle',
  fandom: 'Fandom',
  genre: 'Genre Lounge',
};

export function ClubsView({ initialClubId, onNavigate, onSignIn }: ClubsViewProps) {
  const { user, profile } = useAuth();
  const { notify } = useToast();
  const { dict: t, locale } = useI18n();

  const [clubs, setClubs] = useState<ReadingClub[]>([]);
  const [genres, setGenres] = useState<GenreDefinition[]>([]);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<ReadingClub['category'] | 'all'>('all');
  const [loading, setLoading] = useState(true);

  const [selectedClub, setSelectedClub] = useState<ReadingClub | null>(null);
  const [isMember, setIsMember] = useState(false);
  const [posts, setPosts] = useState<ClubPost[]>([]);
  const [loadingPosts, setLoadingPosts] = useState(false);

  const [createOpen, setCreateOpen] = useState(false);
  const [clubName, setClubName] = useState('');
  const [clubDesc, setClubDesc] = useState('');
  const [clubCat, setClubCat] = useState<ReadingClub['category']>('book_club');
  const [clubGenre, setClubGenre] = useState<string>('Literary Fiction');
  const [creating, setCreating] = useState(false);

  const [postTitle, setPostTitle] = useState('');
  const [postBody, setPostBody] = useState('');
  const [posting, setPosting] = useState(false);

  useEffect(() => {
    listGenres(false).then(setGenres).catch(() => {});
  }, []);

  const loadDirectory = useCallback(async () => {
    setLoading(true);
    try {
      const list = await listClubs(search);
      setClubs(list);
      if (initialClubId && !selectedClub) {
        const match = list.find((c) => c.id === initialClubId);
        if (match) setSelectedClub(match);
      }
    } catch (err) {
      notify(getFriendlyErrorMessage(err), 'error');
    } finally {
      setLoading(false);
    }
  }, [search, initialClubId, selectedClub, notify]);

  useEffect(() => {
    loadDirectory();
  }, [loadDirectory]);

  const loadClubDetail = useCallback(
    async (club: ReadingClub) => {
      setLoadingPosts(true);
      try {
        const [postItems, memberStatus] = await Promise.all([
          listClubPosts(club.id),
          user ? isClubMember(club.id, user.uid) : Promise.resolve(false),
        ]);
        setPosts(postItems);
        setIsMember(memberStatus);
      } catch (err) {
        notify(getFriendlyErrorMessage(err), 'error');
      } finally {
        setLoadingPosts(false);
      }
    },
    [user, notify]
  );

  useEffect(() => {
    if (selectedClub) loadClubDetail(selectedClub);
  }, [selectedClub, loadClubDetail]);

  const handleCreateClub = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !profile) return onSignIn();
    if (!clubName.trim()) return;
    setCreating(true);
    try {
      const created = await createClub(profile, {
        name: clubName,
        description: clubDesc,
        category: clubCat,
        genre: clubGenre,
        visibility: 'public',
      });
      setClubs((prev) => [created, ...prev]);
      setSelectedClub(created);
      setIsMember(true);
      setCreateOpen(false);
      setClubName('');
      setClubDesc('');
      notify(t.common.saved, 'success');
    } catch (err) {
      notify(getFriendlyErrorMessage(err), 'error');
    } finally {
      setCreating(false);
    }
  };

  const handleToggleMembership = async () => {
    if (!user) return onSignIn();
    if (!selectedClub) return;
    try {
      const next = await toggleClubMembership(selectedClub.id, user.uid, isMember);
      setIsMember(next);
      setSelectedClub((prev) =>
        prev ? { ...prev, memberCount: Math.max(0, prev.memberCount + (next ? 1 : -1)) } : prev
      );
      setClubs((prev) =>
        prev.map((c) =>
          c.id === selectedClub.id ? { ...c, memberCount: Math.max(0, c.memberCount + (next ? 1 : -1)) } : c
        )
      );
      notify(next ? t.clubs.joined : t.clubs.leave, 'info');
    } catch (err) {
      notify(getFriendlyErrorMessage(err), 'error');
    }
  };

  const handleCreatePost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !profile) return onSignIn();
    if (!selectedClub || !postTitle.trim() || !postBody.trim()) return;
    setPosting(true);
    try {
      const created = await createClubPost(selectedClub.id, profile, postTitle, postBody);
      setPosts((prev) => [created, ...prev]);
      setPostTitle('');
      setPostBody('');
      notify(t.common.saved, 'success');
    } catch (err) {
      notify(getFriendlyErrorMessage(err), 'error');
    } finally {
      setPosting(false);
    }
  };

  const handleDeletePost = async (postId: string) => {
    if (!selectedClub) return;
    try {
      await deleteClubPost(selectedClub.id, postId);
      setPosts((prev) => prev.filter((p) => p.id !== postId));
      notify(t.common.done, 'info');
    } catch (err) {
      notify(getFriendlyErrorMessage(err), 'error');
    }
  };

  const filteredClubs = clubs.filter(
    (c) => categoryFilter === 'all' || c.category === categoryFilter
  );

  if (selectedClub) {
    return (
      <div className="mx-auto max-w-4xl space-y-6 px-4 py-6 sm:px-6 sm:py-8">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <button
              type="button"
              onClick={() => setSelectedClub(null)}
              aria-label={t.clubs.backToClubs}
              className="vellum-glass vellum-radius-sm mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center cursor-pointer"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
            <div>
              <p className="vellum-muted text-xs">
                {CATEGORY_LABELS[selectedClub.category]} · {selectedClub.genre}
              </p>
              <h1 className="font-display-serif text-2xl font-medium sm:text-3xl">
                {selectedClub.name}
              </h1>
              <p className="vellum-muted mt-1 max-w-2xl text-sm leading-relaxed">
                {selectedClub.description}
              </p>
              <p className="vellum-soft mt-2 text-xs vellum-tabular">
                {selectedClub.memberCount} {t.clubs.members} · {posts.length} {t.clubs.posts} · {t.common.by} {selectedClub.ownerName}
              </p>
            </div>
          </div>
          <Button
            variant={isMember ? 'glass' : 'primary'}
            size="sm"
            onClick={handleToggleMembership}
          >
            {isMember ? <UserCheck className="h-3.5 w-3.5" /> : <UserPlus className="h-3.5 w-3.5" />}
            {isMember ? t.clubs.joined : t.clubs.join}
          </Button>
        </div>

        {/* New Discussion Composer */}
        <form onSubmit={handleCreatePost} className="vellum-glass-subtle vellum-radius-md space-y-3 p-4">
          <input
            type="text"
            maxLength={120}
            value={postTitle}
            onChange={(e) => setPostTitle(e.target.value)}
            placeholder={t.clubs.newPostTitle}
            className="vellum-surface vellum-radius-sm h-9 w-full px-3 text-sm outline-none"
          />
          <textarea
            rows={3}
            maxLength={3000}
            value={postBody}
            onChange={(e) => setPostBody(e.target.value)}
            placeholder={t.clubs.newPostBody}
            className="vellum-surface vellum-radius-sm w-full resize-none p-3 text-sm outline-none"
          />
          <div className="flex justify-end">
            <Button
              type="submit"
              variant="primary"
              size="sm"
              loading={posting}
              disabled={!postTitle.trim() || !postBody.trim()}
            >
              <Send className="h-3.5 w-3.5" />
              {t.clubs.publishPost}
            </Button>
          </div>
        </form>

        {/* Discussion List */}
        {loadingPosts ? (
          <div className="space-y-3">
            {[1, 2].map((i) => (
              <div key={i} className="vellum-skeleton vellum-radius-md h-24" />
            ))}
          </div>
        ) : posts.length === 0 ? (
          <EmptyState
            icon={<MessageSquare className="h-7 w-7" />}
            title={t.clubs.noPostsYet}
            description={t.clubs.subtitle}
          />
        ) : (
          <div className="space-y-3">
            {posts.map((post) => (
              <article key={post.id} className="vellum-glass-subtle vellum-radius-md space-y-2 p-4 sm:p-5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="font-display-serif text-lg font-medium">{post.title}</h3>
                    <button
                      type="button"
                      onClick={() => onNavigate({ view: 'profile', uid: post.authorId })}
                      className="vellum-muted text-xs hover:underline cursor-pointer"
                    >
                      {post.authorName} · @{post.authorHandle} · {formatRelativeDate(post.createdAt)}
                    </button>
                  </div>
                  {(user?.uid === post.authorId || user?.uid === selectedClub.ownerId) && (
                    <button
                      type="button"
                      aria-label={t.common.delete}
                      onClick={() => handleDeletePost(post.id)}
                      className="vellum-soft p-1 hover:text-rose-500 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
                <p className="whitespace-pre-line text-sm leading-relaxed">{post.body}</p>
              </article>
            ))}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-6 sm:px-6 sm:py-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display-serif text-2xl font-medium sm:text-3xl">{t.clubs.title}</h1>
          <p className="vellum-muted text-xs">{t.clubs.subtitle}</p>
        </div>
        <Button
          variant="primary"
          size="sm"
          onClick={() => (user ? setCreateOpen(true) : onSignIn())}
        >
          <Plus className="h-3.5 w-3.5" />
          {t.clubs.newClub}
        </Button>
      </div>

      {/* Filters */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="vellum-glass-subtle vellum-radius-sm flex w-fit max-w-full items-center gap-1 overflow-x-auto p-1">
          {([
            ['all', t.common.all],
            ['book_club', 'Book Clubs'],
            ['writing_circle', 'Writing Circles'],
            ['genre', 'Genres'],
            ['fandom', 'Fandom'],
          ] as const).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setCategoryFilter(key)}
              className={`vellum-radius-sm px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition cursor-pointer ${
                categoryFilter === key
                  ? 'bg-white text-[#171614] shadow-sm dark:bg-[#23262e] dark:text-[#f3f1ec]'
                  : 'vellum-muted hover:text-[var(--vellum-ink)]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="relative sm:w-64">
          <Search className="vellum-soft pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t.common.search}
            className="vellum-glass vellum-radius-sm h-9 w-full pl-8 pr-3 text-xs outline-none"
          />
        </div>
      </div>

      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="vellum-skeleton vellum-radius-md h-36" />
          ))}
        </div>
      ) : filteredClubs.length === 0 ? (
        <EmptyState
          icon={<Users className="h-8 w-8" />}
          title={t.clubs.emptyTitle}
          description={t.clubs.emptyDesc}
          actionLabel={user ? t.clubs.newClub : t.common.signIn}
          onAction={() => (user ? setCreateOpen(true) : onSignIn())}
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filteredClubs.map((club) => (
            <button
              key={club.id}
              type="button"
              onClick={() => setSelectedClub(club)}
              className="vellum-glass-subtle vellum-interactive vellum-radius-md flex flex-col justify-between p-5 text-left cursor-pointer"
            >
              <div>
                <p className="vellum-soft text-[11px] font-medium">
                  {CATEGORY_LABELS[club.category]} · {club.genre}
                </p>
                <h3 className="font-display-serif mt-1 text-lg font-medium">{club.name}</h3>
                <p className="vellum-muted mt-1.5 line-clamp-2 text-xs leading-relaxed">
                  {club.description}
                </p>
              </div>
              <div className="vellum-soft mt-4 flex items-center justify-between border-t vellum-divider pt-3 text-xs vellum-tabular">
                <span>
                  {club.memberCount} {t.clubs.members}
                </span>
                <span>
                  {club.postCount} {t.clubs.posts}
                </span>
              </div>
            </button>
          ))}
        </div>
      )}

      {/* Create Club Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title={t.clubs.createTitle}
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleCreateClub} className="space-y-3.5">
          <div className="space-y-1">
            <label htmlFor="club-name" className="vellum-muted text-xs font-medium">
              {t.clubs.clubName}
            </label>
            <input
              id="club-name"
              required
              maxLength={80}
              value={clubName}
              onChange={(e) => setClubName(e.target.value)}
              className="vellum-surface vellum-radius-sm h-10 w-full px-3 text-sm outline-none"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label htmlFor="club-cat" className="vellum-muted text-xs font-medium">
                {t.clubs.clubCategory}
              </label>
              <select
                id="club-cat"
                value={clubCat}
                onChange={(e) => setClubCat(e.target.value as ReadingClub['category'])}
                className="vellum-surface vellum-radius-sm h-9 w-full px-2.5 text-xs outline-none"
              >
                <option value="book_club">Book Club</option>
                <option value="writing_circle">Writing Circle</option>
                <option value="genre">Genre Lounge</option>
                <option value="fandom">Fandom</option>
              </select>
            </div>
            <div className="space-y-1">
              <label htmlFor="club-genre" className="vellum-muted text-xs font-medium">
                {t.clubs.clubGenre}
              </label>
              <select
                id="club-genre"
                value={clubGenre}
                onChange={(e) => setClubGenre(e.target.value)}
                className="vellum-surface vellum-radius-sm h-9 w-full px-2.5 text-xs outline-none"
              >
                {genres.map((g) => (
                  <option key={g.id} value={g.nameEn}>
                    {getGenreLabel(g, locale)}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="space-y-1">
            <label htmlFor="club-desc" className="vellum-muted text-xs font-medium">
              {t.clubs.clubDesc}
            </label>
            <textarea
              id="club-desc"
              rows={3}
              maxLength={600}
              required
              value={clubDesc}
              onChange={(e) => setClubDesc(e.target.value)}
              className="vellum-surface vellum-radius-sm w-full resize-none p-3 text-sm outline-none"
            />
          </div>
          <div className="flex justify-end gap-2 border-t vellum-divider pt-3">
            <Button variant="ghost" type="button" onClick={() => setCreateOpen(false)}>
              {t.common.cancel}
            </Button>
            <Button variant="primary" type="submit" loading={creating}>
              {t.common.create}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
