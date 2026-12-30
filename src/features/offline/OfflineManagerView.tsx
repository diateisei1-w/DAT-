import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  CloudOff,
  FileText,
  HardDrive,
  RefreshCw,
  Trash2,
  Wifi,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { useI18n } from '../../i18n/I18nContext';
import { useOnlineStatus } from '../../hooks/useOnlineStatus';
import { usePWAInstall } from '../../hooks/usePWAInstall';
import { PWAInstallButton } from '../../components/PWAInstallButton';
import { Button } from '../../design-system/primitives/Button';
import { EmptyState } from '../../design-system/primitives/Feedback';
import { Modal } from '../../design-system/primitives/Modal';
import {
  clearAllOfflineReading,
  deleteOfflineDraft,
  formatBytes,
  getOfflineStorageSummary,
  listOfflineChapters,
  listOfflineDrafts,
  listOfflineStories,
  listSyncOps,
  removeOfflineStory,
  type OfflineDraftRecord,
  type OfflineStoryMeta,
  type PendingSyncOp,
  type StorageUsageSummary,
} from '../../services/offlineDb';
import {
  discardSyncOperation,
  flushSyncQueue,
  retrySyncOperationNow,
  subscribeSyncQueueChanges,
} from '../../services/syncEngine';
import { updateChapter } from '../../services/chapterService';
import { createVellumSyncExecutor } from '../../services/syncExecutor';
import type { AppRoute } from '../../types/domain';

interface OfflineManagerViewProps {
  onNavigate: (route: AppRoute) => void;
}

type OfflineTab = 'downloads' | 'drafts' | 'queue';

