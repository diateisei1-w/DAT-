import { useCallback, useEffect, useState } from 'react';
import {
  Award,
  BadgeCheck,
  BookOpen,
  Copyright,
  Megaphone,
  Plus,
  ScrollText,
  Settings2,
  Shield,
  Star,
  Tags,
  Trash2,
  Users,
  Wallet,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { useI18n } from '../../i18n/I18nContext';
import { Button } from '../../design-system/primitives/Button';
import { EmptyState } from '../../design-system/primitives/Feedback';
import { Modal } from '../../design-system/primitives/Modal';
import {
  CONTENT_WARNINGS,
  GENRE_CATEGORIES,
  type GenreCategoryId,
} from '../../config/validationConstants';
import {
  executeHumanModerationAction,
  listAuditLogs,
  listModerationActions,
  listModerationQueue,
  resolveReport,
} from '../../services/moderationService';
import {
  listAllModerationAppeals,
  PUBLISHING_POLICY_SECTIONS,
  resolveModerationAppeal,
} from '../../services/publishingPolicyService';
import {
  createAnnouncement,
  deleteAnnouncement,
  listAnnouncements,
  setStoryEditorialFlags,
  setWriterVerified,
  toggleAnnouncementActive,
} from '../../services/adminService';
import {
  deleteGenre,
  getGenreLabel,
  listGenres,
  seedDefaultGenresToFirestore,
  toggleGenreActive,
  upsertGenre,
} from '../../services/genreService';
import { listAllCopyrightReports, resolveCopyrightReport } from '../../services/copyrightService';
import {
  createLiteraryEvent,
  deleteLiteraryEvent,
  listLiteraryEvents,
  updateEventStatus,
} from '../../services/eventsService';
import {
  DEFAULT_PLATFORM_CONFIG,
  formatMoneyCents,
  loadPlatformConfig,
  savePlatformConfig,
} from '../../services/platformConfigService';
import { listAllPayoutRequests, reviewPayoutRequest } from '../../services/monetizationService';
import { listPublicStories } from '../../services/storyService';
import { listPublicProfiles } from '../../services/profileService';
import { formatRelativeDate } from '../../lib/textUtils';
import { getFriendlyErrorMessage } from '../../lib/firestoreErrors';
import type {
  AnnouncementItem,
  AuditLog,
  CopyrightReport,
  CopyrightReportStatus,
  EventCategory,
  EventStatus,
  GenreDefinition,
  LiteraryEvent,
  ModerationActionRecord,
  ModerationActionType,
  ModerationAppeal,
  PaymentProvider,
  PayoutRequest,
  PlatformConfig,
  PublicProfile,
  ReportItem,
  ReportStatus,
  Story,
  StoryRating,
} from '../../types/domain';

type AdminTab =
  | 'reports'
  | 'appeals'
  | 'copyright'
  | 'editorial'
  | 'events'
  | 'announcements'
  | 'authors'
  | 'genres'
  | 'operations'
  | 'payouts'
  | 'history'
  | 'audit';

export function ModerationView() {
  const { user, isModerator } = useAuth();
  const { notify } = useToast();
  const { dict: t, locale } = useI18n();

  const [tab, setTab] = useState<AdminTab>('reports');
  const [statusFilter, setStatusFilter] = useState<ReportStatus | 'all'>('open');
  const [reports, setReports] = useState<ReportItem[]>([]);
  const [stories, setStories] = useState<Story[]>([]);
  const [authors, setAuthors] = useState<PublicProfile[]>([]);
  const [announcements, setAnnouncements] = useState<AnnouncementItem[]>([]);
  const [genres, setGenres] = useState<GenreDefinition[]>([]);
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [noteByReport, setNoteByReport] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);

  const [annTitle, setAnnTitle] = useState('');
  const [annBody, setAnnBody] = useState('');
  const [creatingAnn, setCreatingAnn] = useState(false);

  const [genreCategory, setGenreCategory] = useState<GenreCategoryId>('other');
  const [genreNameEn, setGenreNameEn] = useState('');
  const [genreNameFr, setGenreNameFr] = useState('');
  const [genreNameEs, setGenreNameEs] = useState('');
  const [genreSubgenres, setGenreSubgenres] = useState('');
  const [savingGenre, setSavingGenre] = useState(false);
  const [seedingGenres, setSeedingGenres] = useState(false);

  const [copyrightReports, setCopyrightReports] = useState<CopyrightReport[]>([]);
  const [appeals, setAppeals] = useState<ModerationAppeal[]>([]);
  const [modHistory, setModHistory] = useState<ModerationActionRecord[]>([]);
  const [actionTarget, setActionTarget] = useState<ReportItem | null>(null);
  const [selectedAction, setSelectedAction] = useState<ModerationActionType>('request_correction');
  const [selectedPolicySection, setSelectedPolicySection] = useState<string>('applicable_laws');
  const [actionReason, setActionReason] = useState('');
  const [actionNewRating, setActionNewRating] = useState<StoryRating>('mature');
  const [actionWarnings, setActionWarnings] = useState<string[]>([]);
  const [actionNotifyAuthor, setActionNotifyAuthor] = useState(true);
  const [applyingAction, setApplyingAction] = useState(false);

  const [events, setEvents] = useState<LiteraryEvent[]>([]);
  const [payouts, setPayouts] = useState<PayoutRequest[]>([]);
  const [platformCfg, setPlatformCfg] = useState<PlatformConfig>(DEFAULT_PLATFORM_CONFIG);
  const [savingCfg, setSavingCfg] = useState(false);
  const [confirmAction, setConfirmAction] = useState<{ label: string; run: () => Promise<void> } | null>(null);

  const [evTitleEn, setEvTitleEn] = useState('');
  const [evDescEn, setEvDescEn] = useState('');
  const [evCategory, setEvCategory] = useState<EventCategory>('competition');
  const [evRules, setEvRules] = useState('');
  const [evStart, setEvStart] = useState('');
  const [evEnd, setEvEnd] = useState('');
  const [evPrize, setEvPrize] = useState('');
  const [creatingEvent, setCreatingEvent] = useState(false);

  const loadData = useCallback(async () => {
    if (!user || !isModerator) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const [
        repList,
        auditList,
        storyRes,
        authorList,
        annList,
        genreList,
        crList,
        evList,
        payList,
        cfg,
        appealList,
        historyList,
      ] = await Promise.all([
        listModerationQueue(statusFilter).catch(() => []),
        listAuditLogs().catch(() => []),
        listPublicStories({ pageSize: 30 }).catch(() => ({ items: [] })),
        listPublicProfiles(40).catch(() => []),
        listAnnouncements(false).catch(() => []),
        listGenres(true).catch(() => []),
        listAllCopyrightReports().catch(() => []),
        listLiteraryEvents().catch(() => []),
        listAllPayoutRequests().catch(() => []),
        loadPlatformConfig().catch(() => DEFAULT_PLATFORM_CONFIG),
        listAllModerationAppeals().catch(() => []),
        listModerationActions().catch(() => []),
      ]);
      setReports(repList);
      setLogs(auditList);
      setStories(storyRes.items);
      setAuthors(authorList);
      setAnnouncements(annList);
      setGenres(genreList);
      setCopyrightReports(crList);
      setEvents(evList);
      setPayouts(payList);
      setPlatformCfg(cfg);
      setAppeals(appealList);
      setModHistory(historyList);
    } catch (err) {
      notify(getFriendlyErrorMessage(err), 'error');
    } finally {
      setLoading(false);
    }
  }, [user, isModerator, statusFilter, notify]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  if (!user || !isModerator) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16">
        <EmptyState
          icon={<Shield className="h-8 w-8" />}
          title={t.moderation.accessDeniedTitle}
          description={t.moderation.accessDeniedDesc}
        />
      </div>
    );
  }

  const handleReportUpdate = async (reportId: string, nextStatus: ReportStatus) => {
    try {
      await resolveReport({
        reportId,
        actorId: user.uid,
        status: nextStatus,
        resolutionNote: noteByReport[reportId] ?? '',
      });
      notify(t.common.saved, 'success');
      await loadData();
    } catch (err) {
      notify(getFriendlyErrorMessage(err), 'error');
    }
  };

  const handleEditorialToggle = async (story: Story, field: 'editorsPick' | 'featured') => {
    const nextVal = !story[field];
    try {
      await setStoryEditorialFlags(user.uid, story.id, { [field]: nextVal });
      setStories((prev) =>
        prev.map((s) => (s.id === story.id ? { ...s, [field]: nextVal } : s))
      );
      notify(t.common.saved, 'success');
    } catch (err) {
      notify(getFriendlyErrorMessage(err), 'error');
    }
  };

  const handleCreateAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!annTitle.trim() || !annBody.trim()) return;
    setCreatingAnn(true);
    try {
      await createAnnouncement(user.uid, annTitle, annBody);
      setAnnTitle('');
      setAnnBody('');
      notify(t.common.saved, 'success');
      await loadData();
    } catch (err) {
      notify(getFriendlyErrorMessage(err), 'error');
    } finally {
      setCreatingAnn(false);
    }
  };

  const handleVerifyAuthor = async (author: PublicProfile) => {
    const next = !author.isVerifiedAuthor;
    try {
      await setWriterVerified(user.uid, author.uid, next);
      setAuthors((prev) =>
        prev.map((a) => (a.uid === author.uid ? { ...a, isVerifiedAuthor: next } : a))
      );
      notify(t.common.saved, 'success');
    } catch (err) {
      notify(getFriendlyErrorMessage(err), 'error');
    }
  };

  const handleSaveGenre = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!genreNameEn.trim()) return;
    setSavingGenre(true);
    try {
      const saved = await upsertGenre({
        category: genreCategory,
        nameEn: genreNameEn,
        nameFr: genreNameFr,
        nameEs: genreNameEs,
        subgenres: genreSubgenres
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        active: true,
      });
      setGenres((prev) => {
        const exists = prev.some((g) => g.id === saved.id);
        return exists ? prev.map((g) => (g.id === saved.id ? saved : g)) : [...prev, saved];
      });
      setGenreNameEn('');
      setGenreNameFr('');
      setGenreNameEs('');
      setGenreSubgenres('');
      notify(t.common.saved, 'success');
    } catch (err) {
      notify(getFriendlyErrorMessage(err), 'error');
    } finally {
      setSavingGenre(false);
    }
  };

  const handleSeedGenres = async () => {
    setSeedingGenres(true);
    try {
      await seedDefaultGenresToFirestore();
      const refreshed = await listGenres(true);
      setGenres(refreshed);
      notify(t.moderation.genreSeeded, 'success');
    } catch (err) {
      notify(getFriendlyErrorMessage(err), 'error');
    } finally {
      setSeedingGenres(false);
    }
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-6 sm:px-6 sm:py-8">
      <div>
        <h1 className="font-display-serif text-2xl font-medium">{t.moderation.title}</h1>
        <p className="vellum-muted text-xs">{t.moderation.subtitle}</p>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-1 overflow-x-auto border-b vellum-divider">
        {([
          ['reports', `${t.moderation.tabReports} (${reports.length})`, Shield],
          ['appeals', `${t.moderation.tabAppeals} (${appeals.length})`, ScrollText],
          ['copyright', `${t.moderation.tabCopyright} (${copyrightReports.length})`, Copyright],
          ['editorial', t.moderation.tabEditorial, Star],
          ['events', `${t.moderation.tabEvents} (${events.length})`, Award],
          ['announcements', t.moderation.tabAnnouncements, Megaphone],
          ['authors', t.moderation.tabAuthors, Users],
          ['genres', t.moderation.tabGenres, Tags],
          ['operations', t.moderation.tabOperations, Settings2],
          ['payouts', `${t.moderation.tabPayouts} (${payouts.length})`, Wallet],
          ['history', `${t.moderation.tabHistory} (${modHistory.length})`, ScrollText],
          ['audit', t.moderation.tabAudit, ScrollText],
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

      {loading ? (
        <div className="vellum-skeleton vellum-radius-md h-44" />
      ) : tab === 'reports' ? (
        <div className="space-y-4">
          <div className="flex justify-end">
            <select
              aria-label={t.moderation.tabReports}
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as ReportStatus | 'all')}
              className="vellum-glass vellum-radius-sm h-9 px-3 text-xs outline-none"
            >
              <option value="open">Open</option>
              <option value="reviewing">{t.moderation.reviewing}</option>
              <option value="resolved">{t.moderation.resolve}</option>
              <option value="dismissed">{t.moderation.dismiss}</option>
              <option value="all">{t.common.all}</option>
            </select>
          </div>
          {reports.length === 0 ? (
            <EmptyState
              icon={<Shield className="h-7 w-7" />}
              title={t.moderation.noReports}
              description={t.moderation.subtitle}
            />
          ) : (
            <div className="space-y-3">
              {reports.map((rep) => (
                <div key={rep.id} className="vellum-glass-subtle vellum-radius-md space-y-3 p-4">
                  <div>
                    <p className="text-sm font-medium">{rep.targetTitle}</p>
                    <p className="vellum-muted text-xs capitalize">
                      {rep.targetType} · {rep.reason} ·{' '}
                      <span
                        className={
                          rep.priority === 'urgent'
                            ? 'font-medium text-rose-600 dark:text-rose-400'
                            : rep.priority === 'high'
                              ? 'font-medium text-amber-700 dark:text-amber-300'
                              : ''
                        }
                      >
                        {rep.priority === 'urgent'
                          ? t.moderation.priorityUrgent
                          : rep.priority === 'high'
                            ? t.moderation.priorityHigh
                            : t.moderation.priorityNormal}
                      </span>{' '}
                      · {rep.status} · {formatRelativeDate(rep.createdAt)}
                    </p>
                  </div>
                  {rep.details && <p className="text-sm leading-relaxed">{rep.details}</p>}
                  <div className="flex flex-wrap items-center gap-2 border-t vellum-divider pt-2">
                    <input
                      type="text"
                      maxLength={500}
                      placeholder={t.moderation.resolutionNote}
                      value={noteByReport[rep.id] ?? rep.resolutionNote ?? ''}
                      onChange={(e) =>
                        setNoteByReport((prev) => ({ ...prev, [rep.id]: e.target.value }))
                      }
                      className="vellum-surface vellum-radius-sm h-9 min-w-[180px] flex-1 px-3 text-xs outline-none"
                    />
                    <Button
                      variant="primary"
                      size="sm"
                      onClick={() => {
                        setActionTarget(rep);
                        setSelectedAction('request_correction');
                        setSelectedPolicySection('applicable_laws');
                        setActionReason(noteByReport[rep.id] ?? '');
                        setActionWarnings([]);
                        setActionNotifyAuthor(true);
                      }}
                    >
                      {t.moderation.takeAction}
                    </Button>
                    <Button variant="outline" size="sm" onClick={() => handleReportUpdate(rep.id, 'reviewing')}>
                      {t.moderation.reviewing}
                    </Button>
                    <Button variant="ghost" size="sm" onClick={() => handleReportUpdate(rep.id, 'resolved')}>
                      {t.moderation.resolve}
                    </Button>
                    <Button variant="ghost" size="sm" onClick={() => handleReportUpdate(rep.id, 'dismissed')}>
                      {t.moderation.dismiss}
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : tab === 'appeals' ? (
        appeals.length === 0 ? (
          <EmptyState
            icon={<ScrollText className="h-7 w-7" />}
            title={t.moderation.noAppeals}
            description={t.moderation.humanReviewNotice}
          />
        ) : (
          <div className="space-y-3">
            {appeals.map((apl) => (
              <div key={apl.id} className="vellum-glass-subtle vellum-radius-md space-y-2.5 p-4 text-xs">
                <div>
                  <p className="text-sm font-medium">{apl.targetTitle}</p>
                  <p className="vellum-muted capitalize">
                    {apl.authorName} · {apl.targetType} · {apl.status} · {formatRelativeDate(apl.createdAt)}
                  </p>
                </div>
                <p className="text-sm leading-relaxed">{apl.statement}</p>
                <div className="flex flex-wrap gap-2 border-t vellum-divider pt-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() =>
                      setConfirmAction({
                        label: `${t.moderation.appealOverturn} — ${apl.targetTitle}`,
                        run: async () => {
                          await resolveModerationAppeal({
                            appealId: apl.id,
                            reviewerId: user.uid,
                            authorId: apl.authorId,
                            targetTitle: apl.targetTitle,
                            status: 'overturned',
                            resolutionNote: 'Decision overturned upon human review.',
                          });
                          if (apl.targetType === 'story') {
                            await executeHumanModerationAction({
                              moderatorId: user.uid,
                              targetType: 'story',
                              targetId: apl.targetId,
                              targetTitle: apl.targetTitle,
                              affectedAuthorId: apl.authorId,
                              action: 'restore',
                              reason: 'Restored following human appeal review.',
                              policySection: 'applicable_laws',
                              notifyAuthor: true,
                            });
                          }
                          await loadData();
                          notify(t.moderation.actionApplied, 'success');
                        },
                      })
                    }
                  >
                    {t.moderation.appealOverturn}
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() =>
                      setConfirmAction({
                        label: `${t.moderation.appealUphold} — ${apl.targetTitle}`,
                        run: async () => {
                          await resolveModerationAppeal({
                            appealId: apl.id,
                            reviewerId: user.uid,
                            authorId: apl.authorId,
                            targetTitle: apl.targetTitle,
                            status: 'upheld',
                            resolutionNote: 'Original moderation decision upheld upon human review.',
                          });
                          await loadData();
                          notify(t.moderation.actionApplied, 'info');
                        },
                      })
                    }
                  >
                    {t.moderation.appealUphold}
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )
      ) : tab === 'history' ? (
        modHistory.length === 0 ? (
          <p className="vellum-muted py-10 text-center text-xs">{t.moderation.noModerationHistory}</p>
        ) : (
          <div className="vellum-glass-subtle vellum-radius-md divide-y vellum-divider overflow-hidden">
            {modHistory.map((item) => (
              <div key={item.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-xs">
                <div className="min-w-0 flex-1">
                  <p className="font-medium truncate">
                    {item.action} · {item.targetTitle}
                  </p>
                  <p className="vellum-muted">
                    {item.policySection} · {item.reason}
                  </p>
                </div>
                <span className="vellum-soft shrink-0">{formatRelativeDate(item.createdAt)}</span>
              </div>
            ))}
          </div>
        )
      ) : tab === 'editorial' ? (
        stories.length === 0 ? (
          <EmptyState icon={<BookOpen className="h-7 w-7" />} title={t.discover.noResultsTitle} description={t.moderation.subtitle} />
        ) : (
          <div className="vellum-glass-subtle vellum-radius-md divide-y vellum-divider overflow-hidden">
            {stories.map((story) => (
              <div key={story.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{story.title}</p>
                  <p className="vellum-muted text-xs vellum-tabular">
                    {story.authorName} · {story.primaryGenre} · {story.readCount} {t.common.reads} · {story.voteCount} {t.common.votes}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    variant={story.editorsPick ? 'primary' : 'outline'}
                    size="sm"
                    onClick={() => handleEditorialToggle(story, 'editorsPick')}
                  >
                    <Star className="h-3.5 w-3.5" />
                    {t.moderation.editorsPick}
                  </Button>
                  <Button
                    variant={story.featured ? 'glass' : 'ghost'}
                    size="sm"
                    onClick={() => handleEditorialToggle(story, 'featured')}
                  >
                    {t.moderation.featured}
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )
      ) : tab === 'announcements' ? (
        <div className="space-y-5">
          <form onSubmit={handleCreateAnnouncement} className="vellum-glass-subtle vellum-radius-md space-y-3 p-4">
            <div className="vellum-muted text-xs font-medium">{t.moderation.newAnnouncement}</div>
            <input
              type="text"
              required
              maxLength={120}
              value={annTitle}
              onChange={(e) => setAnnTitle(e.target.value)}
              placeholder={t.moderation.announcementTitle}
              className="vellum-surface vellum-radius-sm h-9 w-full px-3 text-sm outline-none"
            />
            <textarea
              rows={2}
              required
              maxLength={600}
              value={annBody}
              onChange={(e) => setAnnBody(e.target.value)}
              placeholder={t.moderation.announcementBody}
              className="vellum-surface vellum-radius-sm w-full resize-none p-3 text-xs outline-none"
            />
            <div className="flex justify-end">
              <Button variant="primary" size="sm" type="submit" loading={creatingAnn}>
                {t.moderation.publishAnnouncement}
              </Button>
            </div>
          </form>

          <div className="space-y-2.5">
            {announcements.map((ann) => (
              <div
                key={ann.id}
                className="vellum-glass-subtle vellum-radius-md flex flex-wrap items-center justify-between gap-3 p-4"
              >
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium">{ann.title}</p>
                  <p className="vellum-muted text-xs">{ann.body}</p>
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    variant={ann.active ? 'outline' : 'ghost'}
                    size="sm"
                    onClick={async () => {
                      await toggleAnnouncementActive(ann.id, !ann.active);
                      setAnnouncements((prev) =>
                        prev.map((a) => (a.id === ann.id ? { ...a, active: !a.active } : a))
                      );
                    }}
                  >
                    {t.moderation.toggleActive}
                  </Button>
                  <button
                    type="button"
                    aria-label={t.common.delete}
                    onClick={async () => {
                      await deleteAnnouncement(ann.id);
                      setAnnouncements((prev) => prev.filter((a) => a.id !== ann.id));
                    }}
                    className="vellum-soft p-1.5 hover:text-rose-500 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : tab === 'authors' ? (
        <div className="vellum-glass-subtle vellum-radius-md divide-y vellum-divider overflow-hidden">
          {authors.map((a) => (
            <div key={a.uid} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="text-sm font-medium">{a.penName || a.displayName}</span>
                  {a.isVerifiedAuthor && <BadgeCheck className="vellum-accent-text h-4 w-4" />}
                </div>
                <p className="vellum-muted text-xs vellum-tabular">
                  @{a.handle} · {a.followerCount} {t.discover.followers} · {a.publishedCount} {t.profile.published}
                </p>
              </div>
              <Button
                variant={a.isVerifiedAuthor ? 'glass' : 'outline'}
                size="sm"
                onClick={() => handleVerifyAuthor(a)}
              >
                {a.isVerifiedAuthor ? t.moderation.unverifyAuthor : t.moderation.verifyAuthor}
              </Button>
            </div>
          ))}
        </div>
      ) : tab === 'genres' ? (
        <div className="space-y-5">
          <form onSubmit={handleSaveGenre} className="vellum-glass-subtle vellum-radius-md space-y-3 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-display-serif text-base font-medium">{t.moderation.genresTitle}</h2>
                <p className="vellum-muted text-xs">{t.moderation.genresSubtitle}</p>
              </div>
              <Button
                type="button"
                variant="glass"
                size="sm"
                loading={seedingGenres}
                onClick={handleSeedGenres}
              >
                {t.moderation.genreSeedDefaults}
              </Button>
            </div>

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <select
                aria-label={t.moderation.genreCategory}
                value={genreCategory}
                onChange={(e) => setGenreCategory(e.target.value as GenreCategoryId)}
                className="vellum-surface vellum-radius-sm h-9 px-3 text-xs outline-none"
              >
                {GENRE_CATEGORIES.map((c) => (
                  <option key={c.id} value={c.id}>
                    {locale === 'fr' ? c.fr : locale === 'es' ? c.es : c.en}
                  </option>
                ))}
              </select>
              <input
                type="text"
                required
                maxLength={48}
                value={genreNameEn}
                onChange={(e) => setGenreNameEn(e.target.value)}
                placeholder={t.moderation.genreName}
                className="vellum-surface vellum-radius-sm h-9 px-3 text-xs outline-none"
              />
              <input
                type="text"
                maxLength={48}
                value={genreNameFr}
                onChange={(e) => setGenreNameFr(e.target.value)}
                placeholder={t.moderation.genreNameFr}
                className="vellum-surface vellum-radius-sm h-9 px-3 text-xs outline-none"
              />
              <input
                type="text"
                maxLength={48}
                value={genreNameEs}
                onChange={(e) => setGenreNameEs(e.target.value)}
                placeholder={t.moderation.genreNameEs}
                className="vellum-surface vellum-radius-sm h-9 px-3 text-xs outline-none"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                value={genreSubgenres}
                onChange={(e) => setGenreSubgenres(e.target.value)}
                placeholder={t.moderation.genreSubgenres}
                className="vellum-surface vellum-radius-sm h-9 flex-1 min-w-[220px] px-3 text-xs outline-none"
              />
              <Button type="submit" variant="primary" size="sm" loading={savingGenre}>
                <Plus className="h-3.5 w-3.5" />
                {t.moderation.genreAdd}
              </Button>
            </div>
          </form>

          <div className="vellum-glass-subtle vellum-radius-md divide-y vellum-divider overflow-hidden">
            {genres.map((g) => (
              <div key={g.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-medium">{getGenreLabel(g, locale)}</span>
                    <span className="vellum-soft text-[11px]">{g.category}</span>
                    {!g.active && (
                      <span className="vellum-soft text-[11px] italic">({t.moderation.genreInactive})</span>
                    )}
                  </div>
                  <p className="vellum-muted truncate text-xs">
                    {g.nameEn} · {g.nameFr} · {g.nameEs}
                  </p>
                  {g.subgenres.length > 0 && (
                    <p className="vellum-soft mt-0.5 text-[11px]">{g.subgenres.join(' · ')}</p>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    variant={g.active ? 'outline' : 'ghost'}
                    size="sm"
                    onClick={async () => {
                      try {
                        await toggleGenreActive(g.id, !g.active);
                        setGenres((prev) =>
                          prev.map((item) => (item.id === g.id ? { ...item, active: !g.active } : item))
                        );
                      } catch (err) {
                        notify(getFriendlyErrorMessage(err), 'error');
                      }
                    }}
                  >
                    {g.active ? t.moderation.genreActive : t.moderation.genreInactive}
                  </Button>
                  <button
                    type="button"
                    aria-label={t.common.delete}
                    onClick={async () => {
                      try {
                        await deleteGenre(g.id);
                        setGenres((prev) => prev.filter((item) => item.id !== g.id));
                      } catch (err) {
                        notify(getFriendlyErrorMessage(err), 'error');
                      }
                    }}
                    className="vellum-soft p-1.5 hover:text-rose-500 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : tab === 'copyright' ? (
        copyrightReports.length === 0 ? (
          <EmptyState icon={<Copyright className="h-7 w-7" />} title={t.moderation.noCopyrightReports} description={t.moderation.subtitle} />
        ) : (
          <div className="space-y-3">
            {copyrightReports.map((cr) => (
              <div key={cr.id} className="vellum-glass-subtle vellum-radius-md space-y-2.5 p-4 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-sm font-medium">{cr.targetStoryTitle || cr.targetStoryId}</span>
                  <span className="vellum-soft capitalize">
                    {cr.type} · {cr.status} · {formatRelativeDate(cr.createdAt)}
                  </span>
                </div>
                <p className="vellum-muted">{cr.claimantName} ({cr.claimantEmail})</p>
                <p className="text-sm leading-relaxed">{cr.statement}</p>
                <div className="flex flex-wrap gap-2 border-t vellum-divider pt-2">
                  {(['under_review', 'action_taken', 'restored', 'rejected'] as CopyrightReportStatus[]).map((st) => (
                    <Button
                      key={st}
                      variant={st === 'action_taken' ? 'primary' : 'outline'}
                      size="sm"
                      onClick={() =>
                        setConfirmAction({
                          label: `${st} — ${cr.targetStoryTitle || cr.targetStoryId}`,
                          run: async () => {
                            await resolveCopyrightReport(user.uid, cr.id, st, `Reviewed as ${st}`);
                            await loadData();
                            notify(t.common.saved, 'success');
                          },
                        })
                      }
                    >
                      {st.replace('_', ' ')}
                    </Button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )
      ) : tab === 'events' ? (
        <div className="space-y-5">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!evTitleEn.trim() || !evStart || !evEnd) return;
              setCreatingEvent(true);
              try {
                await createLiteraryEvent(user.uid, {
                  titleEn: evTitleEn,
                  titleFr: evTitleEn,
                  titleEs: evTitleEn,
                  descriptionEn: evDescEn,
                  descriptionFr: evDescEn,
                  descriptionEs: evDescEn,
                  category: evCategory,
                  status: 'open',
                  rulesSummary: evRules,
                  startDate: evStart,
                  endDate: evEnd,
                  prizeNote: evPrize,
                });
                setEvTitleEn('');
                setEvDescEn('');
                setEvRules('');
                setEvPrize('');
                await loadData();
                notify(t.common.saved, 'success');
              } catch (err) {
                notify(getFriendlyErrorMessage(err), 'error');
              } finally {
                setCreatingEvent(false);
              }
            }}
            className="vellum-glass-subtle vellum-radius-md space-y-3 p-4"
          >
            <div className="vellum-muted text-xs font-medium">{t.moderation.createEvent}</div>
            <div className="grid gap-3 sm:grid-cols-2">
              <input
                required
                placeholder="Event title"
                value={evTitleEn}
                onChange={(e) => setEvTitleEn(e.target.value)}
                className="vellum-surface vellum-radius-sm h-9 px-3 text-xs outline-none"
              />
              <select
                value={evCategory}
                onChange={(e) => setEvCategory(e.target.value as EventCategory)}
                className="vellum-surface vellum-radius-sm h-9 px-3 text-xs outline-none"
              >
                <option value="competition">{t.events.catCompetition}</option>
                <option value="challenge">{t.events.catChallenge}</option>
                <option value="reading_event">{t.events.catReadingEvent}</option>
                <option value="award">{t.events.catAward}</option>
                <option value="collection">{t.events.catCollection}</option>
              </select>
            </div>
            <textarea
              rows={2}
              placeholder="Description"
              value={evDescEn}
              onChange={(e) => setEvDescEn(e.target.value)}
              className="vellum-surface vellum-radius-sm w-full resize-none p-2.5 text-xs outline-none"
            />
            <textarea
              rows={2}
              placeholder="Rules & eligibility"
              value={evRules}
              onChange={(e) => setEvRules(e.target.value)}
              className="vellum-surface vellum-radius-sm w-full resize-none p-2.5 text-xs outline-none"
            />
            <div className="grid gap-3 sm:grid-cols-3">
              <input type="date" required value={evStart} onChange={(e) => setEvStart(e.target.value)} className="vellum-surface vellum-radius-sm h-9 px-3 text-xs outline-none" />
              <input type="date" required value={evEnd} onChange={(e) => setEvEnd(e.target.value)} className="vellum-surface vellum-radius-sm h-9 px-3 text-xs outline-none" />
              <input placeholder="Recognition / prize note" value={evPrize} onChange={(e) => setEvPrize(e.target.value)} className="vellum-surface vellum-radius-sm h-9 px-3 text-xs outline-none" />
            </div>
            <div className="flex justify-end">
              <Button variant="primary" size="sm" type="submit" loading={creatingEvent}>
                {t.common.create}
              </Button>
            </div>
          </form>

          <div className="vellum-glass-subtle vellum-radius-md divide-y vellum-divider overflow-hidden">
            {events.map((ev) => (
              <div key={ev.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-xs">
                <div>
                  <p className="text-sm font-medium">{ev.titleEn}</p>
                  <p className="vellum-muted">{ev.category} · {ev.startDate} — {ev.endDate} · {ev.entryCount} entries</p>
                </div>
                <div className="flex items-center gap-2">
                  <select
                    aria-label={t.moderation.eventStatusLabel}
                    value={ev.status}
                    onChange={async (e) => {
                      const next = e.target.value as EventStatus;
                      await updateEventStatus(ev.id, next);
                      setEvents((prev) => prev.map((x) => (x.id === ev.id ? { ...x, status: next } : x)));
                      notify(t.common.saved, 'success');
                    }}
                    className="vellum-surface vellum-radius-sm h-8 px-2 outline-none"
                  >
                    <option value="upcoming">{t.events.statusUpcoming}</option>
                    <option value="open">{t.events.statusOpen}</option>
                    <option value="judging">{t.events.statusJudging}</option>
                    <option value="completed">{t.events.statusCompleted}</option>
                  </select>
                  <button
                    type="button"
                    aria-label={t.common.delete}
                    onClick={() =>
                      setConfirmAction({
                        label: `Delete event "${ev.titleEn}"`,
                        run: async () => {
                          await deleteLiteraryEvent(ev.id);
                          setEvents((prev) => prev.filter((x) => x.id !== ev.id));
                          notify(t.common.done, 'info');
                        },
                      })
                    }
                    className="vellum-soft p-1.5 hover:text-rose-500 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : tab === 'operations' ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setConfirmAction({
              label: t.moderation.saveConfig,
              run: async () => {
                setSavingCfg(true);
                try {
                  await savePlatformConfig(user.uid, platformCfg);
                  notify(t.common.saved, 'success');
                } finally {
                  setSavingCfg(false);
                }
              },
            });
          }}
          className="vellum-glass-subtle vellum-radius-md space-y-4 p-5 text-xs"
        >
          <div className="divide-y vellum-divider">
            <label className="flex items-center justify-between gap-4 py-3 text-sm cursor-pointer">
              <span>{t.moderation.paymentsEnabledLabel}</span>
              <input
                type="checkbox"
                checked={platformCfg.paymentsEnabled}
                onChange={(e) => setPlatformCfg((p) => ({ ...p, paymentsEnabled: e.target.checked }))}
                className="h-4 w-4 accent-[var(--vellum-accent)]"
              />
            </label>
            <label className="flex items-center justify-between gap-4 py-3 text-sm cursor-pointer">
              <span>{t.moderation.monetizationEnabledLabel}</span>
              <input
                type="checkbox"
                checked={platformCfg.monetizationEnabled}
                onChange={(e) => setPlatformCfg((p) => ({ ...p, monetizationEnabled: e.target.checked }))}
                className="h-4 w-4 accent-[var(--vellum-accent)]"
              />
            </label>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <label className="space-y-1">
              <span className="vellum-muted font-medium">{t.moderation.paymentProviderLabel}</span>
              <select
                value={platformCfg.paymentProvider}
                onChange={(e) => setPlatformCfg((p) => ({ ...p, paymentProvider: e.target.value as PaymentProvider }))}
                className="vellum-surface vellum-radius-sm h-9 w-full px-3 outline-none"
              >
                <option value="none">None (disabled)</option>
                <option value="stripe">Stripe</option>
                <option value="apple_iap">Apple App Store</option>
                <option value="google_play">Google Play</option>
              </select>
            </label>
            <label className="space-y-1">
              <span className="vellum-muted font-medium">{t.moderation.commissionLabel}</span>
              <input
                type="number"
                min={0}
                max={40}
                value={platformCfg.platformCommissionPct}
                onChange={(e) => setPlatformCfg((p) => ({ ...p, platformCommissionPct: Number(e.target.value) || 0 }))}
                className="vellum-surface vellum-radius-sm h-9 w-full px-3 vellum-tabular outline-none"
              />
            </label>
            <label className="space-y-1">
              <span className="vellum-muted font-medium">{t.moderation.minPayoutLabel}</span>
              <input
                type="number"
                min={500}
                step={100}
                value={platformCfg.minimumPayoutCents}
                onChange={(e) => setPlatformCfg((p) => ({ ...p, minimumPayoutCents: Number(e.target.value) || 2500 }))}
                className="vellum-surface vellum-radius-sm h-9 w-full px-3 vellum-tabular outline-none"
              />
            </label>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="space-y-1">
              <span className="vellum-muted font-medium">Privacy contact email</span>
              <input
                type="email"
                value={platformCfg.privacyContactEmail}
                onChange={(e) => setPlatformCfg((p) => ({ ...p, privacyContactEmail: e.target.value }))}
                className="vellum-surface vellum-radius-sm h-9 w-full px-3 outline-none"
              />
            </label>
            <label className="space-y-1">
              <span className="vellum-muted font-medium">Copyright agent email</span>
              <input
                type="email"
                value={platformCfg.copyrightAgentEmail}
                onChange={(e) => setPlatformCfg((p) => ({ ...p, copyrightAgentEmail: e.target.value }))}
                className="vellum-surface vellum-radius-sm h-9 w-full px-3 outline-none"
              />
            </label>
          </div>

          <div className="flex justify-end">
            <Button type="submit" variant="primary" size="sm" loading={savingCfg}>
              {t.moderation.saveConfig}
            </Button>
          </div>
        </form>
      ) : tab === 'payouts' ? (
        payouts.length === 0 ? (
          <EmptyState icon={<Wallet className="h-7 w-7" />} title={t.moderation.noPayoutRequests} description={t.billing.authorMonetizationPending} />
        ) : (
          <div className="vellum-glass-subtle vellum-radius-md divide-y vellum-divider overflow-hidden">
            {payouts.map((po) => (
              <div key={po.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-xs">
                <div>
                  <p className="text-sm font-medium">{po.authorName} · {formatMoneyCents(po.amountCents, po.currency, locale)}</p>
                  <p className="vellum-muted capitalize">{po.methodLabel} · {po.status} · {formatRelativeDate(po.createdAt)}</p>
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() =>
                      setConfirmAction({
                        label: `${t.moderation.payoutApprove} ${po.id}`,
                        run: async () => {
                          await reviewPayoutRequest(user.uid, po.id, 'approved', 'Approved by admin');
                          await loadData();
                        },
                      })
                    }
                  >
                    {t.moderation.payoutApprove}
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() =>
                      setConfirmAction({
                        label: `${t.moderation.payoutReject} ${po.id}`,
                        run: async () => {
                          await reviewPayoutRequest(user.uid, po.id, 'rejected', 'Rejected by admin');
                          await loadData();
                        },
                      })
                    }
                  >
                    {t.moderation.payoutReject}
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )
      ) : logs.length === 0 ? (
        <p className="vellum-muted py-10 text-center text-xs">{t.moderation.noAuditLogs}</p>
      ) : (
        <div className="vellum-glass-subtle vellum-radius-md divide-y vellum-divider overflow-hidden">
          {logs.map((log) => (
            <div key={log.id} className="flex items-center justify-between gap-4 px-4 py-2.5 text-xs">
              <div className="min-w-0">
                <span className="font-mono">{log.action}</span>
                <span className="vellum-muted ml-2 truncate">{log.summary}</span>
              </div>
              <span className="vellum-soft shrink-0">{formatRelativeDate(log.createdAt)}</span>
            </div>
          ))}
        </div>
      )}

      {/* Human Moderation Decision Modal */}
      <Modal
        open={Boolean(actionTarget)}
        onClose={() => setActionTarget(null)}
        title={t.moderation.actionModalTitle}
        subtitle={actionTarget?.targetTitle}
        maxWidthClass="max-w-lg"
      >
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!actionTarget || !actionReason.trim()) return;
            setApplyingAction(true);
            try {
              await executeHumanModerationAction({
                moderatorId: user.uid,
                reportId: actionTarget.id,
                targetType: actionTarget.targetType,
                targetId: actionTarget.targetId,
                targetTitle: actionTarget.targetTitle,
                action: selectedAction,
                reason: actionReason,
                policySection: selectedPolicySection,
                newRating: selectedAction === 'restrict_age' ? actionNewRating : undefined,
                addedWarnings: selectedAction === 'add_warning' ? actionWarnings : undefined,
                notifyAuthor: actionNotifyAuthor,
              });
              setActionTarget(null);
              notify(t.moderation.actionApplied, 'success');
              await loadData();
            } catch (err) {
              notify(getFriendlyErrorMessage(err), 'error');
            } finally {
              setApplyingAction(false);
            }
          }}
          className="space-y-4 text-xs"
        >
          <p className="vellum-muted leading-relaxed">{t.moderation.humanReviewNotice}</p>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="space-y-1">
              <span className="vellum-muted font-medium">{t.moderation.actionTypeLabel}</span>
              <select
                value={selectedAction}
                onChange={(e) => setSelectedAction(e.target.value as ModerationActionType)}
                className="vellum-surface vellum-radius-sm h-9 w-full px-2.5 outline-none"
              >
                <option value="request_correction">{t.moderation.actionRequestCorrection}</option>
                <option value="add_warning">{t.moderation.actionAddWarning}</option>
                <option value="restrict_age">{t.moderation.actionRestrictAge}</option>
                <option value="temp_hide">{t.moderation.actionTempHide}</option>
                <option value="remove">{t.moderation.actionRemove}</option>
                <option value="restore">{t.moderation.actionRestore}</option>
                <option value="suspend_account">{t.moderation.actionSuspendAccount}</option>
              </select>
            </label>
            <label className="space-y-1">
              <span className="vellum-muted font-medium">{t.moderation.policySectionLabel}</span>
              <select
                value={selectedPolicySection}
                onChange={(e) => setSelectedPolicySection(e.target.value)}
                className="vellum-surface vellum-radius-sm h-9 w-full px-2.5 outline-none"
              >
                {PUBLISHING_POLICY_SECTIONS.map((sec) => (
                  <option key={sec} value={sec}>
                    {sec}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {selectedAction === 'restrict_age' && (
            <label className="block space-y-1">
              <span className="vellum-muted font-medium">{t.moderation.newRatingLabel}</span>
              <select
                value={actionNewRating}
                onChange={(e) => setActionNewRating(e.target.value as StoryRating)}
                className="vellum-surface vellum-radius-sm h-9 w-full px-2.5 outline-none"
              >
                <option value="everyone">Everyone</option>
                <option value="teen">Teen (13+)</option>
                <option value="mature">Mature (18+)</option>
              </select>
            </label>
          )}

          {selectedAction === 'add_warning' && (
            <div className="space-y-1.5">
              <span className="vellum-muted font-medium">{t.moderation.addWarningsLabel}</span>
              <div className="flex flex-wrap gap-1.5">
                {CONTENT_WARNINGS.map((w) => {
                  const active = actionWarnings.includes(w);
                  return (
                    <button
                      key={w}
                      type="button"
                      onClick={() =>
                        setActionWarnings((prev) =>
                          prev.includes(w) ? prev.filter((x) => x !== w) : [...prev, w]
                        )
                      }
                      className={`vellum-radius-sm border px-2.5 py-1 transition cursor-pointer ${
                        active ? 'vellum-accent-soft border-[var(--vellum-accent)]' : 'vellum-surface vellum-muted'
                      }`}
                    >
                      {w}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <label className="block space-y-1">
            <span className="vellum-muted font-medium">{t.moderation.actionReasonLabel}</span>
            <textarea
              rows={3}
              required
              maxLength={500}
              value={actionReason}
              onChange={(e) => setActionReason(e.target.value)}
              className="vellum-surface vellum-radius-sm w-full resize-none p-2.5 outline-none"
            />
          </label>

          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={actionNotifyAuthor}
              onChange={(e) => setActionNotifyAuthor(e.target.checked)}
              className="h-4 w-4 accent-[var(--vellum-accent)]"
            />
            <span>{t.moderation.notifyAuthorLabel}</span>
          </label>

          <div className="flex justify-end gap-2 border-t vellum-divider pt-3">
            <Button type="button" variant="ghost" onClick={() => setActionTarget(null)}>
              {t.common.cancel}
            </Button>
            <Button type="submit" variant="primary" loading={applyingAction}>
              {t.moderation.confirmProceed}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Confirmation Modal for sensitive admin operations */}
      <Modal
        open={Boolean(confirmAction)}
        onClose={() => setConfirmAction(null)}
        title={t.moderation.confirmActionTitle}
        subtitle={confirmAction?.label}
      >
        <div className="space-y-4 text-sm">
          <p className="vellum-muted">{t.moderation.confirmActionBody}</p>
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setConfirmAction(null)}>
              {t.common.cancel}
            </Button>
            <Button
              variant="primary"
              onClick={async () => {
                if (!confirmAction) return;
                const fn = confirmAction.run;
                setConfirmAction(null);
                try {
                  await fn();
                } catch (err) {
                  notify(getFriendlyErrorMessage(err), 'error');
                }
              }}
            >
              {t.moderation.confirmProceed}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
