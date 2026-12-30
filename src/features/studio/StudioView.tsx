import { useCallback, useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  BarChart3,
  BookOpen,
  ExternalLink,
  Eye,
  EyeOff,
  Feather,
  GripVertical,
  Layers,
  MessageSquare,
  PenTool,
  Plus,
  Trash2,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { useI18n } from '../../i18n/I18nContext';
import { Button } from '../../design-system/primitives/Button';
import { BookCover } from '../../design-system/primitives/BookCover';
import { EmptyState } from '../../design-system/primitives/Feedback';
import { Modal } from '../../design-system/primitives/Modal';
import {
  createStory,
  deleteStory,
  listStoriesByAuthor,
  updateStory,
  type StoryFormInput,
} from '../../services/storyService';
import {
  createChapter,
  deleteChapter,
  listChapters,
  updateChapter,
} from '../../services/chapterService';
import { reorderChapters } from '../../services/chapterVersionService';
import {
  deleteComment,
  listCommentsForChapter,
  setCommentHidden,
} from '../../services/commentService';
import { createSeries, deleteSeries, listSeriesByAuthor } from '../../services/seriesService';
import {
  listMyModerationAppeals,
  submitModerationAppeal,
} from '../../services/publishingPolicyService';
import { formatFormatLabel, formatRelativeDate, formatStatusLabel } from '../../lib/textUtils';
import { getFriendlyErrorMessage } from '../../lib/firestoreErrors';
import { WriterOnboardingModal } from './WriterOnboardingModal';
import { StoryWizardModal } from './StoryWizardModal';
import { RichChapterEditor } from './RichChapterEditor';
import { WriterDashboard } from './WriterDashboard';
import type {
  AppRoute,
  Chapter,
  ChapterStatus,
  CommentItem,
  ModerationAppeal,
  Story,
  StorySeries,
} from '../../types/domain';

interface StudioViewProps {
  initialStoryId?: string;
  initialChapterId?: string;
  initialTab?: 'works' | 'dashboard' | 'series' | 'comments';
  onNavigate: (route: AppRoute) => void;
  onSignIn: () => void;
}

interface AuthorCommentRow extends CommentItem {
  storyTitle: string;
  chapterTitle: string;
}

export function StudioView({
  initialStoryId,
  initialChapterId,
  initialTab = 'works',
  onNavigate,
  onSignIn,
}: StudioViewProps) {
  const { user, profile, refreshProfile } = useAuth();
  const { notify } = useToast();
  const { t, dict } = useI18n();

  const [tab, setTab] = useState<'works' | 'dashboard' | 'series' | 'comments'>(initialTab);
  const [stories, setStories] = useState<Story[]>([]);
  const [seriesList, setSeriesList] = useState<StorySeries[]>([]);
  const [myAppeals, setMyAppeals] = useState<ModerationAppeal[]>([]);
  const [appealTarget, setAppealTarget] = useState<Story | null>(null);
  const [appealStatement, setAppealStatement] = useState('');
  const [submittingAppeal, setSubmittingAppeal] = useState(false);
  const [selectedStory, setSelectedStory] = useState<Story | null>(null);
  const [chapters, setChapters] = useState<Chapter[]>([]);
  const [activeChapter, setActiveChapter] = useState<Chapter | null>(null);
  const [loading, setLoading] = useState(true);
  const [dragIdx, setDragIdx] = useState<number | null>(null);

  // Comments moderation tab state
  const [commentRows, setCommentRows] = useState<AuthorCommentRow[]>([]);
  const [loadingComments, setLoadingComments] = useState(false);
  const [commentFilter, setCommentFilter] = useState<'all' | 'visible' | 'hidden'>('all');
  const [commentStoryFilter, setCommentStoryFilter] = useState<string>('all');

  const [onboardingOpen, setOnboardingOpen] = useState(false);
  const [wizardOpen, setWizardOpen] = useState(false);
  const [editingStory, setEditingStory] = useState<Story | null>(null);

  const [seriesModalOpen, setSeriesModalOpen] = useState(false);
  const [newSeriesTitle, setNewSeriesTitle] = useState('');
  const [newSeriesDesc, setNewSeriesDesc] = useState('');
  const [savingSeries, setSavingSeries] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<{
    label: string;
    run: () => Promise<void>;
  } | null>(null);
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  const loadWorkspace = useCallback(async () => {
    if (!user) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const [storyItems, serItems, appeals] = await Promise.all([
        listStoriesByAuthor(user.uid, false),
        listSeriesByAuthor(user.uid),
        listMyModerationAppeals(user.uid),
      ]);
      setStories(storyItems);
      setSeriesList(serItems);
      setMyAppeals(appeals);
      if (initialStoryId) {
        const found = storyItems.find((s) => s.id === initialStoryId);
        if (found) setSelectedStory(found);
      }
    } catch (err) {
      notify(getFriendlyErrorMessage(err), 'error');
    } finally {
      setLoading(false);
    }
  }, [user, initialStoryId, notify]);

  useEffect(() => {
    loadWorkspace();
  }, [loadWorkspace]);

  const loadStoryChapters = useCallback(
    async (story: Story) => {
      try {
        const list = await listChapters(story.id, true);
        setChapters(list);
        if (initialChapterId) {
          const found = list.find((c) => c.id === initialChapterId);
          if (found) setActiveChapter(found);
        }
      } catch (err) {
        notify(getFriendlyErrorMessage(err), 'error');
      }
    },
    [initialChapterId, notify]
  );

  useEffect(() => {
    if (selectedStory) loadStoryChapters(selectedStory);
  }, [selectedStory, loadStoryChapters]);

  // Load comments across author's stories when opening Comments tab
  const loadAllAuthorComments = useCallback(async () => {
    if (!user || stories.length === 0) {
      setCommentRows([]);
      return;
    }
    setLoadingComments(true);
    try {
      const rows: AuthorCommentRow[] = [];
      const targetStories =
        commentStoryFilter === 'all'
          ? stories.slice(0, 6)
          : stories.filter((s) => s.id === commentStoryFilter);

      for (const s of targetStories) {
        const chs = await listChapters(s.id, true);
        const published = chs.filter((c) => c.status === 'published' && c.commentCount > 0).slice(0, 8);
        const lists = await Promise.all(
          published.map(async (c) => {
            const cms = await listCommentsForChapter(s.id, c.id);
            return cms.map((cm) => ({
              ...cm,
              storyTitle: s.title,
              chapterTitle: c.title,
            }));
          })
        );
        for (const list of lists) rows.push(...list);
      }
      rows.sort((a, b) => (b.createdAt?.seconds ?? 0) - (a.createdAt?.seconds ?? 0));
      setCommentRows(rows);
    } catch (err) {
      notify(getFriendlyErrorMessage(err), 'error');
    } finally {
      setLoadingComments(false);
    }
  }, [user, stories, commentStoryFilter, notify]);

  useEffect(() => {
    if (tab === 'comments' && !selectedStory) {
      loadAllAuthorComments();
    }
  }, [tab, selectedStory, loadAllAuthorComments]);

  const handleWizardSubmit = async (form: StoryFormInput) => {
    if (!user || !profile) return;
    try {
      if (editingStory) {
        await updateStory(editingStory.id, profile.penName || profile.displayName, form);
        notify(t('common.saved'), 'success');
      } else {
        const created = await createStory(profile, form);
        setSelectedStory(created);
        setTab('works');
        notify(t('common.saved'), 'success');
      }
      setWizardOpen(false);
      await loadWorkspace();
    } catch (err) {
      notify(getFriendlyErrorMessage(err), 'error');
    }
  };

  const handleDeleteStory = (story: Story) => {
    setConfirmDelete({
      label: story.title,
      run: async () => {
        await deleteStory(story.id);
        setStories((prev) => prev.filter((s) => s.id !== story.id));
        if (selectedStory?.id === story.id) {
          setSelectedStory(null);
          setActiveChapter(null);
        }
        notify(t('common.delete'), 'info');
      },
    });
  };

  const handleAddChapter = async () => {
    if (!user || !selectedStory) return;
    try {
      const nextOrder = chapters.length > 0 ? Math.max(...chapters.map((c) => c.order)) + 1 : 1;
      const created = await createChapter(selectedStory.id, user.uid, {
        title: `${t('story.chapterOrder', { order: nextOrder })}`,
        contentMarkdown: '',
        authorNote: '',
        order: nextOrder,
        status: 'draft',
      });
      setChapters((prev) => [...prev, created]);
      setActiveChapter(created);
      notify(t('common.saved'), 'success');
    } catch (err) {
      notify(getFriendlyErrorMessage(err), 'error');
    }
  };

  const handleSaveChapter = useCallback(
    async (
      payload: {
        title: string;
        contentMarkdown: string;
        authorNote: string;
        order: number;
        status: ChapterStatus;
      },
      notifyMessage?: string
    ) => {
      if (!selectedStory || !activeChapter) return;
      try {
        const stats = await updateChapter(selectedStory.id, activeChapter.id, payload);
        setChapters((prev) =>
          prev
            .map((c) => (c.id === activeChapter.id ? { ...c, ...payload, ...stats } : c))
            .sort((a, b) => a.order - b.order)
        );
        setActiveChapter((prev) => (prev ? { ...prev, ...payload, ...stats } : prev));
        if (notifyMessage) notify(notifyMessage, 'success');
      } catch (err) {
        notify(getFriendlyErrorMessage(err), 'error');
        throw err;
      }
    },
    [selectedStory, activeChapter, notify]
  );

  const commitReorder = async (fromIdx: number, toIdx: number) => {
    if (!selectedStory || fromIdx === toIdx || toIdx < 0 || toIdx >= chapters.length) return;
    const next = [...chapters];
    const [moved] = next.splice(fromIdx, 1);
    next.splice(toIdx, 0, moved);
    const reindexed = next.map((c, i) => ({ ...c, order: i + 1 }));
    setChapters(reindexed);
    try {
      await reorderChapters(selectedStory.id, reindexed);
      notify(t('studio.reordered'), 'info');
    } catch (err) {
      notify(getFriendlyErrorMessage(err), 'error');
      loadStoryChapters(selectedStory);
    }
  };

  const handleDeleteChapter = (ch: Chapter) => {
    if (!selectedStory) return;
    const storyId = selectedStory.id;
    setConfirmDelete({
      label: ch.title,
      run: async () => {
        await deleteChapter(storyId, ch.id);
        setChapters((prev) => prev.filter((c) => c.id !== ch.id));
        if (activeChapter?.id === ch.id) setActiveChapter(null);
        notify(t('common.delete'), 'info');
      },
    });
  };

  const handleToggleCommentHidden = async (row: AuthorCommentRow) => {
    try {
      await setCommentHidden(row.storyId, row.chapterId, row.id, !row.isHidden);
      setCommentRows((prev) =>
        prev.map((c) => (c.id === row.id ? { ...c, isHidden: !row.isHidden } : c))
      );
      notify(t('common.saved'), 'info');
    } catch (err) {
      notify(getFriendlyErrorMessage(err), 'error');
    }
  };

  const handleAuthorDeleteComment = (row: AuthorCommentRow) => {
    setConfirmDelete({
      label: row.authorName,
      run: async () => {
        await deleteComment(row.storyId, row.chapterId, row.id);
        setCommentRows((prev) => prev.filter((c) => c.id !== row.id));
        notify(t('reader.commentDeleted'), 'info');
      },
    });
  };

  const handleCreateSeries = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !newSeriesTitle.trim()) return;
    setSavingSeries(true);
    try {
      const created = await createSeries(user.uid, newSeriesTitle, newSeriesDesc);
      setSeriesList((prev) => [created, ...prev]);
      setNewSeriesTitle('');
      setNewSeriesDesc('');
      setSeriesModalOpen(false);
      notify(t('common.saved'), 'success');
    } catch (err) {
      notify(getFriendlyErrorMessage(err), 'error');
    } finally {
      setSavingSeries(false);
    }
  };

  const handleDeleteSeries = (series: StorySeries) => {
    setConfirmDelete({
      label: series.title,
      run: async () => {
        await deleteSeries(series.id);
        setSeriesList((prev) => prev.filter((s) => s.id !== series.id));
        notify(t('common.delete'), 'info');
      },
    });
  };

  if (!user) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16">
        <EmptyState
          icon={<PenTool className="h-8 w-8" />}
          title={t('studio.signInTitle')}
          description={t('studio.signInDesc')}
          actionLabel={t('common.signIn')}
          onAction={onSignIn}
        />
      </div>
    );
  }

  const filteredComments = commentRows.filter((c) => {
    if (commentFilter === 'visible') return !c.isHidden;
    if (commentFilter === 'hidden') return c.isHidden;
    return true;
  });

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-6 sm:px-6 sm:py-8">
      {/* Writer Onboarding Banner */}
      {!selectedStory && profile && !profile.isWriter && (
        <div className="vellum-glass vellum-radius-lg flex flex-wrap items-center justify-between gap-4 p-5">
          <div className="flex items-start gap-3">
            <div className="vellum-accent-soft vellum-radius-sm flex h-10 w-10 shrink-0 items-center justify-center">
              <Feather className="vellum-accent-text h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display-serif text-lg font-medium">{t('studio.onboardingTitle')}</h2>
              <p className="vellum-muted mt-0.5 text-xs">{t('studio.onboardingSubtitle')}</p>
            </div>
          </div>
          <Button variant="primary" size="sm" onClick={() => setOnboardingOpen(true)}>
            {t('studio.onboardingStart')}
          </Button>
        </div>
      )}

      {/* Workspace Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          {selectedStory && (
            <button
              type="button"
              onClick={() => {
                setSelectedStory(null);
                setActiveChapter(null);
              }}
              aria-label={t('common.back')}
              className="vellum-glass vellum-radius-sm flex h-9 w-9 items-center justify-center cursor-pointer"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
          )}
          <div>
            <h1 className="font-display-serif text-2xl font-medium">
              {selectedStory ? selectedStory.title : t('studio.title')}
            </h1>
            <p className="vellum-muted text-xs">
              {selectedStory
                ? `${formatFormatLabel(selectedStory.format)} · ${selectedStory.primaryGenre} · ${selectedStory.visibility}`
                : t('studio.subtitle')}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {selectedStory ? (
            <>
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setEditingStory(selectedStory);
                  setWizardOpen(true);
                }}
              >
                {t('studio.editStory')}
              </Button>
              <Button
                variant="glass"
                size="sm"
                onClick={() => onNavigate({ view: 'story', storyId: selectedStory.id })}
              >
                <ExternalLink className="h-3.5 w-3.5" />
                {t('studio.preview')}
              </Button>
              <Button variant="primary" size="sm" onClick={handleAddChapter}>
                <Plus className="h-3.5 w-3.5" />
                {t('studio.newChapter')}
              </Button>
            </>
          ) : (
            <>
              {profile?.isWriter && (
                <Button variant="outline" size="sm" onClick={() => setOnboardingOpen(true)}>
                  <Feather className="h-3.5 w-3.5" />
                  {t('profile.penName')}
                </Button>
              )}
              {tab === 'series' ? (
                <Button variant="primary" size="sm" onClick={() => setSeriesModalOpen(true)}>
                  <Plus className="h-3.5 w-3.5" />
                  {t('studio.seriesCreate')}
                </Button>
              ) : (
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => {
                    setEditingStory(null);
                    setWizardOpen(true);
                  }}
                >
                  <Plus className="h-3.5 w-3.5" />
                  {t('studio.newStory')}
                </Button>
              )}
            </>
          )}
        </div>
      </div>

      {/* Studio Tabs */}
      {!selectedStory && (
        <div className="flex items-center gap-1 overflow-x-auto border-b vellum-divider">
          {([
            ['works', t('studio.tabWorks'), BookOpen],
            ['dashboard', t('studio.tabDashboard'), BarChart3],
            ['series', t('studio.tabSeries'), Layers],
            ['comments', t('studio.tabComments'), MessageSquare],
          ] as const).map(([key, label, Icon]) => (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              className={`inline-flex shrink-0 items-center gap-1.5 border-b-2 px-4 py-2.5 text-sm whitespace-nowrap transition cursor-pointer ${
                tab === key
                  ? 'border-[var(--vellum-accent)] font-medium text-[var(--vellum-ink)]'
                  : 'border-transparent vellum-muted hover:text-[var(--vellum-ink)]'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {label}
            </button>
          ))}
        </div>
      )}

      {/* Works Grid */}
      {!selectedStory && tab === 'works' && (
        loading ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="vellum-skeleton vellum-radius-md h-36" />
            ))}
          </div>
        ) : stories.length === 0 ? (
          <EmptyState
            icon={<BookOpen className="h-8 w-8" />}
            title={t('studio.noStoriesTitle')}
            description={t('studio.noStoriesDesc')}
            actionLabel={t('studio.newStory')}
            onAction={() => {
              setEditingStory(null);
              setWizardOpen(true);
            }}
          />
        ) : (
          <div className="space-y-4">
            <div className="vellum-glass-subtle vellum-radius-md flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-xs">
              <div>
                <span className="font-medium">{dict.policy.openBadgeTitle}</span>
                <span className="vellum-muted ml-2">{dict.policy.openBadgeDesc}</span>
              </div>
              <button
                type="button"
                onClick={() => onNavigate({ view: 'legal', section: 'guidelines' })}
                className="vellum-accent-text hover:underline cursor-pointer"
              >
                {dict.policy.rulesTitle}
              </button>
            </div>
            <div className="grid gap-4 md:grid-cols-2">
              {stories.map((story) => {
                const modState =
                  story.status === 'removed' ? 'removed' : story.moderationState;
                const hasModNotice =
                  modState === 'correction_requested' ||
                  modState === 'temporarily_hidden' ||
                  modState === 'removed';
                return (
                  <article
                    key={story.id}
                    className="vellum-glass vellum-interactive vellum-radius-md flex flex-col gap-3 p-4"
                  >
                    <div className="flex gap-4">
                      <div className="w-20 shrink-0">
                        <BookCover
                          title={story.title}
                          coverUrl={story.coverUrl}
                          coverTone={story.coverTone}
                          hoverZoom={false}
                        />
                      </div>
                      <div className="flex min-w-0 flex-1 flex-col justify-between">
                        <div>
                          <h3 className="font-display-serif truncate text-base font-medium">
                            {story.title}
                          </h3>
                          <p className="vellum-muted mt-0.5 text-xs vellum-tabular">
                            {formatFormatLabel(story.format)} · {formatStatusLabel(story.status)} · {story.language.toUpperCase()}
                          </p>
                          <p className="vellum-soft mt-1.5 text-xs vellum-tabular">
                            {story.chapterCount} {t('common.chapters')} · {story.wordCount.toLocaleString()} {t('common.words')} · {story.readCount.toLocaleString()} {t('common.reads')}
                          </p>
                        </div>
                        <div className="mt-3 flex flex-wrap items-center gap-2">
                          <Button variant="primary" size="sm" onClick={() => setSelectedStory(story)}>
                            {t('studio.chaptersHeading')}
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => {
                              setEditingStory(story);
                              setWizardOpen(true);
                            }}
                          >
                            {t('common.edit')}
                          </Button>
                          <button
                            type="button"
                            onClick={() => handleDeleteStory(story)}
                            aria-label={t('studio.deleteStory')}
                            className="vellum-soft ml-auto p-1.5 hover:text-rose-500 cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                    {hasModNotice && (
                      <div className="border-t vellum-divider pt-2.5 text-xs space-y-1.5">
                        <p className="text-amber-700 dark:text-amber-300">
                          {modState === 'correction_requested'
                            ? dict.policy.modNoticeCorrection
                            : modState === 'temporarily_hidden'
                              ? dict.policy.modNoticeHidden
                              : dict.policy.modNoticeRemoved}
                        </p>
                        {story.moderationNote && (
                          <p className="vellum-muted">{story.moderationNote}</p>
                        )}
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            setAppealTarget(story);
                            setAppealStatement('');
                          }}
                        >
                          {dict.policy.requestAppeal}
                        </Button>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>

            {myAppeals.length > 0 && (
              <section className="vellum-glass-subtle vellum-radius-md divide-y vellum-divider overflow-hidden">
                <div className="px-4 py-2.5 text-xs font-medium vellum-muted">
                  {dict.policy.myAppealsTitle}
                </div>
                {myAppeals.map((apl) => (
                  <div key={apl.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-xs">
                    <div className="min-w-0">
                      <p className="font-medium truncate">{apl.targetTitle}</p>
                      <p className="vellum-muted">
                        {apl.status} · {formatRelativeDate(apl.createdAt)}
                        {apl.resolutionNote ? ` · ${apl.resolutionNote}` : ''}
                      </p>
                    </div>
                  </div>
                ))}
              </section>
            )}
          </div>
        )
      )}

      {/* Writer Analytics Dashboard + Goals */}
      {!selectedStory && tab === 'dashboard' && (
        <WriterDashboard stories={stories} onOpenStory={(s) => setSelectedStory(s)} />
      )}

      {/* Series Management Tab */}
      {!selectedStory && tab === 'series' && (
        seriesList.length === 0 ? (
          <EmptyState
            icon={<Layers className="h-8 w-8" />}
            title={t('studio.seriesTitle')}
            description={t('studio.seriesEmpty')}
            actionLabel={t('studio.seriesCreate')}
            onAction={() => setSeriesModalOpen(true)}
          />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            {seriesList.map((ser) => {
              const linked = stories.filter((s) => s.seriesId === ser.id);
              return (
                <div key={ser.id} className="vellum-glass vellum-radius-md space-y-3 p-5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="font-display-serif text-lg font-medium">{ser.title}</h3>
                      <p className="vellum-soft text-xs vellum-tabular">
                        {linked.length} {t('discover.works')}
                      </p>
                    </div>
                    <button
                      type="button"
                      aria-label={t('common.delete')}
                      onClick={() => handleDeleteSeries(ser)}
                      className="vellum-soft p-1 hover:text-rose-500 cursor-pointer"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                  {ser.description && (
                    <p className="vellum-muted text-xs leading-relaxed">{ser.description}</p>
                  )}
                  {linked.length > 0 && (
                    <div className="divide-y vellum-divider border-t vellum-divider pt-2">
                      {linked
                        .sort((a, b) => (a.seriesOrder ?? 0) - (b.seriesOrder ?? 0))
                        .map((s) => (
                          <button
                            key={s.id}
                            type="button"
                            onClick={() => setSelectedStory(s)}
                            className="flex w-full items-center justify-between py-2 text-left text-xs hover:text-[var(--vellum-accent)] cursor-pointer"
                          >
                            <span className="truncate font-medium">
                              #{s.seriesOrder || 1} {s.title}
                            </span>
                            <span className="vellum-soft">{formatStatusLabel(s.status)}</span>
                          </button>
                        ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )
      )}

      {/* Comments Management Tab */}
      {!selectedStory && tab === 'comments' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display-serif text-lg font-medium">{t('studio.commentsTitle')}</h2>
              <p className="vellum-muted text-xs">{t('studio.commentsSubtitle')}</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={commentStoryFilter}
                onChange={(e) => setCommentStoryFilter(e.target.value)}
                aria-label={t('studio.commentsStoryLabel')}
                className="vellum-surface vellum-radius-sm h-9 px-2.5 text-xs outline-none"
              >
                <option value="all">{t('common.all')}</option>
                {stories.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.title}
                  </option>
                ))}
              </select>
              <div className="vellum-radius-sm flex items-center gap-1 bg-black/[0.04] p-1 dark:bg-white/[0.06]">
                {(['all', 'visible', 'hidden'] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setCommentFilter(f)}
                    className={`vellum-radius-sm px-2.5 py-1 text-xs font-medium cursor-pointer ${
                      commentFilter === f
                        ? 'bg-white text-[#171614] shadow-sm dark:bg-[#23262e] dark:text-[#f3f1ec]'
                        : 'vellum-muted'
                    }`}
                  >
                    {f === 'all'
                      ? t('studio.commentsFilterAll')
                      : f === 'visible'
                        ? t('studio.commentsFilterVisible')
                        : t('studio.commentsFilterHidden')}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {loadingComments ? (
            <div className="space-y-2">
              {[1, 2, 3].map((i) => (
                <div key={i} className="vellum-skeleton vellum-radius-md h-20" />
              ))}
            </div>
          ) : filteredComments.length === 0 ? (
            <EmptyState
              icon={<MessageSquare className="h-7 w-7" />}
              title={t('studio.commentsTitle')}
              description={t('studio.commentsEmpty')}
            />
          ) : (
            <div className="vellum-glass vellum-radius-md divide-y vellum-divider">
              {filteredComments.map((row) => (
                <div key={row.id} className="flex flex-col gap-2 p-4 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-medium">{row.authorName}</span>
                      <span className="vellum-soft">
                        @{row.authorHandle} · {formatRelativeDate(row.createdAt)} · {row.storyTitle} / {row.chapterTitle}
                      </span>
                      {row.isHidden && (
                        <span className="vellum-soft font-medium text-amber-600 dark:text-amber-400">
                          · {t('studio.commentsHiddenBadge')}
                        </span>
                      )}
                    </div>
                    <p className="text-sm leading-relaxed whitespace-pre-line">{row.body}</p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => handleToggleCommentHidden(row)}
                    >
                      {row.isHidden ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                      {row.isHidden ? t('studio.commentsUnhide') : t('studio.commentsHide')}
                    </Button>
                    <button
                      type="button"
                      aria-label={t('studio.commentsDelete')}
                      onClick={() => handleAuthorDeleteComment(row)}
                      className="vellum-soft p-2 hover:text-rose-500 cursor-pointer"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Chapter Editor Split Workspace with Drag-and-Drop Reorder */}
      {selectedStory && (
        <div className="grid gap-5 lg:grid-cols-12">
          <aside className="vellum-glass vellum-radius-md h-fit overflow-hidden lg:col-span-4">
            <div className="flex items-center justify-between border-b vellum-divider px-4 py-3">
              <span className="text-xs font-medium vellum-muted">
                {t('studio.chaptersHeading')} ({chapters.length})
              </span>
              <button
                type="button"
                onClick={handleAddChapter}
                className="vellum-accent-text text-xs font-medium hover:underline cursor-pointer"
              >
                + {t('common.add')}
              </button>
            </div>
            {chapters.length > 1 && (
              <p className="vellum-soft border-b vellum-divider px-4 py-2 text-[11px]">
                {t('studio.dragHint')}
              </p>
            )}
            {chapters.length === 0 ? (
              <p className="vellum-muted p-6 text-center text-xs">{t('studio.noChaptersYet')}</p>
            ) : (
              <div className="divide-y vellum-divider">
                {chapters.map((ch, idx) => (
                  <div
                    key={ch.id}
                    draggable
                    onDragStart={() => setDragIdx(idx)}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={() => {
                      if (dragIdx !== null && dragIdx !== idx) {
                        commitReorder(dragIdx, idx);
                      }
                      setDragIdx(null);
                    }}
                    onDragEnd={() => setDragIdx(null)}
                    className={`flex items-center gap-1.5 px-2.5 py-2.5 transition-colors ${
                      activeChapter?.id === ch.id
                        ? 'vellum-accent-soft'
                        : 'hover:bg-black/[0.03] dark:hover:bg-white/[0.04]'
                    } ${dragIdx === idx ? 'opacity-50' : ''}`}
                  >
                    <GripVertical
                      className="vellum-soft h-3.5 w-3.5 shrink-0 cursor-grab opacity-50"
                      aria-hidden="true"
                    />
                    <button
                      type="button"
                      onClick={() => setActiveChapter(ch)}
                      className="min-w-0 flex-1 text-left cursor-pointer"
                    >
                      <p className="truncate text-sm font-medium">
                        <span className="mr-1.5 font-mono text-xs vellum-tabular opacity-60">
                          {ch.order}.
                        </span>
                        {ch.title}
                      </p>
                      <p className="vellum-soft text-[11px] vellum-tabular">
                        {ch.status === 'published' ? t('studio.editorPublished') : t('studio.editorDraft')} · {ch.wordCount.toLocaleString()} {t('common.words')}
                      </p>
                    </button>
                    <div className="flex items-center gap-0.5">
                      <button
                        type="button"
                        aria-label={t('studio.moveUp')}
                        disabled={idx === 0}
                        onClick={() => commitReorder(idx, idx - 1)}
                        className="vellum-soft p-1 hover:text-[var(--vellum-ink)] disabled:opacity-25 cursor-pointer"
                      >
                        <ArrowUp className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        aria-label={t('studio.moveDown')}
                        disabled={idx === chapters.length - 1}
                        onClick={() => commitReorder(idx, idx + 1)}
                        className="vellum-soft p-1 hover:text-[var(--vellum-ink)] disabled:opacity-25 cursor-pointer"
                      >
                        <ArrowDown className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        aria-label={t('studio.deleteChapter')}
                        onClick={() => handleDeleteChapter(ch)}
                        className="vellum-soft p-1 hover:text-rose-500 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </aside>

          <section className="lg:col-span-8">
            {!activeChapter ? (
              <EmptyState
                icon={<PenTool className="h-7 w-7" />}
                title={t('studio.selectStoryPrompt')}
                description={t('studio.noChaptersYet')}
                actionLabel={t('studio.newChapter')}
                onAction={handleAddChapter}
              />
            ) : (
              <RichChapterEditor
                storyId={selectedStory.id}
                authorId={user.uid}
                chapter={activeChapter}
                onSave={handleSaveChapter}
                notify={notify}
              />
            )}
          </section>
        </div>
      )}

      {profile && (
        <WriterOnboardingModal
          open={onboardingOpen}
          profile={profile}
          onClose={() => setOnboardingOpen(false)}
          onRefreshProfile={refreshProfile}
          notify={notify}
          onComplete={(createFirst) => {
            setOnboardingOpen(false);
            if (createFirst) {
              setEditingStory(null);
              setWizardOpen(true);
            }
          }}
        />
      )}

      <StoryWizardModal
        open={wizardOpen}
        editingStory={editingStory}
        seriesList={seriesList}
        onClose={() => setWizardOpen(false)}
        onSubmit={handleWizardSubmit}
      />

      <Modal
        open={seriesModalOpen}
        onClose={() => setSeriesModalOpen(false)}
        title={t('studio.seriesCreate')}
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleCreateSeries} className="space-y-4">
          <div className="space-y-1">
            <label htmlFor="series-title" className="text-xs font-medium vellum-muted">
              {t('studio.seriesNamePlaceholder')}
            </label>
            <input
              id="series-title"
              required
              maxLength={100}
              value={newSeriesTitle}
              onChange={(e) => setNewSeriesTitle(e.target.value)}
              placeholder={t('studio.seriesNamePlaceholder')}
              className="vellum-surface vellum-radius-sm h-10 w-full px-3 text-sm outline-none"
            />
          </div>
          <div className="space-y-1">
            <label htmlFor="series-desc" className="text-xs font-medium vellum-muted">
              {t('studio.seriesDescPlaceholder')}
            </label>
            <textarea
              id="series-desc"
              rows={3}
              maxLength={600}
              value={newSeriesDesc}
              onChange={(e) => setNewSeriesDesc(e.target.value)}
              placeholder={t('studio.seriesDescPlaceholder')}
              className="vellum-surface vellum-radius-sm w-full resize-none p-3 text-sm outline-none"
            />
          </div>
          <div className="flex justify-end gap-2 border-t vellum-divider pt-3">
            <Button variant="ghost" type="button" onClick={() => setSeriesModalOpen(false)}>
              {t('common.cancel')}
            </Button>
            <Button variant="primary" type="submit" loading={savingSeries}>
              {t('studio.seriesCreate')}
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(appealTarget)}
        onClose={() => setAppealTarget(null)}
        title={dict.policy.appealModalTitle}
        subtitle={appealTarget?.title}
      >
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!user || !appealTarget) return;
            setSubmittingAppeal(true);
            try {
              const created = await submitModerationAppeal({
                authorId: user.uid,
                authorName: profile?.penName || profile?.displayName || 'Author',
                targetType: 'story',
                targetId: appealTarget.id,
                targetTitle: appealTarget.title,
                statement: appealStatement,
              });
              setMyAppeals((prev) => [created, ...prev]);
              setAppealTarget(null);
              setAppealStatement('');
              notify(dict.policy.appealSubmitted, 'success');
            } catch (err) {
              notify(getFriendlyErrorMessage(err), 'error');
            } finally {
              setSubmittingAppeal(false);
            }
          }}
          className="space-y-4 text-sm"
        >
          <p className="vellum-muted text-xs">{dict.policy.appealModalSubtitle}</p>
          <textarea
            rows={4}
            required
            minLength={20}
            maxLength={2000}
            value={appealStatement}
            onChange={(e) => setAppealStatement(e.target.value)}
            placeholder={dict.policy.appealStatementLabel}
            className="vellum-surface vellum-radius-sm w-full resize-none p-3 text-sm outline-none"
          />
          <div className="flex justify-end gap-2 border-t vellum-divider pt-3">
            <Button variant="ghost" type="button" onClick={() => setAppealTarget(null)}>
              {t('common.cancel')}
            </Button>
            <Button variant="primary" type="submit" loading={submittingAppeal}>
              {dict.policy.appealSubmit}
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(confirmDelete)}
        onClose={() => !confirmingDelete && setConfirmDelete(null)}
        title={t('common.confirmDelete')}
        subtitle={confirmDelete?.label}
        maxWidthClass="max-w-sm"
      >
        <div className="flex justify-end gap-2 pt-2">
          <Button
            variant="ghost"
            disabled={confirmingDelete}
            onClick={() => setConfirmDelete(null)}
          >
            {t('common.cancel')}
          </Button>
          <Button
            variant="primary"
            loading={confirmingDelete}
            onClick={async () => {
              if (!confirmDelete) return;
              setConfirmingDelete(true);
              try {
                await confirmDelete.run();
                setConfirmDelete(null);
              } catch (err) {
                notify(getFriendlyErrorMessage(err), 'error');
              } finally {
                setConfirmingDelete(false);
              }
            }}
          >
            {t('common.delete')}
          </Button>
        </div>
      </Modal>
    </div>
  );
}
