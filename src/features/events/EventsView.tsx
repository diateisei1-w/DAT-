import { useCallback, useEffect, useState } from 'react';
import { Award, Calendar, Feather } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { useI18n } from '../../i18n/I18nContext';
import { Button } from '../../design-system/primitives/Button';
import { EmptyState } from '../../design-system/primitives/Feedback';
import { Modal } from '../../design-system/primitives/Modal';
import { listLiteraryEvents, submitEventEntry } from '../../services/eventsService';
import { listStoriesByAuthor } from '../../services/storyService';
import { getFriendlyErrorMessage } from '../../lib/firestoreErrors';
import type { EventCategory, EventStatus, LiteraryEvent, Story } from '../../types/domain';

interface EventsViewProps {
  onSignIn: () => void;
}

export function EventsView({ onSignIn }: EventsViewProps) {
  const { user, profile } = useAuth();
  const { notify } = useToast();
  const { dict: t, locale } = useI18n();

  const [events, setEvents] = useState<LiteraryEvent[]>([]);
  const [myStories, setMyStories] = useState<Story[]>([]);
  const [selectedEvent, setSelectedEvent] = useState<LiteraryEvent | null>(null);
  const [storyId, setStoryId] = useState('');
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [loading, setLoading] = useState(true);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [evList, storyList] = await Promise.all([
        listLiteraryEvents(),
        user ? listStoriesByAuthor(user.uid, false).catch(() => []) : Promise.resolve([]),
      ]);
      setEvents(evList);
      setMyStories(storyList);
      if (storyList.length > 0) setStoryId(storyList[0].id);
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const getTitle = (ev: LiteraryEvent) =>
    locale === 'fr' ? ev.titleFr : locale === 'es' ? ev.titleEs : ev.titleEn;

  const getDesc = (ev: LiteraryEvent) =>
    locale === 'fr' ? ev.descriptionFr : locale === 'es' ? ev.descriptionEs : ev.descriptionEn;

  const getCategoryLabel = (cat: EventCategory) => {
    switch (cat) {
      case 'competition':
        return t.events.catCompetition;
      case 'challenge':
        return t.events.catChallenge;
      case 'reading_event':
        return t.events.catReadingEvent;
      case 'award':
        return t.events.catAward;
      default:
        return t.events.catCollection;
    }
  };

  const getStatusLabel = (st: EventStatus) => {
    switch (st) {
      case 'upcoming':
        return t.events.statusUpcoming;
      case 'open':
        return t.events.statusOpen;
      case 'judging':
        return t.events.statusJudging;
      default:
        return t.events.statusCompleted;
    }
  };

  const handleEnter = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !profile || !selectedEvent || !storyId) return;
    const chosen = myStories.find((s) => s.id === storyId);
    if (!chosen) return;
    setSubmitting(true);
    try {
      await submitEventEntry({
        eventId: selectedEvent.id,
        authorId: user.uid,
        authorName: profile.penName || profile.displayName,
        storyId: chosen.id,
        storyTitle: chosen.title,
        note,
      });
      setEvents((prev) =>
        prev.map((ev) => (ev.id === selectedEvent.id ? { ...ev, entryCount: ev.entryCount + 1 } : ev))
      );
      setNote('');
      setSelectedEvent(null);
      notify(t.events.entrySubmitted, 'success');
    } catch (err) {
      notify(getFriendlyErrorMessage(err), 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6 px-4 py-6 sm:px-6 sm:py-8">
      <div>
        <h1 className="font-display-serif text-3xl font-medium">{t.events.title}</h1>
        <p className="vellum-muted mt-1 text-sm">{t.events.subtitle}</p>
      </div>

      {loading ? (
        <div className="grid gap-4 md:grid-cols-2">
          {[0, 1].map((i) => (
            <div key={i} className="vellum-skeleton vellum-radius-md h-52" />
          ))}
        </div>
      ) : events.length === 0 ? (
        <EmptyState
          icon={<Award className="h-8 w-8" />}
          title={t.events.emptyTitle}
          description={t.events.emptyDesc}
        />
      ) : (
        <div className="grid gap-5 md:grid-cols-2">
          {events.map((ev) => (
            <article key={ev.id} className="vellum-glass vellum-radius-lg flex flex-col justify-between gap-4 p-6">
              <div className="space-y-3">
                <p className="vellum-muted text-xs">
                  {getCategoryLabel(ev.category)} · {getStatusLabel(ev.status)} · {ev.entryCount} {t.events.entriesLabel}
                </p>
                <h2 className="font-display-serif text-xl font-medium">{getTitle(ev)}</h2>
                <p className="text-sm leading-relaxed text-[var(--vellum-ink)]/90">{getDesc(ev)}</p>
                <div className="vellum-glass-subtle vellum-radius-sm space-y-1.5 p-3 text-xs">
                  <p className="font-medium">{t.events.rulesHeading}</p>
                  <p className="vellum-muted leading-relaxed">{ev.rulesSummary}</p>
                  {ev.prizeNote && (
                    <p className="vellum-soft pt-1">
                      {t.events.prizeHeading}: {ev.prizeNote}
                    </p>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 border-t vellum-divider pt-3">
                <span className="vellum-soft inline-flex items-center gap-1.5 text-xs vellum-tabular">
                  <Calendar className="h-3.5 w-3.5" />
                  {ev.startDate} — {ev.endDate}
                </span>
                {ev.status === 'open' && (
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => (user ? setSelectedEvent(ev) : onSignIn())}
                  >
                    <Feather className="h-3.5 w-3.5" />
                    {t.events.submitEntry}
                  </Button>
                )}
              </div>
            </article>
          ))}
        </div>
      )}

      <Modal
        open={Boolean(selectedEvent)}
        onClose={() => setSelectedEvent(null)}
        title={t.events.submitEntry}
        subtitle={selectedEvent ? getTitle(selectedEvent) : undefined}
      >
        {!user ? (
          <div className="space-y-3 text-sm">
            <p className="vellum-muted">{t.events.signInToEnter}</p>
            <Button variant="primary" size="sm" onClick={onSignIn}>
              {t.common.signIn}
            </Button>
          </div>
        ) : myStories.length === 0 ? (
          <p className="vellum-muted text-sm">{t.events.noEligibleStories}</p>
        ) : (
          <form onSubmit={handleEnter} className="space-y-4">
            <label className="block space-y-1 text-xs">
              <span className="vellum-muted font-medium">{t.events.selectStory}</span>
              <select
                value={storyId}
                onChange={(e) => setStoryId(e.target.value)}
                className="vellum-surface vellum-radius-sm h-10 w-full px-3 outline-none"
              >
                {myStories.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.title}
                  </option>
                ))}
              </select>
            </label>
            <label className="block space-y-1 text-xs">
              <span className="vellum-muted font-medium">{t.events.entryNote}</span>
              <textarea
                rows={3}
                maxLength={400}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                className="vellum-surface vellum-radius-sm w-full resize-none p-3 outline-none"
              />
            </label>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="ghost" onClick={() => setSelectedEvent(null)}>
                {t.common.cancel}
              </Button>
              <Button type="submit" variant="primary" loading={submitting}>
                {t.events.submitEntry}
              </Button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
