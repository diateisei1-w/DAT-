import { useEffect, useRef, useState } from 'react';
import {
  Archive,
  Ban,
  Check,
  CheckCheck,
  Flag,
  MessageSquare,
  Reply,
  Search,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { useI18n } from '../../i18n/I18nContext';
import { Button } from '../../design-system/primitives/Button';
import { EmptyState } from '../../design-system/primitives/Feedback';
import { Modal } from '../../design-system/primitives/Modal';
import { ReportModal } from '../moderation/ReportModal';
import {
  deleteMessageForAll,
  markConversationRead,
  sendMessage,
  setTypingStatus,
  startOrGetConversation,
  subscribeToConversations,
  subscribeToMessages,
  toggleArchiveConversation,
  updateConversationStatus,
} from '../../services/messageService';
import { blockUser } from '../../services/blockService';
import { listPublicProfiles } from '../../services/profileService';
import { formatRelativeDate } from '../../lib/textUtils';
import { getFriendlyErrorMessage } from '../../lib/firestoreErrors';
import type { Conversation, MessageItem, PublicProfile } from '../../types/domain';

interface MessagesViewProps {
  initialTargetUid?: string;
  initialTargetName?: string;
  onSignIn: () => void;
}

export function MessagesView({ initialTargetUid, initialTargetName, onSignIn }: MessagesViewProps) {
  const { user, profile } = useAuth();
  const { notify } = useToast();
  const { dict: t } = useI18n();

  const [tab, setTab] = useState<'active' | 'requests' | 'archived'>('active');
  const [search, setSearch] = useState('');
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [messages, setMessages] = useState<MessageItem[]>([]);
  const [body, setBody] = useState('');
  const [replyTo, setReplyTo] = useState<MessageItem | null>(null);
  const [sending, setSending] = useState(false);
  const [authors, setAuthors] = useState<PublicProfile[]>([]);
  const [reportOpen, setReportOpen] = useState(false);
  const [blockConfirmOpen, setBlockConfirmOpen] = useState(false);
  const [blocking, setBlocking] = useState(false);

  const endRef = useRef<HTMLDivElement>(null);
  const typingTimer = useRef<number | null>(null);

  useEffect(() => {
    if (!user) return;
    const unsub = subscribeToConversations(
      user.uid,
      setConversations,
      (err) => console.error('Conversation subscription error:', getFriendlyErrorMessage(err))
    );
    listPublicProfiles(20)
      .then((list) => setAuthors(list.filter((a) => a.uid !== user.uid)))
      .catch(() => {});
    return unsub;
  }, [user]);

  useEffect(() => {
    if (!user || !profile || !initialTargetUid || initialTargetUid === user.uid) return;
    startOrGetConversation({
      currentUid: user.uid,
      currentName: profile.penName || profile.displayName,
      targetUid: initialTargetUid,
      targetName: initialTargetName || 'Reader',
    })
      .then((convId) => setActiveId(convId))
      .catch((err) => notify(getFriendlyErrorMessage(err), 'error'));
  }, [user, profile, initialTargetUid, initialTargetName, notify]);

  const activeConv = conversations.find((c) => c.id === activeId);

  useEffect(() => {
    if (!activeId || !user) return;
    const unsub = subscribeToMessages(
      activeId,
      (items) => {
        setMessages(items);
        window.setTimeout(() => endRef.current?.scrollIntoView({ behavior: 'smooth' }), 60);
      },
      (err) => notify(getFriendlyErrorMessage(err), 'error')
    );
    return unsub;
  }, [activeId, user, notify]);

  useEffect(() => {
    if (activeConv && user) {
      markConversationRead(activeConv, user.uid);
    }
  }, [activeConv?.id, messages.length, user]);

  const handleTyping = (val: string) => {
    setBody(val);
    if (!activeId || !user) return;
    if (typingTimer.current) window.clearTimeout(typingTimer.current);
    setTypingStatus(activeId, user.uid, val.trim().length > 0);
    typingTimer.current = window.setTimeout(() => {
      setTypingStatus(activeId, user.uid, false);
    }, 3000);
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !activeId || !body.trim()) return;
    setSending(true);
    try {
      await sendMessage(
        activeId,
        user.uid,
        body.trim(),
        replyTo ? { id: replyTo.id, preview: replyTo.body.slice(0, 120) } : undefined
      );
      setBody('');
      setReplyTo(null);
    } catch (err) {
      notify(getFriendlyErrorMessage(err), 'error');
    } finally {
      setSending(false);
    }
  };

  const handleStartWith = async (target: PublicProfile) => {
    if (!user || !profile) return;
    try {
      const convId = await startOrGetConversation({
        currentUid: user.uid,
        currentName: profile.penName || profile.displayName,
        targetUid: target.uid,
        targetName: target.penName || target.displayName,
      });
      setActiveId(convId);
      setTab('active');
    } catch (err) {
      notify(getFriendlyErrorMessage(err), 'error');
    }
  };

  if (!user) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16">
        <EmptyState
          icon={<MessageSquare className="h-8 w-8" />}
          title={t.messages.signInTitle}
          description={t.messages.signInDesc}
          actionLabel={t.common.signIn}
          onAction={onSignIn}
        />
      </div>
    );
  }

  const otherName = (c: Conversation) =>
    c.participantA === user.uid ? c.participantBName : c.participantAName;
  const otherUid = (c: Conversation) =>
    c.participantA === user.uid ? c.participantB : c.participantA;

  const isArchived = (c: Conversation) => Boolean(c.archivedBy?.includes(user.uid));
  const otherReadAt = (c: Conversation) =>
    c.participantA === user.uid ? c.lastReadByB?.toMillis() ?? 0 : c.lastReadByA?.toMillis() ?? 0;

  const filteredConversations = conversations
    .filter((c) => {
      if (tab === 'archived') return isArchived(c);
      if (isArchived(c)) return false;
      if (tab === 'requests') return c.status === 'request';
      return c.status !== 'request' && c.status !== 'declined';
    })
    .filter((c) => !search.trim() || otherName(c).toLowerCase().includes(search.toLowerCase()));

  const isOtherTyping =
    activeConv &&
    activeConv.typingUid &&
    activeConv.typingUid !== user.uid &&
    Date.now() - (activeConv.typingAt?.toMillis() ?? 0) < 6000;

  const handleBlockOther = () => {
    if (!activeConv) return;
    setBlockConfirmOpen(true);
  };

  const confirmBlockOther = async () => {
    if (!activeConv) return;
    const tUid = otherUid(activeConv);
    const tName = otherName(activeConv);
    const resolvedHandle =
      authors.find((a) => a.uid === tUid)?.handle ??
      tName.toLowerCase().replace(/[^a-z0-9_-]/g, '');
    setBlocking(true);
    try {
      await blockUser(user.uid, { uid: tUid, displayName: tName, handle: resolvedHandle });
      await toggleArchiveConversation(activeConv.id, user.uid, true);
      setBlockConfirmOpen(false);
      notify(t.common.done, 'info');
    } catch (err) {
      notify(getFriendlyErrorMessage(err), 'error');
    } finally {
      setBlocking(false);
    }
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-8">
      <div className="mb-5">
        <h1 className="font-display-serif text-2xl font-medium">{t.messages.title}</h1>
        <p className="vellum-muted text-xs">{t.messages.subtitle}</p>
      </div>

      <div className="vellum-glass-subtle vellum-radius-lg grid min-h-[540px] overflow-hidden md:grid-cols-12">
        {/* Thread list */}
        <aside className="flex flex-col border-b vellum-divider md:col-span-4 md:border-b-0 md:border-r">
          <div className="space-y-2 border-b vellum-divider p-3">
            <div className="relative">
              <Search className="vellum-soft pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t.messages.searchPlaceholder}
                className="vellum-surface vellum-radius-sm h-8 w-full pl-8 pr-2 text-xs outline-none"
              />
            </div>
            <div className="flex items-center gap-1 text-[11px]">
              {([
                ['active', t.messages.tabInbox],
                ['requests', t.messages.tabRequests],
                ['archived', t.messages.tabArchived],
              ] as const).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setTab(key)}
                  className={`vellum-radius-sm flex-1 py-1 font-medium transition cursor-pointer ${
                    tab === key ? 'vellum-accent-soft' : 'vellum-muted hover:text-[var(--vellum-ink)]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex-1 divide-y vellum-divider overflow-y-auto">
            {filteredConversations.length === 0 ? (
              <div className="vellum-muted p-4 text-xs">
                {t.messages.emptyTitle}
                {tab === 'active' && authors.length > 0 && (
                  <div className="mt-4 space-y-2">
                    {authors.slice(0, 5).map((a) => (
                      <button
                        key={a.uid}
                        type="button"
                        onClick={() => handleStartWith(a)}
                        className="vellum-radius-sm block w-full border vellum-divider px-3 py-2 text-left hover:bg-black/[0.03] dark:hover:bg-white/[0.04] cursor-pointer"
                      >
                        <div className="font-medium text-[var(--vellum-ink)]">
                          {a.penName || a.displayName}
                        </div>
                        <div className="vellum-soft text-[11px]">@{a.handle}</div>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              filteredConversations.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setActiveId(c.id)}
                  className={`block w-full px-4 py-3 text-left transition-colors cursor-pointer ${
                    c.id === activeId
                      ? 'vellum-accent-soft'
                      : 'hover:bg-black/[0.03] dark:hover:bg-white/[0.04]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-sm font-medium">{otherName(c)}</span>
                    <span className="vellum-soft shrink-0 text-[10px]">
                      {formatRelativeDate(c.lastMessageAt)}
                    </span>
                  </div>
                  <p className="vellum-muted mt-0.5 truncate text-xs">
                    {c.lastMessagePreview || '—'}
                  </p>
                </button>
              ))
            )}
          </div>
        </aside>

        {/* Active conversation */}
        <section className="flex flex-col md:col-span-8">
          {!activeId ? (
            <div className="flex flex-1 items-center justify-center p-8 text-center">
              <p className="vellum-muted text-sm">{t.messages.selectConversation}</p>
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 border-b vellum-divider px-4 py-3">
                <div>
                  <div className="text-sm font-medium">
                    {activeConv ? otherName(activeConv) : initialTargetName || ''}
                  </div>
                  {isOtherTyping && (
                    <div className="vellum-accent-text text-[11px]">{t.messages.typing}</div>
                  )}
                </div>
                {activeConv && (
                  <div className="flex items-center gap-1.5">
                    {activeConv.status === 'request' && (
                      <>
                        <Button
                          variant="primary"
                          size="sm"
                          onClick={() => updateConversationStatus(activeConv.id, 'active')}
                        >
                          {t.messages.acceptRequest}
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => updateConversationStatus(activeConv.id, 'declined')}
                        >
                          {t.messages.declineRequest}
                        </Button>
                      </>
                    )}
                    <button
                      type="button"
                      title={isArchived(activeConv) ? t.messages.unarchive : t.messages.archive}
                      aria-label={isArchived(activeConv) ? t.messages.unarchive : t.messages.archive}
                      onClick={() =>
                        toggleArchiveConversation(activeConv.id, user.uid, !isArchived(activeConv))
                      }
                      className="vellum-muted vellum-radius-sm p-1.5 hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                    >
                      <Archive className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      title={t.messages.blockUser}
                      aria-label={t.messages.blockUser}
                      onClick={handleBlockOther}
                      className="vellum-muted vellum-radius-sm p-1.5 hover:text-rose-500 cursor-pointer"
                    >
                      <Ban className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      title={t.messages.reportUser}
                      aria-label={t.messages.reportUser}
                      onClick={() => setReportOpen(true)}
                      className="vellum-muted vellum-radius-sm p-1.5 hover:text-rose-500 cursor-pointer"
                    >
                      <Flag className="h-4 w-4" />
                    </button>
                  </div>
                )}
              </div>

              <div className="max-h-[390px] flex-1 space-y-3 overflow-y-auto p-5">
                {messages.length === 0 ? (
                  <p className="vellum-muted py-8 text-center text-xs">{t.messages.emptyDesc}</p>
                ) : (
                  messages.map((m) => {
                    const isMine = m.senderId === user.uid;
                    const readMs = activeConv ? otherReadAt(activeConv) : 0;
                    const isRead = isMine && (m.createdAt?.toMillis() ?? 0) > 0 && readMs >= (m.createdAt?.toMillis() ?? 0);
                    return (
                      <div key={m.id} className={`group flex ${isMine ? 'justify-end' : 'justify-start'}`}>
                        <div className="flex max-w-[80%] items-end gap-1.5">
                          {isMine && !m.deletedForAll && (
                            <div className="hidden items-center gap-0.5 pb-1 group-hover:flex">
                              <button
                                type="button"
                                aria-label={t.reader.reply}
                                onClick={() => setReplyTo(m)}
                                className="vellum-soft p-1 hover:text-[var(--vellum-ink)] cursor-pointer"
                              >
                                <Reply className="h-3 w-3" />
                              </button>
                              <button
                                type="button"
                                aria-label={t.messages.deleteForAll}
                                onClick={() => deleteMessageForAll(activeId, m.id)}
                                className="vellum-soft p-1 hover:text-rose-500 cursor-pointer"
                              >
                                <Trash2 className="h-3 w-3" />
                              </button>
                            </div>
                          )}
                          <div
                            className={`vellum-radius-md px-3.5 py-2 text-sm ${
                              m.deletedForAll
                                ? 'border vellum-divider italic opacity-65'
                                : isMine
                                  ? 'vellum-accent-bg'
                                  : 'bg-black/[0.05] dark:bg-white/[0.08]'
                            }`}
                          >
                            {m.replyToPreview && (
                              <div className="vellum-radius-sm mb-1.5 bg-black/[0.08] px-2 py-1 text-[11px] opacity-85 dark:bg-white/[0.12]">
                                {m.replyToPreview}
                              </div>
                            )}
                            <p className="whitespace-pre-line leading-relaxed">{m.body}</p>
                            <div
                              className={`mt-1 flex items-center justify-end gap-1 text-[10px] ${
                                isMine && !m.deletedForAll ? 'opacity-75' : 'vellum-soft'
                              }`}
                            >
                              <span>{formatRelativeDate(m.createdAt)}</span>
                              {isMine &&
                                (isRead ? (
                                  <CheckCheck className="h-3 w-3" aria-label={t.messages.seen} />
                                ) : (
                                  <Check className="h-3 w-3 opacity-70" />
                                ))}
                            </div>
                          </div>
                          {!isMine && !m.deletedForAll && (
                            <button
                              type="button"
                              aria-label={t.reader.reply}
                              onClick={() => setReplyTo(m)}
                              className="vellum-soft hidden p-1 pb-1 hover:text-[var(--vellum-ink)] group-hover:block cursor-pointer"
                            >
                              <Reply className="h-3 w-3" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
                <div ref={endRef} />
              </div>

              {replyTo && (
                <div className="flex items-center justify-between gap-2 border-t vellum-divider bg-black/[0.02] px-4 py-1.5 text-xs dark:bg-white/[0.03]">
                  <span className="vellum-muted truncate">
                    {t.messages.replyingTo}: <strong>{replyTo.body.slice(0, 80)}</strong>
                  </span>
                  <button
                    type="button"
                    aria-label={t.common.cancel}
                    onClick={() => setReplyTo(null)}
                    className="vellum-soft p-0.5 hover:text-[var(--vellum-ink)] cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}

              <form onSubmit={handleSend} className="flex gap-2 border-t vellum-divider p-3">
                <input
                  type="text"
                  maxLength={2000}
                  value={body}
                  onChange={(e) => handleTyping(e.target.value)}
                  placeholder={t.messages.typePlaceholder}
                  className="vellum-surface vellum-radius-sm h-10 flex-1 px-3 text-sm outline-none"
                />
                <Button variant="primary" size="md" type="submit" loading={sending}>
                  <Send className="h-4 w-4" />
                  {t.messages.send}
                </Button>
              </form>
            </>
          )}
        </section>
      </div>

      {activeConv && (
        <>
          <ReportModal
            open={reportOpen}
            onClose={() => setReportOpen(false)}
            targetType="user"
            targetId={otherUid(activeConv)}
            targetTitle={otherName(activeConv)}
          />
          <Modal
            open={blockConfirmOpen}
            onClose={() => !blocking && setBlockConfirmOpen(false)}
            title={t.messages.blockUser}
            subtitle={otherName(activeConv)}
            maxWidthClass="max-w-sm"
          >
            <div className="flex justify-end gap-2 pt-2">
              <Button
                variant="ghost"
                disabled={blocking}
                onClick={() => setBlockConfirmOpen(false)}
              >
                {t.common.cancel}
              </Button>
              <Button variant="primary" loading={blocking} onClick={confirmBlockOther}>
                {t.messages.blockUser}
              </Button>
            </div>
          </Modal>
        </>
      )}
    </div>
  );
}
