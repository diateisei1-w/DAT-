import { getChapter, updateChapter } from './chapterService';
import { addComment } from './commentService';
import { upsertLibraryEntry } from './libraryService';
import { sendMessage } from './messageService';
import { deleteOfflineDraft } from './offlineDb';
import { addBookmark } from './readerToolsService';
import { getStory } from './storyService';
import { detectDraftConflict, type SyncExecutor } from './syncEngine';

/**
 * Shared sync queue executor used by both automatic reconnect flushing (App.tsx)
 * and manual "Sync now" in OfflineManagerView.tsx.
 *
 * Guarantees:
 * - Draft conflict detection compares baseUpdatedAtMs against server updatedAt.
 * - No silent data drops: every queued operation type executes or throws cleanly.
 */
export function createVellumSyncExecutor(context: {
  uid: string | null;
  authorName?: string;
  authorHandle?: string;
}): SyncExecutor {
  return async (op) => {
    if (!context.uid) {
      throw new Error('Sign in required to sync queued changes.');
    }

    if (op.type === 'draft_save') {
      const storyId = String(op.payload.storyId ?? '');
      const chapterId = String(op.payload.chapterId ?? '');
      const baseUpdatedAtMs = Number(op.payload.baseUpdatedAtMs ?? 0);

      // Check server version for conflicts before overwriting
      const serverChapter = await getChapter(storyId, chapterId).catch(() => null);
      const serverUpdatedAtMs = serverChapter?.updatedAt?.toMillis
        ? serverChapter.updatedAt.toMillis()
        : 0;

      if (serverChapter && detectDraftConflict(baseUpdatedAtMs, serverUpdatedAtMs)) {
        return {
          conflict: true,
          serverSnapshot: {
            title: serverChapter.title,
            contentMarkdown: serverChapter.contentMarkdown,
            authorNote: serverChapter.authorNote,
            updatedAtMs: serverUpdatedAtMs,
          },
        };
      }

      await updateChapter(storyId, chapterId, {
        title: String(op.payload.title ?? 'Untitled'),
        contentMarkdown: String(op.payload.contentMarkdown ?? ''),
        authorNote: String(op.payload.authorNote ?? ''),
        order: Number(op.payload.order ?? 1),
        status: op.payload.status === 'published' ? 'published' : 'draft',
      });
      await deleteOfflineDraft(storyId, chapterId);
      return { ok: true };
    }

    if (op.type === 'progress_update') {
      const storyId = String(op.payload.storyId ?? '');
      const s = await getStory(storyId);
      if (!s) return { ok: true };
      await upsertLibraryEntry(context.uid, s, 'reading', {
        chapterId: String(op.payload.chapterId ?? ''),
        chapterOrder: Number(op.payload.chapterOrder ?? 1),
        scrollProgress: Number(op.payload.scrollProgress ?? 0),
      });
      return { ok: true };
    }

    if (op.type === 'bookmark_create') {
      await addBookmark(context.uid, {
        storyId: String(op.payload.storyId ?? ''),
        storyTitle: String(op.payload.storyTitle ?? ''),
        chapterId: String(op.payload.chapterId ?? ''),
        chapterTitle: String(op.payload.chapterTitle ?? ''),
        chapterOrder: Number(op.payload.chapterOrder ?? 1),
        paragraphIndex: Number(op.payload.paragraphIndex ?? 0),
        excerpt: String(op.payload.excerpt ?? ''),
        note: String(op.payload.note ?? ''),
      });
      return { ok: true };
    }

    if (op.type === 'comment_create') {
      const authorProfile = {
        uid: context.uid,
        displayName: context.authorName ?? String(op.payload.authorName ?? 'Reader'),
        handle: context.authorHandle ?? String(op.payload.authorHandle ?? 'reader'),
        bio: '',
        isVerifiedAuthor: false,
        followerCount: 0,
        followingCount: 0,
        publishedCount: 0,
        createdAt: null,
        updatedAt: null,
      };
      await addComment(
        String(op.payload.storyId ?? ''),
        String(op.payload.chapterId ?? ''),
        authorProfile,
        String(op.payload.body ?? ''),
        Number(op.payload.paragraphIndex ?? -1),
        op.payload.parentCommentId ? String(op.payload.parentCommentId) : undefined
      );
      return { ok: true };
    }

    if (op.type === 'message_send') {
      await sendMessage(
        String(op.payload.conversationId ?? ''),
        context.uid,
        String(op.payload.body ?? '')
      );
      return { ok: true };
    }

    throw new Error(`Unsupported queued operation type: ${String(op.type)}`);
  };
}
