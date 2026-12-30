import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowLeft,
  Bookmark,
  ChevronLeft,
  ChevronRight,
  CloudDownload,
  Flag,
  Heart,
  Highlighter,
  List,
  Maximize2,
  MessageSquare,
  Minimize2,
  Reply,
  Send,
  SlidersHorizontal,
  Trash2,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { usePreferences } from '../../context/PreferencesContext';
import { useToast } from '../../context/ToastContext';
import { useI18n } from '../../i18n/I18nContext';
import { resolveReaderPaper } from '../../types/customization';
import { Button } from '../../design-system/primitives/Button';
import { Modal } from '../../design-system/primitives/Modal';
import { getStory } from '../../services/storyService';
import { getChapter, listChapters } from '../../services/chapterService';
import { upsertLibraryEntry } from '../../services/libraryService';
import { hasVotedChapter, toggleChapterVote } from '../../services/socialService';
import {
  addComment,
  deleteComment,
  editComment,
  subscribeToComments,
  toggleCommentReaction,
} from '../../services/commentService';
import {
  addAnnotation,
  addBookmark,
  getOfflineChapter,
  recordChapterRead,
  recordReadingHistory,
} from '../../services/readerToolsService';
import {
  canDownloadStoryOffline,
  getOfflineChapterRecord,
  listOfflineStories,
  removeOfflineChapterRecord,
  saveOfflineChapterRecord,
} from '../../services/offlineDb';
import { getOfflineLimitForTier } from '../../services/subscriptionService';
import { emitNotification } from '../../services/notificationService';
import { loadSafetyPrefs } from '../../services/safetyService';
import { formatCompactNumber, formatRelativeDate, splitParagraphs } from '../../lib/textUtils';
import { getFriendlyErrorMessage } from '../../lib/firestoreErrors';
import { ReportModal } from '../moderation/ReportModal';
import type { AnnotationItem, AppRoute, Chapter, CommentItem, Story } from '../../types/domain';

interface ReaderViewProps {
  storyId: string;
  chapterId: string;
  onNavigate: (route: AppRoute) => void;
  onOpenReaderSettings: () => void;
  onSignIn: () => void;
}

const PARAS_PER_PAGE = 6;
const RESUME_KEY_PREFIX = 'vellum_resume_v1_';

function readResumePct(storyId: string, chapterId: string): number {
  try {
    const val = Number(localStorage.getItem(`${RESUME_KEY_PREFIX}${storyId}_${chapterId}`) || '0');
    return Number.isFinite(val) ? Math.min(0.98, Math.max(0, val)) : 0;
  } catch {
    return 0;
  }
}

function writeResumePct(storyId: string, chapterId: string, pct: number): void {
  try {
    localStorage.setItem(`${RESUME_KEY_PREFIX}${storyId}_${chapterId}`, pct.toFixed(3));
  } catch {
    // Ignore storage quota issues
  }
}

