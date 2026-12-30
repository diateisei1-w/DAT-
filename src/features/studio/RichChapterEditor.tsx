import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Bold,
  Check,
  CloudOff,
  Eye,
  Heading2,
  History,
  Italic,
  Maximize2,
  Minimize2,
  Minus,
  Quote,
  Redo2,
  RotateCcw,
  Save,
  Trash2,
  Underline,
  Undo2,
} from 'lucide-react';
import { useI18n } from '../../i18n/I18nContext';
import { Button } from '../../design-system/primitives/Button';
import { Modal } from '../../design-system/primitives/Modal';
import {
  deleteChapterVersion,
  listChapterVersions,
  saveChapterVersion,
} from '../../services/chapterVersionService';
import { deleteOfflineDraft, saveOfflineDraft } from '../../services/offlineDb';
import { buildIdempotencyKey, enqueueSyncOperation } from '../../services/syncEngine';
import { countWords, estimateReadMinutes, formatRelativeDate, splitParagraphs } from '../../lib/textUtils';
import { getFriendlyErrorMessage } from '../../lib/firestoreErrors';
import type { Chapter, ChapterStatus, ChapterVersion } from '../../types/domain';

interface RichChapterEditorProps {
  storyId: string;
  authorId: string;
  chapter: Chapter;
  onSave: (payload: {
    title: string;
    contentMarkdown: string;
    authorNote: string;
    order: number;
    status: ChapterStatus;
  }, notifyMessage?: string) => Promise<void>;
  notify: (msg: string, tone?: 'info' | 'success' | 'error') => void;
}

function getBackupKey(storyId: string, chapterId: string) {
  return `vellum_draft_backup_${storyId}_${chapterId}`;
}