export function OfflineManagerView({ onNavigate }: OfflineManagerViewProps) {
  const { user, profile } = useAuth();
  const { notify } = useToast();
  const { dict: t } = useI18n();
  const online = useOnlineStatus();
  const { isInstalled } = usePWAInstall();

  const [tab, setTab] = useState<OfflineTab>('downloads');
  const [stories, setStories] = useState<OfflineStoryMeta[]>([]);
  const [drafts, setDrafts] = useState<OfflineDraftRecord[]>([]);
  const [queue, setQueue] = useState<PendingSyncOp[]>([]);
  const [summary, setSummary] = useState<StorageUsageSummary | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [clearConfirmOpen, setClearConfirmOpen] = useState(false);
  const [loading, setLoading] = useState(true);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [st, dr, q, sum] = await Promise.all([
        listOfflineStories(),
        listOfflineDrafts(),
        listSyncOps(),
        getOfflineStorageSummary(),
      ]);
      setStories(st);
      setDrafts(dr);
      setQueue(q);
      setSummary(sum);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
    return subscribeSyncQueueChanges(() => {
      loadAll();
    });
  }, [loadAll]);

  const handleSyncNow = async () => {
    if (!online) {
      notify(t.offline.bannerOffline, 'info');
      return;
    }
    setSyncing(true);
    try {
      const res = await flushSyncQueue(
        createVellumSyncExecutor({
          uid: user?.uid ?? null,
          authorName: profile?.penName || profile?.displayName,
          authorHandle: profile?.handle,
        }),
        true
      );
      notify(
        `${t.offline.syncComplete} (${res.synced} synced${res.conflicts ? `, ${res.conflicts} conflicts` : ''})`,
        res.conflicts > 0 ? 'info' : 'success'
      );
      await loadAll();
    } finally {
      setSyncing(false);
    }
  };

  const handleOpenDownloadedStory = async (storyId: string) => {
    const chs = await listOfflineChapters(storyId);
    if (chs.length > 0) {
      onNavigate({ view: 'reader', storyId, chapterId: chs[0].chapterId });
    } else {
      onNavigate({ view: 'story', storyId });
    }
  };

  const handleResolveConflict = async (draft: OfflineDraftRecord, keep: 'local' | 'server') => {
    if (keep === 'server') {
      await deleteOfflineDraft(draft.storyId, draft.chapterId);
      notify(t.common.done, 'info');
    } else {
      await updateChapter(draft.storyId, draft.chapterId, {
        title: draft.title,
        contentMarkdown: draft.contentMarkdown,
        authorNote: draft.authorNote,
        order: draft.order,
        status: draft.status,
      });
      await deleteOfflineDraft(draft.storyId, draft.chapterId);
      notify(t.common.saved, 'success');
    }
    await loadAll();
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6 px-4 py-6 sm:px-6 sm:py-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="max-w-2xl">
          <h1 className="font-display-serif text-3xl font-medium">{t.offline.title}</h1>
          <p className="vellum-muted mt-1 text-sm">{t.offline.subtitle}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="vellum-glass vellum-radius-sm inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium">
            {online ? (
              <>
                <Wifi className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                {t.offline.statusOnline}
              </>
            ) : (
              <>
                <CloudOff className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
                {t.offline.statusOffline}
              </>
            )}
          </span>
          <PWAInstallButton />
          <Button variant="primary" size="sm" loading={syncing} disabled={!online} onClick={handleSyncNow}>
            <RefreshCw className="h-3.5 w-3.5" />
            {syncing ? t.offline.syncing : t.offline.syncNow}
          </Button>
        </div>
      </div>

      {isInstalled && (
        <p className="vellum-soft text-xs">{t.offline.installedLabel}</p>
      )}

      {/* Storage Usage KPI Strip */}
      <section className="vellum-glass vellum-radius-md p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display-serif flex items-center gap-2 text-lg font-medium">
            <HardDrive className="vellum-accent-text h-4 w-4" />
            {t.offline.storageTitle}
          </h2>
          <Button
            variant="ghost"
            size="sm"
            disabled={stories.length === 0}
            onClick={() => setClearConfirmOpen(true)}
          >
            <Trash2 className="h-3.5 w-3.5" />
            {t.offline.clearAllDownloads}
          </Button>
        </div>

        <div className="grid grid-cols-2 gap-4 sm:grid-cols-5">
          {[
            { label: t.offline.storiesSaved, value: String(summary?.storyCount ?? 0) },
            { label: t.offline.chaptersSaved, value: String(summary?.chapterCount ?? 0) },
            { label: t.offline.draftsSaved, value: String(summary?.draftCount ?? 0) },
            { label: t.offline.queueItems, value: String(summary?.queueCount ?? 0) },
            { label: t.offline.storageUsed, value: formatBytes(summary?.offlineBytes ?? 0) },
          ].map((stat) => (
            <div key={stat.label}>
              <div className="font-display-serif text-xl font-medium vellum-tabular">{stat.value}</div>
              <div className="vellum-muted text-xs">{stat.label}</div>
            </div>
          ))}
        </div>

        {summary?.quotaBytes && (
          <p className="vellum-soft mt-3 text-xs vellum-tabular">
            {t.offline.storageQuota}: {formatBytes(summary.browserUsageBytes ?? 0)} / {formatBytes(summary.quotaBytes)}
          </p>
        )}
      </section>

      {/* Tabs */}
      <div className="flex items-center gap-1 overflow-x-auto border-b vellum-divider">
        {([
          ['downloads', `${t.offline.tabDownloads} (${stories.length})`, BookOpen],
          ['drafts', `${t.offline.tabDrafts} (${drafts.length})`, FileText],
          ['queue', `${t.offline.tabQueue} (${queue.length})`, RefreshCw],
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
        <div className="vellum-skeleton vellum-radius-md h-40" />
      ) : tab === 'downloads' ? (
        stories.length === 0 ? (
          <EmptyState
            icon={<BookOpen className="h-7 w-7" />}
            title={t.offline.noDownloadsTitle}
            description={t.offline.noDownloadsDesc}
            actionLabel={t.nav.discover}
            onAction={() => onNavigate({ view: 'discover' })}
          />
        ) : (
          <div className="vellum-glass-subtle vellum-radius-md divide-y vellum-divider overflow-hidden">
            {stories.map((st) => (
              <div key={st.storyId} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5">
                <button
                  type="button"
                  onClick={() => handleOpenDownloadedStory(st.storyId)}
                  className="min-w-0 flex-1 text-left cursor-pointer"
                >
                  <p className="font-display-serif truncate text-base font-medium hover:vellum-accent-text">
                    {st.title}
                  </p>
                  <p className="vellum-muted text-xs vellum-tabular">
                    {st.authorName} · {st.chapterCount} {t.common.chapters} · {formatBytes(st.totalBytes)}
                  </p>
                </button>
                <div className="flex items-center gap-2">
                  <Button variant="outline" size="sm" onClick={() => handleOpenDownloadedStory(st.storyId)}>
                    {t.common.continue}
                  </Button>
                  <button
                    type="button"
                    aria-label={t.offline.removeStory}
                    onClick={async () => {
                      await removeOfflineStory(st.storyId);
                      await loadAll();
                      notify(t.common.done, 'info');
                    }}
                    className="vellum-soft p-1.5 hover:text-rose-500 cursor-pointer"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )
      ) : tab === 'drafts' ? (
        drafts.length === 0 ? (
          <EmptyState
            icon={<FileText className="h-7 w-7" />}
            title={t.offline.noDraftsTitle}
            description={t.offline.noDraftsDesc}
          />
        ) : (
          <div className="space-y-3">
            {drafts.map((dr) => (
              <div key={dr.key} className="vellum-glass-subtle vellum-radius-md space-y-3 p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-sm font-medium">{dr.title || 'Untitled chapter'}</p>
                    <p className="vellum-muted text-xs vellum-tabular">
                      {dr.contentMarkdown.length} chars · {new Date(dr.savedAt).toLocaleString()}
                    </p>
                  </div>
                  {dr.conflictServerSnapshot && (
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-600 dark:text-amber-400">
                      <AlertTriangle className="h-3.5 w-3.5" />
                      {t.offline.conflictBadge}
                    </span>
                  )}
                </div>

                {dr.conflictServerSnapshot ? (
                  <div className="flex flex-wrap items-center gap-2 border-t vellum-divider pt-3">
                    <Button variant="primary" size="sm" onClick={() => handleResolveConflict(dr, 'local')}>
                      {t.offline.conflictKeepLocal}
                    </Button>
                    <Button variant="outline" size="sm" onClick={() => handleResolveConflict(dr, 'server')}>
                      {t.offline.conflictKeepServer}
                    </Button>
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center gap-2 border-t vellum-divider pt-3">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() =>
                        onNavigate({ view: 'studio', storyId: dr.storyId, chapterId: dr.chapterId })
                      }
                    >
                      {t.nav.studio}
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={async () => {
                        await deleteOfflineDraft(dr.storyId, dr.chapterId);
                        await loadAll();
                      }}
                    >
                      {t.offline.discard}
                    </Button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )
      ) : queue.length === 0 ? (
        <EmptyState
          icon={<RefreshCw className="h-7 w-7" />}
          title={t.offline.noQueueTitle}
          description={t.offline.noQueueDesc}
        />
      ) : (
        <div className="vellum-glass-subtle vellum-radius-md divide-y vellum-divider overflow-hidden">
          {queue.map((op) => (
            <div key={op.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{op.label}</p>
                <p className="vellum-muted text-xs vellum-tabular">
                  {op.type} · {op.status} · {op.attempts} tries · {new Date(op.createdAt).toLocaleString()}
                  {op.lastError ? ` · ${op.lastError}` : ''}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={async () => {
                    await retrySyncOperationNow(op.id);
                    await handleSyncNow();
                  }}
                >
                  {t.offline.retryItem}
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={async () => {
                    await discardSyncOperation(op.id);
                    await loadAll();
                  }}
                >
                  {t.offline.discard}
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal
        open={clearConfirmOpen}
        onClose={() => setClearConfirmOpen(false)}
        title={t.offline.clearAllDownloads}
        subtitle={t.offline.storageUsed}
      >
        <div className="space-y-4 text-sm">
          <p className="vellum-muted">{t.offline.noDownloadsDesc}</p>
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setClearConfirmOpen(false)}>
              {t.common.cancel}
            </Button>
            <Button
              variant="primary"
              onClick={async () => {
                await clearAllOfflineReading();
                setClearConfirmOpen(false);
                await loadAll();
                notify(t.common.done, 'info');
              }}
            >
              {t.offline.clearAllDownloads}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
