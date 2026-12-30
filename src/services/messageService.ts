import {
  arrayRemove,
  arrayUnion,
  collection,
  doc,
  getDoc,
  limit,
  onSnapshot,
  or,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { db } from '../config/firebase';
import { handleFirestoreError, OperationType } from '../lib/firestoreErrors';
import { deterministicConversationId, makeId } from '../lib/textUtils';
import { messageSchema } from '../lib/validation';
import type { Conversation, MessageItem } from '../types/domain';

export function subscribeToConversations(
  uid: string,
  onChange: (items: Conversation[]) => void,
  onError: (err: Error) => void
): Unsubscribe {
  const q = query(
    collection(db, 'conversations'),
    or(where('participantA', '==', uid), where('participantB', '==', uid)),
    limit(50)
  );
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs
        .map((d) => d.data() as Conversation)
        .sort((a, b) => (b.lastMessageAt?.toMillis() ?? 0) - (a.lastMessageAt?.toMillis() ?? 0));
      onChange(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, 'conversations');
      } catch (wrapped) {
        onError(wrapped as Error);
      }
    }
  );
}

export function subscribeToMessages(
  conversationId: string,
  onChange: (items: MessageItem[]) => void,
  onError: (err: Error) => void
): Unsubscribe {
  const path = `conversations/${conversationId}/messages`;
  const q = query(collection(db, path), orderBy('createdAt', 'asc'), limit(120));
  return onSnapshot(
    q,
    (snap) => onChange(snap.docs.map((d) => d.data() as MessageItem)),
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped as Error);
      }
    }
  );
}

export async function startOrGetConversation(params: {
  currentUid: string;
  currentName: string;
  targetUid: string;
  targetName: string;
}): Promise<string> {
  const convId = deterministicConversationId(params.currentUid, params.targetUid);
  const convRef = doc(db, 'conversations', convId);

  try {
    const existing = await getDoc(convRef);
    if (existing.exists()) return convId;

    const [pA, pB] = [params.currentUid, params.targetUid].sort();
    const pAName = pA === params.currentUid ? params.currentName : params.targetName;
    const pBName = pB === params.currentUid ? params.currentName : params.targetName;

    const batch = writeBatch(db);
    batch.set(convRef, {
      id: convId,
      participantA: pA,
      participantB: pB,
      participantAName: pAName.slice(0, 60),
      participantBName: pBName.slice(0, 60),
      lastMessagePreview: '',
      lastMessageAt: serverTimestamp(),
      archivedBy: [],
      status: 'active',
      createdAt: serverTimestamp(),
    });
    batch.set(doc(db, 'conversations', convId, 'members', pA), {
      uid: pA,
      joinedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'conversations', convId, 'members', pB), {
      uid: pB,
      joinedAt: serverTimestamp(),
    });
    await batch.commit();
    return convId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `conversations/${convId}`);
  }
}

export async function sendMessage(
  conversationId: string,
  senderId: string,
  rawBody: string,
  replyTo?: { id: string; preview: string }
): Promise<void> {
  const parsed = messageSchema.parse({ body: rawBody });
  const msgId = makeId('msg');
  const convRef = doc(db, 'conversations', conversationId);
  const msgRef = doc(db, 'conversations', conversationId, 'messages', msgId);

  try {
    const batch = writeBatch(db);
    batch.set(msgRef, {
      id: msgId,
      conversationId,
      senderId,
      body: parsed.body,
      replyToId: replyTo?.id ?? '',
      replyToPreview: replyTo?.preview?.slice(0, 140) ?? '',
      deletedForAll: false,
      createdAt: serverTimestamp(),
    });
    batch.update(convRef, {
      lastMessagePreview: parsed.body.slice(0, 140),
      lastMessageAt: serverTimestamp(),
      typingUid: '',
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `conversations/${conversationId}/messages/${msgId}`);
  }
}

export async function deleteMessageForAll(conversationId: string, messageId: string): Promise<void> {
  const path = `conversations/${conversationId}/messages/${messageId}`;
  try {
    await updateDoc(doc(db, path), {
      body: 'This message was deleted by the sender.',
      deletedForAll: true,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function markConversationRead(conv: Conversation, uid: string): Promise<void> {
  const field = conv.participantA === uid ? 'lastReadByA' : 'lastReadByB';
  try {
    await updateDoc(doc(db, 'conversations', conv.id), {
      [field]: serverTimestamp(),
    });
  } catch {
    // Best-effort read receipt
  }
}

export async function setTypingStatus(convId: string, uid: string, typing: boolean): Promise<void> {
  try {
    await updateDoc(doc(db, 'conversations', convId), {
      typingUid: typing ? uid : '',
      typingAt: serverTimestamp(),
    });
  } catch {
    // Best-effort typing signal
  }
}

export async function toggleArchiveConversation(
  convId: string,
  uid: string,
  archived: boolean
): Promise<void> {
  try {
    await updateDoc(doc(db, 'conversations', convId), {
      archivedBy: archived ? arrayUnion(uid) : arrayRemove(uid),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `conversations/${convId}`);
  }
}

export async function updateConversationStatus(
  convId: string,
  status: 'active' | 'request' | 'declined'
): Promise<void> {
  try {
    await updateDoc(doc(db, 'conversations', convId), { status });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `conversations/${convId}`);
  }
}
