import { auth } from '../config/firebase';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) ?? [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error:', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export function getFriendlyErrorMessage(error: unknown): string {
  const raw = error instanceof Error ? error.message : String(error);
  try {
    const parsed = JSON.parse(raw) as Partial<FirestoreErrorInfo>;
    const msg = parsed.error ?? raw;
    if (/quota exceeded/i.test(msg)) {
      return 'Daily database quota has been reached. Quota resets daily at midnight Pacific.';
    }
    if (/permission|insufficient/i.test(msg)) {
      return 'You do not have permission to perform this action. Please sign in with a verified account.';
    }
    if (/network|offline|unavailable/i.test(msg)) {
      return 'Network unavailable. Please check your connection and try again.';
    }
    return msg;
  } catch {
    if (/quota exceeded/i.test(raw)) {
      return 'Daily database quota has been reached. Quota resets daily at midnight Pacific.';
    }
    if (/permission|insufficient/i.test(raw)) {
      return 'You do not have permission to perform this action.';
    }
    if (/popup-closed-by-user/i.test(raw)) {
      return 'Sign-in window was closed before completing authentication.';
    }
    if (/unauthorized-domain/i.test(raw)) {
      return 'This domain is not yet authorized in Firebase Authentication settings.';
    }
    return raw || 'An unexpected error occurred.';
  }
}
