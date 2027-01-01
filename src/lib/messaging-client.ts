import type {
  ListMessagesQuery,
  ListThreadsQuery,
  MarkAllThreadsReadResult,
  MessageListResult,
  SendMessageInput,
  SendMessageResult,
  ThreadDetailView,
  ThreadListResult,
  ThreadUnreadCountResult,
  ThreadView,
} from '../shared/dto/messaging';
import { apiRequest } from './api';
import { thenBadgesChanged } from './badge-events';
import { threadSearchParam } from './inbox';

// =============================================================================
// Messaging client SDK (Sprint 6).
// -----------------------------------------------------------------------------
// Same surface for talents and producers — the API filters by participant
// server-side. Errors map to ApiError.code:
//   THREAD_CLOSED        (409) — append to closed thread
//   MESSAGE_BLOCKED      (422) — reserved for a future block-vs-sanitize
//   NOT_FOUND            (404) — caller is not a thread participant
//   REPLY_TARGET_INVALID (400) — the quoted message can't be replied to
// =============================================================================

export function listThreads(
  query: ListThreadsQuery = { limit: 20 },
): Promise<ThreadListResult> {
  const search = new URLSearchParams();
  if (query.state) search.set('state', query.state);
  if (query.status) search.set('status', query.status);
  // `false` means "no filter" on the server, so it is never sent.
  if (query.unread) search.set('unread', 'true');
  if (query.pinned) search.set('pinned', 'true');
  const q = threadSearchParam(query.q);
  if (q) search.set('q', q);
  // Opaque: passed back exactly as the server minted it.
  if (query.cursor) search.set('cursor', query.cursor);
  search.set('limit', String(query.limit));
  return apiRequest<ThreadListResult>(`/threads/me?${search.toString()}`, {
    method: 'GET',
  });
}

export function getThreadUnreadCount(): Promise<ThreadUnreadCountResult> {
  return apiRequest<ThreadUnreadCountResult>(
    '/threads/me/unread-count',
    { method: 'GET' },
  );
}

export function getThread(id: string): Promise<ThreadDetailView> {
  return apiRequest<ThreadDetailView>(`/threads/${encodeURIComponent(id)}`, {
    method: 'GET',
  });
}

export function listThreadMessages(
  threadId: string,
  query: ListMessagesQuery = { limit: 50 },
): Promise<MessageListResult> {
  const search = new URLSearchParams();
  if (query.cursor) search.set('cursor', query.cursor);
  search.set('limit', String(query.limit));
  return apiRequest<MessageListResult>(
    `/threads/${encodeURIComponent(threadId)}/messages?${search.toString()}`,
    { method: 'GET' },
  );
}

/** Send a message; with `replyToMessageId` it quotes that message. */
export function sendThreadMessage(
  threadId: string,
  input: SendMessageInput,
): Promise<SendMessageResult> {
  const body: SendMessageInput = {
    body: input.body,
    ...(input.replyToMessageId ? { replyToMessageId: input.replyToMessageId } : null),
    // Sent with every try of the same message (src/store/chat-sends.ts).
    ...(input.clientMessageId ? { clientMessageId: input.clientMessageId } : null),
  };
  return apiRequest<SendMessageResult>(
    `/threads/${encodeURIComponent(threadId)}/messages`,
    { method: 'POST', body },
  );
}

export function markThreadRead(threadId: string): Promise<ThreadView> {
  return thenBadgesChanged(
    apiRequest<ThreadView>(`/threads/${encodeURIComponent(threadId)}/read`, { method: 'POST', body: {} }),
  );
}

/**
 * Pin a thread for the caller's side only (the other side never sees it).
 * Idempotent: a repeat keeps the original pinnedAt. Answers the ThreadView.
 */
export function pinThread(threadId: string): Promise<ThreadView> {
  return apiRequest<ThreadView>(
    `/threads/${encodeURIComponent(threadId)}/pin`,
    { method: 'POST', body: {} },
  );
}

/** Unpin a thread for the caller's side. Idempotent; answers the ThreadView. */
export function unpinThread(threadId: string): Promise<ThreadView> {
  return apiRequest<ThreadView>(
    `/threads/${encodeURIComponent(threadId)}/pin`,
    { method: 'DELETE' },
  );
}

/** Mark every thread the caller can list as read; answers how many were unread. */
export function markAllThreadsRead(): Promise<MarkAllThreadsReadResult> {
  return thenBadgesChanged(
    apiRequest<MarkAllThreadsReadResult>('/threads/mark-all-read', {
      method: 'POST',
      body: {},
    }),
  );
}
