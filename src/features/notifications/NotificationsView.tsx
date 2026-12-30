import { Bell, CheckCheck, Trash2 } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useI18n } from '../../i18n/I18nContext';
import { Button } from '../../design-system/primitives/Button';
import { EmptyState } from '../../design-system/primitives/Feedback';
import {
  deleteNotification,
  markAllNotificationsRead,
  markNotificationRead,
} from '../../services/notificationService';
import { formatRelativeDate } from '../../lib/textUtils';
import type { AppRoute, NotificationItem } from '../../types/domain';

interface NotificationsViewProps {
  items: NotificationItem[];
  onNavigate: (route: AppRoute) => void;
  onSignIn: () => void;
}

export function NotificationsView({ items, onNavigate, onSignIn }: NotificationsViewProps) {
  const { user } = useAuth();
  const { dict: t } = useI18n();

  if (!user) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16">
        <EmptyState
          icon={<Bell className="h-8 w-8" />}
          title={t.notifications.signInTitle}
          description={t.notifications.signInDesc}
          actionLabel={t.common.signIn}
          onAction={onSignIn}
        />
      </div>
    );
  }

  const unread = items.filter((i) => !i.read).length;

  const openTarget = async (item: NotificationItem) => {
    if (!item.read) await markNotificationRead(user.uid, item.id);
    const parts = item.targetPath.split('/').filter(Boolean);
    if (parts[0] === 'reader' && parts[1] && parts[2]) {
      onNavigate({ view: 'reader', storyId: parts[1], chapterId: parts[2] });
    } else if (parts[0] === 'profile' && parts[1]) {
      onNavigate({ view: 'profile', uid: parts[1] });
    } else {
      onNavigate({ view: 'discover' });
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6 px-4 py-6 sm:px-6 sm:py-8">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="font-display-serif text-2xl font-medium">{t.notifications.title}</h1>
          <p className="vellum-muted text-xs vellum-tabular">
            {unread} {t.notifications.unreadLabel}
          </p>
        </div>
        {unread > 0 && (
          <Button
            variant="glass"
            size="sm"
            onClick={() => markAllNotificationsRead(user.uid, items)}
          >
            <CheckCheck className="h-3.5 w-3.5" />
            {t.notifications.markAllRead}
          </Button>
        )}
      </div>

      {items.length === 0 ? (
        <EmptyState
          icon={<Bell className="h-7 w-7" />}
          title={t.notifications.emptyTitle}
          description={t.notifications.emptyDesc}
        />
      ) : (
        <div className="vellum-glass-subtle vellum-radius-md divide-y vellum-divider overflow-hidden">
          {items.map((item) => (
            <div
              key={item.id}
              className={`flex items-center justify-between gap-3 px-4 py-3.5 ${
                item.read ? 'opacity-75' : 'vellum-accent-soft'
              }`}
            >
              <button
                type="button"
                onClick={() => openTarget(item)}
                className="min-w-0 flex-1 text-left cursor-pointer"
              >
                <p className="text-sm font-medium">{item.summary}</p>
                <p className="vellum-soft mt-0.5 text-xs capitalize">
                  {item.type} · {formatRelativeDate(item.createdAt)}
                </p>
              </button>
              <button
                type="button"
                aria-label={t.common.delete}
                onClick={() => deleteNotification(user.uid, item.id)}
                className="vellum-soft p-1.5 hover:text-rose-500 cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