export function ReaderView({
  storyId,
  chapterId,
  onNavigate,
  onOpenReaderSettings,
  onSignIn,
}: ReaderViewProps) {
  const { user, profile, account } = useAuth();
  const { prefs } = usePreferences();
  const { notify } = useToast();
  const { t } = useI18n();

  const [story, setStory] = useState<Story | null>(null);
  const [chapters, setChapters] = useState<Chapter[]>([]);
  const [chapter, setChapter] = useState<Chapter | null>(null);
  const [voted, setVoted] = useState(false);
  const [voteCount, setVoteCount] = useState(0);
  const [comments, setComments] = useState<CommentItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isOfflineCopy, setIsOfflineCopy] = useState(false);
  const [isCachedOffline, setIsCachedOffline] = useState(false);

  const [scrollPct, setScrollPct] = useState(0);
  const [resumePct, setResumePct] = useState<number | null>(null);
  const [toolbarVisible, setToolbarVisible] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [pageIndex, setPageIndex] = useState(0);
  const [tocOpen, setTocOpen] = useState(false);
  const [commentsDrawerParagraph, setCommentsDrawerParagraph] = useState<number | null>(null);
  const [commentBody, setCommentBody] = useState('');
  const [replyTo, setReplyTo] = useState<CommentItem | null>(null);
  const [editingCommentId, setEditingCommentId] = useState<string | null>(null);
  const [postingComment, setPostingComment] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);

  const [bookmarkModalPara, setBookmarkModalPara] = useState<number | null>(null);
  const [noteText, setNoteText] = useState('');
  const [highlightColor, setHighlightColor] = useState<AnnotationItem['color']>('amber');
  const [highlightMode, setHighlightMode] = useState<'bookmark' | 'annotation'>('bookmark');
  const [ageGateConfirmed, setAgeGateConfirmed] = useState(false);

  const saveProgressTimer = useRef<number | null>(null);
  const lastScrollYRef = useRef(0);
  const sessionStartRef = useRef<number>(Date.now());
  const containerRef = useRef<HTMLDivElement | null>(null);
  const paper = resolveReaderPaper(prefs.reader);

  const loadChapterData = useCallback(async () => {
    setLoading(true);
    setError(null);
    setIsOfflineCopy(false);
    setAgeGateConfirmed(false);
    setPageIndex(0);
    setToolbarVisible(true);
    const idbCheck = await getOfflineChapterRecord(storyId, chapterId).catch(() => null);
    setIsCachedOffline(Boolean(idbCheck || getOfflineChapter(storyId, chapterId)));
    const savedPct = readResumePct(storyId, chapterId);
    setResumePct(savedPct >= 0.08 && savedPct < 0.94 ? savedPct : null);
    try {
      const s = await getStory(storyId);
      if (!s) throw new Error(t('story.notFound'));
      setStory(s);
      const isAuthor = Boolean(user && s.authorId === user.uid);
      const [chList, ch] = await Promise.all([
        listChapters(storyId, isAuthor),
        getChapter(storyId, chapterId),
      ]);
      if (!ch) throw new Error(t('story.noChaptersYet'));
      setChapters(chList);
      setChapter(ch);
      setVoteCount(ch.voteCount);
      sessionStartRef.current = Date.now();

      if (user) {
        hasVotedChapter(storyId, chapterId, user.uid).then(setVoted).catch(() => setVoted(false));
        recordReadingHistory(user.uid, s, ch, 0);
      }
      if (!isAuthor && ch.status === 'published') {
        recordChapterRead(storyId, chapterId, user?.uid);
      }
      window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
    } catch (err) {
      const idbCached = await getOfflineChapterRecord(storyId, chapterId).catch(() => null);
      const cached = idbCached ?? getOfflineChapter(storyId, chapterId);
      if (cached) {
        setStory({
          id: cached.storyId,
          authorId: '',
          authorName: cached.authorName,
          authorHandle: 'offline',
          title: cached.storyTitle,
          synopsis: '',
          format: 'novel',
          primaryGenre: '',
          tags: [],
          searchTokens: [],
          language: 'en',
          rating: 'everyone',
          status: 'ongoing',
          visibility: 'public',
          coverTone: '#2F3E46',
          chapterCount: 1,
          wordCount: 0,
          readCount: 0,
          voteCount: 0,
          commentCount: 0,
          createdAt: null,
          updatedAt: null,
        });
        setChapter({
          id: cached.chapterId,
          storyId: cached.storyId,
          authorId: '',
          order: cached.chapterOrder,
          title: cached.chapterTitle,
          contentMarkdown: cached.contentMarkdown,
          authorNote: cached.authorNote,
          wordCount: cached.contentMarkdown.split(/\s+/).filter(Boolean).length,
          readMinutes: Math.max(1, Math.ceil(cached.contentMarkdown.split(/\s+/).length / 225)),
          status: 'published',
          voteCount: 0,
          commentCount: 0,
          createdAt: null,
          updatedAt: null,
        });
        setIsOfflineCopy(true);
      } else {
        setError(getFriendlyErrorMessage(err));
      }
    } finally {
      setLoading(false);
    }
  }, [storyId, chapterId, user, t]);

  useEffect(() => {
    loadChapterData();
  }, [loadChapterData]);

  // Listen for browser Fullscreen changes
  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const toggleFullscreen = useCallback(async () => {
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
        setIsFullscreen(false);
      } else if (containerRef.current?.requestFullscreen) {
        await containerRef.current.requestFullscreen();
        setIsFullscreen(true);
      } else {
        setIsFullscreen((prev) => !prev);
      }
    } catch {
      setIsFullscreen((prev) => !prev);
    }
  }, []);

  // Save elapsed reading minutes on chapter exit
  useEffect(() => {
    return () => {
      if (!user || !story || !chapter || isOfflineCopy) return;
      const mins = Math.floor((Date.now() - sessionStartRef.current) / 60000);
      if (mins >= 1) {
        recordReadingHistory(user.uid, story, chapter, Math.min(mins, 120));
      }
    };
  }, [user, story, chapter, isOfflineCopy]);

  useEffect(() => {
    if (!chapter || chapter.status !== 'published' || isOfflineCopy) return;
    const unsubscribe = subscribeToComments(
      storyId,
      chapterId,
      setComments,
      (err) => console.error('Comments subscription failed:', getFriendlyErrorMessage(err))
    );
    return unsubscribe;
  }, [storyId, chapterId, chapter, isOfflineCopy]);

  const paragraphs = useMemo(
    () => (chapter ? splitParagraphs(chapter.contentMarkdown) : []),
    [chapter]
  );

  const totalPages = Math.max(1, Math.ceil(paragraphs.length / PARAS_PER_PAGE));
  const isPaged = prefs.reader.mode === 'paged';
  const visibleParagraphs = useMemo(() => {
    if (!isPaged) return paragraphs.map((text, idx) => ({ text, idx }));
    const start = pageIndex * PARAS_PER_PAGE;
    return paragraphs.slice(start, start + PARAS_PER_PAGE).map((text, i) => ({
      text,
      idx: start + i,
    }));
  }, [paragraphs, isPaged, pageIndex]);

  useEffect(() => {
    if (!isPaged) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === 'ArrowRight') setPageIndex((p) => Math.min(totalPages - 1, p + 1));
      if (e.key === 'ArrowLeft') setPageIndex((p) => Math.max(0, p - 1));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isPaged, totalPages]);

  // Debounced reading progress persistence + auto-hiding glass toolbar
  useEffect(() => {
    if (isPaged) {
      const pct = totalPages > 1 ? pageIndex / (totalPages - 1) : 1;
      setScrollPct(pct);
      writeResumePct(storyId, chapterId, pct);
      if (user && story && chapter && !isOfflineCopy) {
        if (saveProgressTimer.current) window.clearTimeout(saveProgressTimer.current);
        saveProgressTimer.current = window.setTimeout(() => {
          upsertLibraryEntry(user.uid, story, pct > 0.96 ? 'completed' : 'reading', {
            chapterId: chapter.id,
            chapterOrder: chapter.order,
            scrollProgress: pct,
          }).catch(() => {});
        }, 2000);
      }
      return;
    }

    const onScroll = () => {
      const y = window.scrollY;
      const max = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      const pct = Math.min(1, Math.max(0, y / max));
      setScrollPct(pct);
      writeResumePct(storyId, chapterId, pct);

      if (prefs.reader.autoHideToolbar !== false) {
        if (y < 90) {
          setToolbarVisible(true);
        } else if (y > lastScrollYRef.current + 14) {
          setToolbarVisible(false);
        } else if (y < lastScrollYRef.current - 10) {
          setToolbarVisible(true);
        }
      } else {
        setToolbarVisible(true);
      }
      lastScrollYRef.current = y;

      if (user && story && chapter && story.visibility === 'public' && !isOfflineCopy) {
        if (saveProgressTimer.current) window.clearTimeout(saveProgressTimer.current);
        saveProgressTimer.current = window.setTimeout(() => {
          upsertLibraryEntry(user.uid, story, pct > 0.96 ? 'completed' : 'reading', {
            chapterId: chapter.id,
            chapterOrder: chapter.order,
            scrollProgress: pct,
          }).catch(() => {});
        }, 2500);
      }
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      if (saveProgressTimer.current) window.clearTimeout(saveProgressTimer.current);
    };
  }, [user, story, chapter, storyId, chapterId, isPaged, pageIndex, totalPages, isOfflineCopy, prefs.reader.autoHideToolbar]);

  const commentCountsByParagraph = useMemo(() => {
    const counts = new Map<number, number>();
    for (const c of comments) {
      counts.set(c.paragraphIndex, (counts.get(c.paragraphIndex) ?? 0) + 1);
    }
    return counts;
  }, [comments]);

  const drawerComments = useMemo(() => {
    if (commentsDrawerParagraph === null) return [];
    return comments.filter((c) => c.paragraphIndex === commentsDrawerParagraph);
  }, [comments, commentsDrawerParagraph]);

  const currentIdx = chapters.findIndex((c) => c.id === chapterId);
  const prevChapter = currentIdx > 0 ? chapters[currentIdx - 1] : null;
  const nextChapter = currentIdx >= 0 && currentIdx < chapters.length - 1 ? chapters[currentIdx + 1] : null;

  const fontClass = {
    lora: 'font-serif',
    'source-serif': 'font-editorial',
    sans: 'font-sans',
    mono: 'font-mono',
  }[prefs.reader.font];

  const measureClass = {
    narrow: 'max-w-[54ch]',
    medium: 'max-w-[66ch]',
    wide: 'max-w-[82ch]',
  }[prefs.reader.measure];

  const handleResume = () => {
    if (resumePct === null) return;
    if (isPaged) {
      setPageIndex(Math.min(totalPages - 1, Math.floor(resumePct * totalPages)));
    } else {
      const max = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
      window.scrollTo({ top: Math.round(max * resumePct), behavior: 'smooth' });
    }
    setResumePct(null);
  };

  const handleToggleOffline = async () => {
    if (!story || !chapter) return;
    if (isCachedOffline) {
      await removeOfflineChapterRecord(story.id, chapter.id);
      setIsCachedOffline(false);
      notify(t('story.removeOffline'), 'info');
      return;
    }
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
          ? t('offline.downloadDisabled')
          : `${t('offline.downloadDisabled')} (${limitCount})`,
        'info'
      );
      return;
    }
    await saveOfflineChapterRecord({
      storyId: story.id,
      storyTitle: story.title,
      authorName: story.authorName,
      coverTone: story.coverTone,
      coverUrl: story.coverUrl,
      chapterId: chapter.id,
      chapterTitle: chapter.title,
      chapterOrder: chapter.order,
      contentMarkdown: chapter.contentMarkdown,
      authorNote: chapter.authorNote,
    });
    setIsCachedOffline(true);
    notify(t('story.savedOffline'), 'success');
  };

  const handleVote = async () => {
    if (!user) return onSignIn();
    if (!chapter || !story || isOfflineCopy) return;
    try {
      const next = await toggleChapterVote(storyId, chapterId, user.uid, voted);
      setVoted(next);
      setVoteCount((v) => Math.max(0, v + (next ? 1 : -1)));
      if (next && profile) {
        emitNotification({
          recipientId: story.authorId,
          actorId: user.uid,
          type: 'vote',
          summary: `${profile.displayName} endorsed "${chapter.title}".`,
          targetPath: `/reader/${storyId}/${chapterId}`,
        });
      }
    } catch (err) {
      notify(getFriendlyErrorMessage(err), 'error');
    }
  };

  const handleSaveMark = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return onSignIn();
    if (!story || !chapter || bookmarkModalPara === null) return;
    const excerpt = paragraphs[bookmarkModalPara] ?? chapter.title;
    try {
      if (highlightMode === 'bookmark') {
        await addBookmark(user.uid, {
          storyId: story.id,
          storyTitle: story.title,
          chapterId: chapter.id,
          chapterTitle: chapter.title,
          chapterOrder: chapter.order,
          paragraphIndex: bookmarkModalPara,
          excerpt,
          note: noteText.trim(),
        });
        notify(t('reader.bookmarkAdded'), 'success');
      } else {
        await addAnnotation(user.uid, {
          storyId: story.id,
          storyTitle: story.title,
          chapterId: chapter.id,
          chapterTitle: chapter.title,
          paragraphIndex: bookmarkModalPara,
          highlightedText: excerpt,
          note: noteText.trim(),
          color: highlightColor,
        });
        notify(t('reader.highlightSaved'), 'success');
      }
      setNoteText('');
      setBookmarkModalPara(null);
    } catch (err) {
      notify(getFriendlyErrorMessage(err), 'error');
    }
  };

  const handlePostComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !profile) return onSignIn();
    if (!story || !chapter || commentsDrawerParagraph === null || !commentBody.trim()) return;
    setPostingComment(true);
    try {
      if (editingCommentId) {
        await editComment(storyId, chapterId, editingCommentId, commentBody.trim());
        setEditingCommentId(null);
        notify(t('common.saved'), 'success');
      } else {
        await addComment(
          storyId,
          chapterId,
          profile,
          commentBody.trim(),
          commentsDrawerParagraph,
          replyTo?.id
        );
        emitNotification({
          recipientId: replyTo ? replyTo.authorId : story.authorId,
          actorId: user.uid,
          type: 'comment',
          summary: replyTo
            ? `${profile.displayName} replied to your comment.`
            : `${profile.displayName} commented on "${chapter.title}".`,
          targetPath: `/reader/${storyId}/${chapterId}`,
        });
        setReplyTo(null);
        notify(t('reader.commentPosted'), 'success');
      }
      setCommentBody('');
    } catch (err) {
      notify(getFriendlyErrorMessage(err), 'error');
    } finally {
      setPostingComment(false);
    }
  };

  const renderMarkdownInline = (text: string) => {
    if (text.startsWith('## ')) {
      return <span className="font-display-serif block text-xl font-medium mt-4">{text.slice(3)}</span>;
    }
    if (text.startsWith('# ')) {
      return <span className="font-display-serif block text-2xl font-medium mt-4">{text.slice(2)}</span>;
    }
    const parts = text.split(/(\*\*[^*]+\*\*|\*[^*]+\*|__[^_]+__)/g);
    return parts.map((part, i) => {
      if (part.startsWith('**') && part.endsWith('**')) return <strong key={i}>{part.slice(2, -2)}</strong>;
      if (part.startsWith('*') && part.endsWith('*')) return <em key={i}>{part.slice(1, -1)}</em>;
      if (part.startsWith('__') && part.endsWith('__')) return <u key={i}>{part.slice(2, -2)}</u>;
      return <span key={i}>{part}</span>;
    });
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-2xl space-y-4 px-5 py-16">
        <div className="vellum-skeleton h-8 w-2/3 rounded" />
        <div className="vellum-skeleton mt-8 h-64 w-full rounded" />
      </div>
    );
  }

  if (error || !story || !chapter) {
    return (
      <div className="mx-auto max-w-md px-5 py-16 text-center">
        <h1 className="font-display-serif text-xl font-medium">{t('story.notFound')}</h1>
        <p className="vellum-muted mt-2 text-sm">{error}</p>
        <Button variant="glass" className="mt-6" onClick={() => onNavigate({ view: 'story', storyId })}>
          {t('reader.backToStory')}
        </Button>
      </div>
    );
  }

  const isAuthor = Boolean(user && story.authorId === user.uid);
  const safetyPrefs = loadSafetyPrefs();
  const isMinorRestricted = Boolean(safetyPrefs.parentalLockEnabled || safetyPrefs.isMinorAccount);
  const needsAgeGate = !isOfflineCopy && !isAuthor && story.rating === 'mature' && !ageGateConfirmed;

  if (needsAgeGate) {
    return (
      <div className="mx-auto flex min-h-screen max-w-lg items-center justify-center px-5 py-16">
        <div className="vellum-glass-floating vellum-radius-lg w-full space-y-4 p-6 sm:p-8">
          <h1 className="font-display-serif text-xl font-medium">
            {t('policy.ageGateTitle')}
          </h1>
          <p className="vellum-muted text-sm leading-relaxed">
            {isMinorRestricted ? t('policy.ageGateBlockedMinor') : t('policy.ageGateBody')}
          </p>
          <div className="flex flex-wrap justify-end gap-2 border-t vellum-divider pt-4">
            <Button variant="ghost" onClick={() => onNavigate({ view: 'discover' })}>
              {t('policy.ageGateCancel')}
            </Button>
            {!isMinorRestricted && (
              <Button variant="primary" onClick={() => setAgeGateConfirmed(true)}>
                {t('policy.ageGateConfirm')}
              </Button>
            )}
          </div>
        </div>
      </div>
    );
  }

  const effectiveToolbarVisible = toolbarVisible || !prefs.reader.autoHideToolbar;

  return (
    <div
      ref={containerRef}
      className={`min-h-screen overflow-y-auto transition-colors duration-300 ${
        prefs.reader.ambientGlow !== false ? 'vellum-reader-ambient' : ''
      } ${isFullscreen ? 'fixed inset-0 z-[60]' : ''}`}
      style={{ backgroundColor: paper.bg, color: paper.ink }}
      onClick={(e) => {
        if (prefs.reader.autoHideToolbar === false) return;
        const target = e.target as HTMLElement;
        if (target.closest('button, a, textarea, input, [role="dialog"]')) return;
        setToolbarVisible((v) => !v);
      }}
    >
      {prefs.reader.showProgressBar && (
        <div className="fixed inset-x-0 top-0 z-50 h-[2px] bg-black/5">
          <div
            className="h-full vellum-accent-bg transition-[width] duration-150"
            style={{ width: `${Math.round(scrollPct * 100)}%` }}
          />
        </div>
      )}

      {/* Hover trigger zone at top edge when toolbar is hidden */}
      {!effectiveToolbarVisible && (
        <div
          className="fixed inset-x-0 top-0 z-40 h-5"
          onMouseEnter={() => setToolbarVisible(true)}
          aria-hidden="true"
        />
      )}

      {/* Floating Auto-Hiding Liquid Glass Reading Toolbar */}
      <motion.div
        initial={false}
        animate={{ y: effectiveToolbarVisible ? 0 : -84, opacity: effectiveToolbarVisible ? 1 : 0 }}
        transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
        className="pointer-events-none fixed inset-x-0 top-3 z-40 px-3 sm:px-6"
      >
        <div
          className="vellum-glass-floating vellum-radius-lg pointer-events-auto mx-auto flex h-12 max-w-4xl items-center justify-between gap-2 px-2.5 sm:px-3.5"
          style={{ color: paper.ink, backgroundColor: `${paper.bg}c8`, borderColor: paper.border }}
        >
          <div className="flex min-w-0 items-center gap-2">
            <button
              type="button"
              onClick={() => onNavigate({ view: 'story', storyId })}
              aria-label={t('reader.backToStory')}
              className="vellum-radius-sm flex h-8 w-8 shrink-0 items-center justify-center hover:bg-black/5 cursor-pointer"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
            <div className="min-w-0">
              <p className="truncate text-xs font-medium">
                {story.title} {isOfflineCopy && `(${t('library.tabOffline')})`}
              </p>
              <p className="truncate text-[11px]" style={{ color: paper.muted }}>
                {t('reader.chapterOf', { current: chapter.order, total: Math.max(chapters.length, chapter.order) })} · {chapter.title}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-0.5 sm:gap-1">
            <button
              type="button"
              onClick={toggleFullscreen}
              title={isFullscreen ? t('reader.fullscreenExit') : t('reader.fullscreenEnter')}
              aria-label={isFullscreen ? t('reader.fullscreenExit') : t('reader.fullscreenEnter')}
              className="vellum-radius-sm hidden h-8 w-8 items-center justify-center hover:bg-black/5 cursor-pointer sm:flex"
            >
              {isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={handleToggleOffline}
              title={isCachedOffline ? t('story.removeOffline') : t('story.saveOffline')}
              aria-label={t('story.saveOffline')}
              className={`vellum-radius-sm flex h-8 w-8 items-center justify-center cursor-pointer ${
                isCachedOffline ? 'vellum-accent-text bg-black/5' : 'hover:bg-black/5'
              }`}
            >
              <CloudDownload className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                setHighlightMode('bookmark');
                setBookmarkModalPara(visibleParagraphs[0]?.idx ?? 0);
              }}
              title={t('reader.addBookmark')}
              aria-label={t('reader.addBookmark')}
              className="vellum-radius-sm flex h-8 w-8 items-center justify-center hover:bg-black/5 cursor-pointer"
            >
              <Bookmark className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setTocOpen(true)}
              aria-label={t('reader.tableOfContents')}
              className="vellum-radius-sm flex h-8 w-8 items-center justify-center hover:bg-black/5 cursor-pointer"
            >
              <List className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={onOpenReaderSettings}
              aria-label={t('reader.displaySettings')}
              className="vellum-radius-sm flex h-8 w-8 items-center justify-center hover:bg-black/5 cursor-pointer"
            >
              <SlidersHorizontal className="h-4 w-4" />
            </button>
            {!isOfflineCopy && (
              <button
                type="button"
                onClick={handleVote}
                aria-label={voted ? t('reader.votedChapter') : t('reader.voteChapter')}
                className={`vellum-radius-sm inline-flex h-8 items-center gap-1 px-2 text-xs font-medium cursor-pointer ${
                  voted ? 'text-rose-500 bg-rose-500/10' : 'hover:bg-black/5'
                }`}
              >
                <Heart className={`h-3.5 w-3.5 ${voted ? 'fill-current' : ''}`} />
                <span className="vellum-tabular">{formatCompactNumber(voteCount)}</span>
              </button>
            )}
          </div>
        </div>
      </motion.div>

      {/* Reading Canvas with Smooth Chapter Transition */}
      <AnimatePresence mode="wait">
        <motion.article
          key={chapter.id}
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -8 }}
          transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
          className={`mx-auto pt-24 pb-16 sm:pt-28 ${measureClass}`}
          style={{ paddingLeft: `${prefs.reader.marginPx}px`, paddingRight: `${prefs.reader.marginPx}px` }}
        >
          {resumePct !== null && (
            <div
              className="vellum-glass-subtle vellum-radius-md mb-8 flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 text-xs"
              style={{ borderColor: paper.border }}
            >
              <span>{t('reader.resumeBanner', { percent: Math.round(resumePct * 100) })}</span>
              <div className="flex items-center gap-2">
                <Button variant="primary" size="sm" onClick={handleResume}>
                  {t('reader.resumeJump')}
                </Button>
                <button
                  type="button"
                  onClick={() => setResumePct(null)}
                  className="underline opacity-70 hover:opacity-100 cursor-pointer"
                >
                  {t('reader.resumeDismiss')}
                </button>
              </div>
            </div>
          )}

          <header className="mb-10 border-b pb-6 text-center" style={{ borderColor: paper.border }}>
            <p className="font-mono text-xs vellum-tabular" style={{ color: paper.muted }}>
              {t('story.chapterOrder', { order: chapter.order })} · {chapter.wordCount} {t('common.words')} · {t('common.minRead', { count: chapter.readMinutes })}
            </p>
            <h1 className="font-display-serif mt-2 text-2xl font-medium sm:text-4xl">
              {chapter.title}
            </h1>
            {isPaged && (
              <p className="mt-2 font-mono text-[11px] vellum-tabular" style={{ color: paper.muted }}>
                {t('reader.pageOf', { current: pageIndex + 1, total: totalPages })}
              </p>
            )}
          </header>

          <div
            className={`${fontClass} ${prefs.reader.align === 'justify' ? 'text-justify' : 'text-left'}`}
            style={{
              fontSize: `${prefs.reader.fontSize}px`,
              lineHeight: prefs.reader.lineHeight,
              minHeight: isPaged ? '45vh' : undefined,
            }}
          >
            {visibleParagraphs.length === 0 ? (
              <p className="italic text-center py-8" style={{ color: paper.muted }}>
                {t('story.noChaptersYet')}
              </p>
            ) : (
              visibleParagraphs.map(({ text, idx }) => {
                const noteCount = commentCountsByParagraph.get(idx) ?? 0;
                return (
                  <div
                    key={idx}
                    className="group relative"
                    style={{ marginBottom: `${prefs.reader.paragraphSpacing}em` }}
                  >
                    <p
                      className={
                        idx === 0 && prefs.reader.dropCap
                          ? 'first-letter:font-display-serif first-letter:float-left first-letter:mr-2.5 first-letter:mt-1 first-letter:text-5xl first-letter:font-medium first-letter:leading-[0.85]'
                          : ''
                      }
                    >
                      {renderMarkdownInline(text)}
                    </p>

                    {!isOfflineCopy && chapter.status === 'published' && (
                      <div
                        className={`mt-1 flex items-center gap-2 font-sans text-[11px] transition-opacity sm:absolute sm:-right-3 sm:top-0.5 sm:mt-0 sm:translate-x-full sm:flex-col sm:gap-1 ${
                          noteCount > 0 ? 'opacity-80' : 'opacity-0 group-hover:opacity-75 focus-within:opacity-100'
                        }`}
                        style={{ color: paper.muted }}
                      >
                        {prefs.reader.showParagraphNotes && (
                          <button
                            type="button"
                            onClick={() => setCommentsDrawerParagraph(idx)}
                            aria-label={t('reader.paragraphNotes', { index: idx + 1 })}
                            className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 hover:bg-black/5 cursor-pointer"
                          >
                            <MessageSquare className="h-3 w-3" />
                            {noteCount > 0 && <span className="vellum-tabular">{noteCount}</span>}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setHighlightMode('annotation');
                            setBookmarkModalPara(idx);
                          }}
                          aria-label={t('reader.highlightPassage')}
                          className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 hover:bg-black/5 cursor-pointer"
                        >
                          <Highlighter className="h-3 w-3" />
                        </button>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>

          {isPaged && totalPages > 1 && (
            <div className="mt-8 flex items-center justify-between border-t pt-4 font-sans" style={{ borderColor: paper.border }}>
              <Button
                variant="outline"
                size="sm"
                disabled={pageIndex === 0}
                onClick={() => setPageIndex((p) => Math.max(0, p - 1))}
              >
                <ChevronLeft className="h-4 w-4" />
                {t('reader.prevPage')}
              </Button>
              <span className="font-mono text-xs vellum-tabular" style={{ color: paper.muted }}>
                {pageIndex + 1} / {totalPages}
              </span>
              <Button
                variant="outline"
                size="sm"
                disabled={pageIndex >= totalPages - 1}
                onClick={() => setPageIndex((p) => Math.min(totalPages - 1, p + 1))}
              >
                {t('reader.nextPage')}
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          )}

          {chapter.authorNote && (
            <aside
              className="vellum-glass-subtle vellum-radius-md mt-12 p-5"
              style={{ borderColor: paper.border }}
            >
              <p className="font-sans text-xs font-medium" style={{ color: paper.muted }}>
                {t('reader.authorNote')}
              </p>
              <p className="mt-2 whitespace-pre-line text-sm leading-relaxed">{chapter.authorNote}</p>
            </aside>
          )}

          {!isOfflineCopy && (
            <footer
              className="mt-12 flex flex-col gap-5 border-t pt-6 font-sans"
              style={{ borderColor: paper.border }}
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Button variant={voted ? 'primary' : 'outline'} size="sm" onClick={handleVote}>
                    <Heart className={`h-3.5 w-3.5 ${voted ? 'fill-current' : ''}`} />
                    {voted ? t('reader.votedChapter') : t('reader.voteChapter')} · {voteCount}
                  </Button>
                  {chapter.status === 'published' && (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setCommentsDrawerParagraph(-1)}
                    >
                      <MessageSquare className="h-3.5 w-3.5" />
                      {t('reader.commentsTitle')} ({comments.length})
                    </Button>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => (user ? setReportOpen(true) : onSignIn())}
                  className="inline-flex items-center gap-1 text-xs opacity-60 hover:opacity-100 cursor-pointer"
                >
                  <Flag className="h-3.5 w-3.5" />
                  {t('common.report')}
                </button>
              </div>

              <div className="grid grid-cols-2 gap-3 pt-2">
                {prevChapter ? (
                  <button
                    type="button"
                    onClick={() => onNavigate({ view: 'reader', storyId, chapterId: prevChapter.id })}
                    className="vellum-interactive vellum-radius-md flex items-center gap-2 border px-4 py-3 text-left hover:bg-black/5 cursor-pointer"
                    style={{ borderColor: paper.border }}
                  >
                    <ChevronLeft className="h-4 w-4 shrink-0" />
                    <div className="min-w-0">
                      <p className="text-[11px]" style={{ color: paper.muted }}>{t('reader.prevChapter')}</p>
                      <p className="truncate text-sm font-medium">{prevChapter.title}</p>
                    </div>
                  </button>
                ) : (
                  <div />
                )}
                {nextChapter && (
                  <button
                    type="button"
                    onClick={() => onNavigate({ view: 'reader', storyId, chapterId: nextChapter.id })}
                    className="vellum-interactive vellum-radius-md flex items-center justify-end gap-2 border px-4 py-3 text-right hover:bg-black/5 cursor-pointer"
                    style={{ borderColor: paper.border }}
                  >
                    <div className="min-w-0">
                      <p className="text-[11px]" style={{ color: paper.muted }}>{t('reader.nextChapter')}</p>
                      <p className="truncate text-sm font-medium">{nextChapter.title}</p>
                    </div>
                    <ChevronRight className="h-4 w-4 shrink-0" />
                  </button>
                )}
              </div>
            </footer>
          )}
        </motion.article>
      </AnimatePresence>

      {/* TOC Drawer */}
      <Modal open={tocOpen} onClose={() => setTocOpen(false)} variant="drawer" title={t('reader.tableOfContents')} subtitle={story.title}>
        <div className="divide-y vellum-divider">
          {chapters.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => {
                setTocOpen(false);
                onNavigate({ view: 'reader', storyId, chapterId: c.id });
              }}
              className={`flex w-full items-center justify-between py-3 text-left transition-colors hover:vellum-accent-text cursor-pointer ${
                c.id === chapterId ? 'vellum-accent-text font-medium' : ''
              }`}
            >
              <span className="truncate text-sm">
                <span className="mr-2 font-mono text-xs vellum-tabular opacity-60">
                  {String(c.order).padStart(2, '0')}
                </span>
                {c.title}
              </span>
              <span className="vellum-soft shrink-0 text-xs vellum-tabular">{c.readMinutes}m</span>
            </button>
          ))}
        </div>
      </Modal>

      {/* Bookmark / Highlight Modal */}
      <Modal
        open={bookmarkModalPara !== null}
        onClose={() => setBookmarkModalPara(null)}
        title={highlightMode === 'bookmark' ? t('reader.addBookmark') : t('reader.highlightPassage')}
        subtitle={chapter.title}
      >
        <form onSubmit={handleSaveMark} className="space-y-4">
          <div className="flex gap-2">
            <Button
              type="button"
              size="sm"
              variant={highlightMode === 'bookmark' ? 'primary' : 'outline'}
              onClick={() => setHighlightMode('bookmark')}
            >
              {t('reader.bookmarks')}
            </Button>
            <Button
              type="button"
              size="sm"
              variant={highlightMode === 'annotation' ? 'primary' : 'outline'}
              onClick={() => setHighlightMode('annotation')}
            >
              {t('reader.annotations')}
            </Button>
          </div>
          {bookmarkModalPara !== null && paragraphs[bookmarkModalPara] && (
            <blockquote className="vellum-surface vellum-radius-sm p-3 text-xs italic leading-relaxed line-clamp-4">
              {paragraphs[bookmarkModalPara]}
            </blockquote>
          )}
          {highlightMode === 'annotation' && (
            <div className="flex items-center gap-2 text-xs">
              <span className="vellum-muted">{t('reader.highlightColor')}:</span>
              {(['amber', 'sky', 'sage', 'rose'] as const).map((color) => (
                <button
                  key={color}
                  type="button"
                  aria-label={color}
                  onClick={() => setHighlightColor(color)}
                  className={`h-6 w-6 rounded-full cursor-pointer ${
                    highlightColor === color ? 'ring-2 ring-offset-2 ring-[var(--vellum-ink)]' : ''
                  } ${
                    color === 'amber'
                      ? 'bg-amber-300'
                      : color === 'sky'
                        ? 'bg-sky-300'
                        : color === 'sage'
                          ? 'bg-emerald-300'
                          : 'bg-rose-300'
                  }`}
                />
              ))}
            </div>
          )}
          <textarea
            rows={3}
            maxLength={1000}
            value={noteText}
            onChange={(e) => setNoteText(e.target.value)}
            placeholder={t('reader.highlightNotePlaceholder')}
            className="vellum-surface vellum-radius-sm w-full resize-none p-3 text-sm outline-none"
          />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setBookmarkModalPara(null)}>
              {t('common.cancel')}
            </Button>
            <Button type="submit" variant="primary">{t('common.save')}</Button>
          </div>
        </form>
      </Modal>

      {/* Threaded Comments Drawer */}
      <Modal
        open={commentsDrawerParagraph !== null}
        onClose={() => {
          setCommentsDrawerParagraph(null);
          setReplyTo(null);
          setEditingCommentId(null);
        }}
        variant="drawer"
        title={
          commentsDrawerParagraph !== null && commentsDrawerParagraph >= 0
            ? t('reader.paragraphNotes', { index: commentsDrawerParagraph + 1 })
            : t('reader.generalDiscussion')
        }
        subtitle={chapter.title}
      >
        <div className="flex h-full flex-col gap-4">
          {user ? (
            <form onSubmit={handlePostComment} className="space-y-2 border-b vellum-divider pb-4">
              {replyTo && (
                <div className="flex items-center justify-between text-xs vellum-accent-soft vellum-radius-sm px-2.5 py-1.5">
                  <span className="truncate">@{replyTo.authorHandle}</span>
                  <button type="button" onClick={() => setReplyTo(null)} className="ml-2 underline cursor-pointer">
                    {t('common.cancel')}
                  </button>
                </div>
              )}
              {editingCommentId && (
                <div className="flex items-center justify-between text-xs vellum-surface vellum-radius-sm px-2.5 py-1.5">
                  <span>{t('common.edit')}</span>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingCommentId(null);
                      setCommentBody('');
                    }}
                    className="underline cursor-pointer"
                  >
                    {t('common.cancel')}
                  </button>
                </div>
              )}
              <textarea
                rows={3}
                maxLength={1500}
                value={commentBody}
                onChange={(e) => setCommentBody(e.target.value)}
                placeholder={replyTo ? t('reader.replyPlaceholder') : t('reader.writeCommentPlaceholder')}
                className="vellum-surface vellum-radius-sm w-full resize-none p-3 text-sm outline-none"
              />
              <div className="flex items-center justify-between">
                <span className="vellum-soft font-mono text-[11px] vellum-tabular">
                  {commentBody.length}/1500
                </span>
                <Button variant="primary" size="sm" type="submit" loading={postingComment}>
                  <Send className="h-3.5 w-3.5" />
                  {editingCommentId ? t('common.save') : t('reader.postComment')}
                </Button>
              </div>
            </form>
          ) : (
            <div className="vellum-surface vellum-radius-sm p-4 text-center text-sm">
              <p className="vellum-muted mb-3">{t('reader.signInToInteract')}</p>
              <Button variant="primary" size="sm" onClick={onSignIn}>{t('common.signIn')}</Button>
            </div>
          )}

          <div className="flex-1 space-y-4">
            {drawerComments.length === 0 ? (
              <p className="vellum-muted py-6 text-center text-sm">{t('reader.noCommentsYet')}</p>
            ) : (
              drawerComments.map((c) => (
                <div
                  key={c.id}
                  className={`border-b vellum-divider pb-3 ${
                    c.parentCommentId ? 'vellum-glass-subtle vellum-radius-sm ml-5 p-3' : ''
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="text-xs">
                      <span className="font-medium">{c.authorName}</span>
                      <span className="vellum-soft ml-1.5">
                        · {formatRelativeDate(c.createdAt)}{c.isEdited ? ` (${t('common.edit')})` : ''}
                      </span>
                    </div>
                    {user && (user.uid === c.authorId || user.uid === story.authorId) && (
                      <div className="flex items-center gap-1">
                        {user.uid === c.authorId && (
                          <button
                            type="button"
                            onClick={() => {
                              setEditingCommentId(c.id);
                              setCommentBody(c.body);
                            }}
                            className="vellum-soft hover:text-[var(--vellum-ink)] text-[11px] px-1 cursor-pointer"
                          >
                            {t('common.edit')}
                          </button>
                        )}
                        <button
                          type="button"
                          aria-label={t('reader.deleteComment')}
                          onClick={() => deleteComment(storyId, chapterId, c.id)}
                          className="vellum-soft hover:text-rose-500 p-1 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                  <p className="mt-1.5 whitespace-pre-line text-sm leading-relaxed">
                    {c.isHidden ? (
                      <span className="vellum-soft italic">{t('reader.commentHidden')}</span>
                    ) : (
                      c.body
                    )}
                  </p>
                  {user && !c.isHidden && (
                    <div className="mt-2 flex items-center gap-3 text-[11px] vellum-muted">
                      <button
                        type="button"
                        onClick={() => toggleCommentReaction(storyId, chapterId, c.id, user.uid)}
                        className="inline-flex items-center gap-1 hover:text-rose-500 cursor-pointer"
                      >
                        <Heart className="h-3 w-3" />
                        <span className="vellum-tabular">{c.reactionCount ?? 0}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setReplyTo(c)}
                        className="inline-flex items-center gap-1 hover:text-[var(--vellum-ink)] cursor-pointer"
                      >
                        <Reply className="h-3 w-3" />
                        {t('reader.reply')}
                      </button>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      </Modal>

      <ReportModal
        open={reportOpen}
        onClose={() => setReportOpen(false)}
        targetType="chapter"
        targetId={chapter.id}
        targetTitle={`${story.title} — ${chapter.title}`}
      />
    </div>
  );
}