export function RichChapterEditor({
  storyId,
  authorId,
  chapter,
  onSave,
  notify,
}: RichChapterEditorProps) {
  const { t } = useI18n();
  const [title, setTitle] = useState(chapter.title);
  const [content, setContent] = useState(chapter.contentMarkdown);
  const [note, setNote] = useState(chapter.authorNote);
  const [order, setOrder] = useState(chapter.order);
  const [status, setStatus] = useState<ChapterStatus>(chapter.status);
  const [align, setAlign] = useState<'left' | 'center' | 'right'>('left');
  const [focusMode, setFocusMode] = useState(false);
  const [previewMode, setPreviewMode] = useState(false);
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved' | 'offline'>('idle');

  // Local undo/redo history
  const [history, setHistory] = useState<string[]>([chapter.contentMarkdown]);
  const [histIdx, setHistIdx] = useState(0);

  // Local crash recovery backup
  const [recoveryBackup, setRecoveryBackup] = useState<{ title: string; content: string; savedAt: number } | null>(null);

  // Cloud version history modal
  const [versionsOpen, setVersionsOpen] = useState(false);
  const [versions, setVersions] = useState<ChapterVersion[]>([]);
  const [loadingVersions, setLoadingVersions] = useState(false);
  const [versionLabel, setVersionLabel] = useState('');

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const dirtyRef = useRef(false);
  const autoSaveTimer = useRef<number | null>(null);

  useEffect(() => {
    dirtyRef.current = false;
    setTitle(chapter.title);
    setContent(chapter.contentMarkdown);
    setNote(chapter.authorNote);
    setOrder(chapter.order);
    setStatus(chapter.status);
    setHistory([chapter.contentMarkdown]);
    setHistIdx(0);
    setSaveState('idle');
    setPreviewMode(false);

    try {
      const raw = localStorage.getItem(getBackupKey(storyId, chapter.id));
      if (raw) {
        const parsed = JSON.parse(raw) as { title: string; content: string; savedAt: number };
        if (parsed.content !== chapter.contentMarkdown && parsed.content.length > 0) {
          setRecoveryBackup(parsed);
        } else {
          setRecoveryBackup(null);
        }
      } else {
        setRecoveryBackup(null);
      }
    } catch {
      setRecoveryBackup(null);
    }
  }, [storyId, chapter.id, chapter.title, chapter.contentMarkdown, chapter.authorNote, chapter.order, chapter.status]);

  const commitContentChange = (next: string, pushHistory = true) => {
    dirtyRef.current = true;
    setContent(next);
    setSaveState('idle');
    if (pushHistory) {
      setHistory((prev) => [...prev.slice(0, histIdx + 1).slice(-29), next]);
      setHistIdx((prev) => Math.min(prev + 1, 29));
    }
    try {
      localStorage.setItem(
        getBackupKey(storyId, chapter.id),
        JSON.stringify({ title, content: next, savedAt: Date.now() })
      );
    } catch {
      // Ignore storage quota issues
    }
  };

  const persist = useCallback(
    async (statusOverride?: ChapterStatus, msg?: string) => {
      const nextStatus = statusOverride ?? status;
      setSaveState('saving');
      try {
        if (typeof navigator !== 'undefined' && navigator.onLine === false) {
          throw new Error('offline');
        }
        await onSave(
          {
            title: title.trim() || 'Untitled chapter',
            contentMarkdown: content,
            authorNote: note,
            order,
            status: nextStatus,
          },
          msg
        );
        setStatus(nextStatus);
        dirtyRef.current = false;
        setSaveState('saved');
        await deleteOfflineDraft(storyId, chapter.id).catch(() => {});
        try {
          localStorage.removeItem(getBackupKey(storyId, chapter.id));
          setRecoveryBackup(null);
        } catch {
          // ignore
        }
      } catch {
        // Preserve draft safely in IndexedDB and enqueue for retry — zero silent loss
        const draftTitle = title.trim() || 'Untitled chapter';
        const baseUpdatedAtMs = chapter.updatedAt?.toMillis ? chapter.updatedAt.toMillis() : 0;
        await saveOfflineDraft({
          key: `${storyId}::${chapter.id}`,
          storyId,
          chapterId: chapter.id,
          title: draftTitle,
          contentMarkdown: content,
          authorNote: note,
          order,
          status: nextStatus,
          baseUpdatedAtMs,
          savedAt: Date.now(),
          dirty: true,
        }).catch(() => {});
        await enqueueSyncOperation({
          type: 'draft_save',
          idempotencyKey: buildIdempotencyKey('draft_save', `${storyId}_${chapter.id}`),
          label: `Draft: ${draftTitle}`,
          payload: {
            storyId,
            chapterId: chapter.id,
            title: draftTitle,
            contentMarkdown: content,
            authorNote: note,
            order,
            status: nextStatus,
            baseUpdatedAtMs,
          },
        }).catch(() => {});
        setSaveState('offline');
      }
    },
    [onSave, title, content, note, order, status, storyId, chapter.id, chapter.updatedAt]
  );

  // Debounced autosave (>= 2.2s idle)
  useEffect(() => {
    if (!dirtyRef.current) return;
    if (autoSaveTimer.current) window.clearTimeout(autoSaveTimer.current);
    autoSaveTimer.current = window.setTimeout(() => {
      persist();
    }, 2200);
    return () => {
      if (autoSaveTimer.current) window.clearTimeout(autoSaveTimer.current);
    };
  }, [title, content, note, order, persist]);

  const wrapSelection = (before: string, after: string, fallback = 'text') => {
    const el = textareaRef.current;
    if (!el) return;
    const start = el.selectionStart;
    const end = el.selectionEnd;
    const selected = content.slice(start, end) || fallback;
    const next = `${content.slice(0, start)}${before}${selected}${after}${content.slice(end)}`;
    commitContentChange(next);
    window.requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(start + before.length, start + before.length + selected.length);
    });
  };

  const insertBlock = (snippet: string) => {
    const el = textareaRef.current;
    const start = el ? el.selectionStart : content.length;
    const next = `${content.slice(0, start)}${snippet}${content.slice(start)}`;
    commitContentChange(next);
  };

  const handleUndo = () => {
    if (histIdx <= 0) return;
    const nextIdx = histIdx - 1;
    setHistIdx(nextIdx);
    setContent(history[nextIdx]);
    dirtyRef.current = true;
  };

  const handleRedo = () => {
    if (histIdx >= history.length - 1) return;
    const nextIdx = histIdx + 1;
    setHistIdx(nextIdx);
    setContent(history[nextIdx]);
    dirtyRef.current = true;
  };

  const openVersions = async () => {
    setVersionsOpen(true);
    setLoadingVersions(true);
    try {
      const list = await listChapterVersions(storyId, chapter.id);
      setVersions(list);
    } catch (err) {
      notify(getFriendlyErrorMessage(err), 'error');
    } finally {
      setLoadingVersions(false);
    }
  };

  const handleCreateSnapshot = async () => {
    try {
      const snap = await saveChapterVersion({
        storyId,
        chapterId: chapter.id,
        authorId,
        title,
        contentMarkdown: content,
        label: versionLabel.trim() || 'Manual snapshot',
      });
      setVersions((prev) => [snap, ...prev]);
      setVersionLabel('');
      notify('Snapshot saved to version history.', 'success');
    } catch (err) {
      notify(getFriendlyErrorMessage(err), 'error');
    }
  };

  const handleRestoreVersion = (ver: ChapterVersion) => {
    setTitle(ver.title);
    commitContentChange(ver.contentMarkdown);
    setVersionsOpen(false);
    notify(`Restored snapshot "${ver.label}".`, 'info');
  };

  const handleDeleteVersion = async (verId: string) => {
    try {
      await deleteChapterVersion(storyId, chapter.id, verId);
      setVersions((prev) => prev.filter((v) => v.id !== verId));
    } catch (err) {
      notify(getFriendlyErrorMessage(err), 'error');
    }
  };

  const liveWords = countWords(content);
  const liveChars = content.length;
  const liveMins = estimateReadMinutes(liveWords);

  const alignClass =
    align === 'center' ? 'text-center' : align === 'right' ? 'text-right' : 'text-left';

  return (
    <div
      className={
        focusMode
          ? 'fixed inset-0 z-50 overflow-y-auto bg-[var(--vellum-bg)] p-4 sm:p-10'
          : ''
      }
    >
      <div
        className={`vellum-surface vellum-radius-md space-y-4 p-4 sm:p-6 ${
          focusMode ? 'mx-auto max-w-3xl shadow-2xl' : ''
        }`}
      >
        {/* Top Action Strip */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b vellum-divider pb-3">
          <div className="flex flex-wrap items-center gap-2.5 text-xs vellum-muted vellum-tabular">
            <span>{liveWords.toLocaleString()} {t('common.words')}</span>
            <span>·</span>
            <span>{liveChars.toLocaleString()} chars</span>
            <span>·</span>
            <span>{t('common.minRead', { count: liveMins })}</span>
            <span>·</span>
            <span className="inline-flex items-center gap-1">
              {saveState === 'saving' && t('studio.editorAutosaveSaving')}
              {saveState === 'saved' && (
                <>
                  <Check className="h-3 w-3 text-emerald-500" /> {t('studio.editorAutosaveSaved')}
                </>
              )}
              {saveState === 'offline' && (
                <span className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-300">
                  <CloudOff className="h-3 w-3" /> {t('studio.editorAutosaveError')}
                </span>
              )}
              {saveState === 'idle' && (status === 'published' ? t('studio.editorPublished') : t('studio.editorDraft'))}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <Button variant="ghost" size="sm" onClick={openVersions} title={t('studio.editorVersionHistory')}>
              <History className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{t('studio.editorVersionHistory')}</span>
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setPreviewMode((v) => !v)}
              title={t('studio.editorPreviewToggle')}
            >
              <Eye className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{previewMode ? t('studio.editorWriteToggle') : t('studio.editorPreviewToggle')}</span>
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setFocusMode((v) => !v)}
              aria-label={focusMode ? t('studio.editorFocusExit') : t('studio.editorFocusEnter')}
            >
              {focusMode ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
            </Button>
            <Button variant="outline" size="sm" onClick={() => persist()}>
              <Save className="h-3.5 w-3.5" />
              {t('common.save')}
            </Button>
            {status === 'draft' ? (
              <Button
                variant="primary"
                size="sm"
                onClick={() => persist('published', t('studio.editorPublished'))}
              >
                {t('studio.publish')}
              </Button>
            ) : (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => persist('draft', t('studio.editorDraft'))}
              >
                {t('studio.unpublish')}
              </Button>
            )}
          </div>
        </div>

        {/* Local crash recovery banner */}
        {recoveryBackup && (
          <div className="vellum-radius-sm flex flex-wrap items-center justify-between gap-2 border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs">
            <span>
              {t('studio.editorRecoverDraft')} ({countWords(recoveryBackup.content)} {t('common.words')})
            </span>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setTitle(recoveryBackup.title);
                  commitContentChange(recoveryBackup.content);
                  setRecoveryBackup(null);
                  notify(t('common.saved'), 'success');
                }}
              >
                <RotateCcw className="h-3 w-3" />
                {t('studio.editorRestoreVersion')}
              </Button>
              <button
                type="button"
                onClick={() => {
                  localStorage.removeItem(getBackupKey(storyId, chapter.id));
                  setRecoveryBackup(null);
                }}
                className="vellum-muted underline cursor-pointer"
              >
                {t('studio.editorDiscardDraft')}
              </button>
            </div>
          </div>
        )}

        {/* Title & Order */}
        <div className="flex items-center gap-3">
          <input
            type="number"
            min={1}
            max={5000}
            aria-label="Chapter number"
            value={order}
            onChange={(e) => {
              dirtyRef.current = true;
              setOrder(Math.max(1, Number(e.target.value) || 1));
            }}
            className="vellum-surface vellum-radius-sm w-16 px-2.5 py-2 text-center font-mono text-sm vellum-tabular outline-none"
          />
          <input
            type="text"
            maxLength={120}
            value={title}
            onChange={(e) => {
              dirtyRef.current = true;
              setTitle(e.target.value);
            }}
            placeholder={t('studio.editorTitlePlaceholder')}
            className="font-display-serif flex-1 bg-transparent text-2xl font-medium outline-none placeholder:text-[var(--vellum-ink-soft)]"
          />
        </div>

        {/* Formatting Toolbar */}
        {!previewMode && (
          <div className="flex flex-wrap items-center gap-1 border-y vellum-divider py-1.5">
            <button
              type="button"
              onClick={handleUndo}
              disabled={histIdx <= 0}
              aria-label="Undo"
              className="vellum-radius-sm p-1.5 vellum-muted hover:bg-black/5 disabled:opacity-30 dark:hover:bg-white/10 cursor-pointer"
            >
              <Undo2 className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={handleRedo}
              disabled={histIdx >= history.length - 1}
              aria-label="Redo"
              className="vellum-radius-sm p-1.5 vellum-muted hover:bg-black/5 disabled:opacity-30 dark:hover:bg-white/10 cursor-pointer"
            >
              <Redo2 className="h-3.5 w-3.5" />
            </button>
            <span className="mx-1 h-4 w-px bg-[var(--vellum-border)]" />
            <button
              type="button"
              onClick={() => insertBlock('\n\n## ')}
              aria-label="Heading"
              title="Heading"
              className="vellum-radius-sm p-1.5 vellum-muted hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
            >
              <Heading2 className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => wrapSelection('**', '**', 'bold text')}
              aria-label="Bold"
              title="Bold"
              className="vellum-radius-sm p-1.5 vellum-muted hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
            >
              <Bold className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => wrapSelection('*', '*', 'italic text')}
              aria-label="Italic"
              title="Italic"
              className="vellum-radius-sm p-1.5 vellum-muted hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
            >
              <Italic className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => wrapSelection('__', '__', 'underlined text')}
              aria-label="Underline"
              title="Underline"
              className="vellum-radius-sm p-1.5 vellum-muted hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
            >
              <Underline className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => insertBlock('\n\n> ')}
              aria-label="Blockquote"
              title="Quote"
              className="vellum-radius-sm p-1.5 vellum-muted hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
            >
              <Quote className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => insertBlock('\n\n* * *\n\n')}
              aria-label="Scene break"
              title="Scene break"
              className="vellum-radius-sm p-1.5 vellum-muted hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
            >
              <Minus className="h-3.5 w-3.5" />
            </button>
            <span className="mx-1 h-4 w-px bg-[var(--vellum-border)]" />
            {(['left', 'center', 'right'] as const).map((a) => (
              <button
                key={a}
                type="button"
                aria-label={`Align ${a}`}
                onClick={() => setAlign(a)}
                className={`vellum-radius-sm p-1.5 cursor-pointer ${
                  align === a ? 'vellum-accent-soft' : 'vellum-muted hover:bg-black/5 dark:hover:bg-white/10'
                }`}
              >
                {a === 'left' && <AlignLeft className="h-3.5 w-3.5" />}
                {a === 'center' && <AlignCenter className="h-3.5 w-3.5" />}
                {a === 'right' && <AlignRight className="h-3.5 w-3.5" />}
              </button>
            ))}
          </div>
        )}

        {/* Composer or Preview */}
        {previewMode ? (
          <div className={`font-serif space-y-5 py-4 text-base leading-[1.85] ${alignClass}`}>
            {splitParagraphs(content).length === 0 ? (
              <p className="vellum-muted font-sans text-sm">Nothing to preview yet.</p>
            ) : (
              splitParagraphs(content).map((p, idx) => {
                if (p.trim() === '* * *') {
                  return (
                    <div key={idx} className="vellum-soft py-2 text-center tracking-[0.6em]">
                      · · ·
                    </div>
                  );
                }
                if (p.startsWith('## ')) {
                  return (
                    <h2 key={idx} className="font-display-serif text-xl font-medium">
                      {p.slice(3)}
                    </h2>
                  );
                }
                if (p.startsWith('> ')) {
                  return (
                    <blockquote key={idx} className="vellum-glass-subtle vellum-radius-sm px-4 py-3 italic opacity-90">
                      {p.slice(2)}
                    </blockquote>
                  );
                }
                return <p key={idx}>{p}</p>;
              })
            )}
          </div>
        ) : (
          <textarea
            ref={textareaRef}
            rows={focusMode ? 24 : 18}
            maxLength={120000}
            value={content}
            onChange={(e) => commitContentChange(e.target.value)}
            placeholder={t('studio.editorContentPlaceholder')}
            className={`font-serif w-full resize-y bg-transparent text-base leading-[1.85] outline-none placeholder:font-sans placeholder:text-sm placeholder:text-[var(--vellum-ink-soft)] ${alignClass}`}
          />
        )}

        {/* Author Note */}
        <div className="space-y-1.5 border-t vellum-divider pt-3">
          <label htmlFor="rich-author-note" className="text-xs font-medium vellum-muted">
            {t('studio.editorAuthorNote')}
          </label>
          <textarea
            id="rich-author-note"
            rows={2}
            maxLength={1000}
            value={note}
            onChange={(e) => {
              dirtyRef.current = true;
              setNote(e.target.value);
            }}
            placeholder={t('studio.editorAuthorNotePlaceholder')}
            className="vellum-surface vellum-radius-sm w-full resize-none p-2.5 text-xs outline-none"
          />
        </div>
      </div>

      {/* Version History Modal */}
      <Modal
        open={versionsOpen}
        onClose={() => setVersionsOpen(false)}
        title={t('studio.editorVersionHistory')}
        maxWidthClass="max-w-lg"
      >
        <div className="space-y-4">
          <div className="flex gap-2">
            <input
              type="text"
              maxLength={80}
              value={versionLabel}
              onChange={(e) => setVersionLabel(e.target.value)}
              placeholder={t('studio.editorVersionHistory')}
              className="vellum-surface vellum-radius-sm h-9 flex-1 px-3 text-xs outline-none"
            />
            <Button variant="primary" size="sm" onClick={handleCreateSnapshot}>
              {t('studio.editorSaveVersion')}
            </Button>
          </div>

          {loadingVersions ? (
            <div className="vellum-skeleton vellum-radius-sm h-24" />
          ) : versions.length === 0 ? (
            <p className="vellum-muted py-6 text-center text-xs">{t('studio.editorNoVersions')}</p>
          ) : (
            <div className="max-h-72 space-y-2 overflow-y-auto">
              {versions.map((ver) => (
                <div
                  key={ver.id}
                  className="vellum-surface vellum-radius-sm flex items-center justify-between gap-3 p-3"
                >
                  <div className="min-w-0">
                    <div className="truncate text-sm font-medium">{ver.label}</div>
                    <div className="vellum-soft text-[11px] vellum-tabular">
                      {ver.wordCount.toLocaleString()} {t('common.words')} · {formatRelativeDate(ver.createdAt)}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Button variant="outline" size="sm" onClick={() => handleRestoreVersion(ver)}>
                      {t('studio.editorRestoreVersion')}
                    </Button>
                    <button
                      type="button"
                      aria-label={t('common.delete')}
                      onClick={() => handleDeleteVersion(ver.id)}
                      className="vellum-soft p-1.5 hover:text-rose-500 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </Modal>
    </div>
  );
}
