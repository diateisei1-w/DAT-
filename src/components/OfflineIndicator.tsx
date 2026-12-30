import { useEffect, useState } from 'react';
import { CloudOff, RefreshCw } from 'lucide-react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { useI18n } from '../i18n/I18nContext';
import { listSyncOps } from '../services/offlineDb';
import { subscribeSyncQueueChanges } from '../services/syncEngine';

interface OfflineIndicatorProps {
  onOpenOfflineManager: () => void;
}

export function OfflineIndicator({ onOpenOfflineManager }: OfflineIndicatorProps) {
  const online = useOnlineStatus();
  const { dict: t } = useI18n();
  const [pendingCount, setPendingCount] = useState(0);

  useEffect(() => {
    const refresh = () => {
      listSyncOps().then((ops) => setPendingCount(ops.length)).catch(() => {});
    };
    refresh();
    return subscribeSyncQueueChanges(refresh);
  }, [online]);

  if (online && pendingCount === 0) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="border-b vellum-divider bg-[var(--vellum-bg-solid)]/90 px-4 py-1.5 text-xs backdrop-blur-md"
    >
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3">
        <span className="inline-flex items-center gap-2 vellum-muted">
          {!online ? (
            <>
              <CloudOff className="h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
              <span>{t.offline.bannerOffline}</span>
            </>
          ) : (
            <>
              <RefreshCw className="h-3.5 w-3.5 shrink-0 vellum-accent-text" />
              <span>
                {t.offline.bannerPending.replace('{count}', String(pendingCount))}
              </span>
            </>
          )}
        </span>
        <button
          type="button"
          onClick={onOpenOfflineManager}
          className="vellum-accent-text font-medium whitespace-nowrap hover:underline cursor-pointer"
        >
          {t.offline.openManager}
        </button>
      </div>
    </div>
  );
}
