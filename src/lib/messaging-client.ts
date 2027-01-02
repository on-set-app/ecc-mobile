import type {
  EditMessageInput,
  ListMessagesQuery,
  ListThreadsQuery,
  MarkAllThreadsReadResult,
  MessageListResult,
  MessageView,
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
// Editing and deleting one's own message (server #84):
//   MESSAGE_NOT_FOUND          (404) — not in this thread
//   MESSAGE_NOT_YOURS          (403) — someone else's message
//   MESSAGE_EDIT_WINDOW_CLOSED (409) — params.reason EXPIRED | MODERATED
//   MESSAGE_DELETED            (409) — an edit of a deleted message
// A server without the routes answers 404 / 405 with no such code
// (src/lib/message-edit.ts, isEditRouteMissing).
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
  if (query.changedSince) search.set('changedSince', query.changedSince);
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

/** The most changed messages one refresh asks for. */
export const CHANGED_MESSAGES_LIMIT = 100;

/** The messages edited or deleted after `since` (an ISO time from the server). */
export function listChangedMessages(threadId: string, since: string): Promise<MessageListResult> {
  return listThreadMessages(threadId, { changedSince: since, limit: CHANGED_MESSAGES_LIMIT });
}

function messagePath(threadId: string, messageId: string): string {
  return `/threads/${encodeURIComponent(threadId)}/messages/${encodeURIComponent(messageId)}`;
}

/**
 * New text for the caller's own message, inside the edit window. Answers
 * the edited MessageView. A proxy's non-JSON 404 / 405 (no route yet) is an
 * ApiError with that status, so the screen can tell it apart.
 */
export function editThreadMessage(
  threadId: string,
  messageId: string,
  input: EditMessageInput,
): Promise<MessageView> {
  return apiRequest<MessageView>(messagePath(threadId, messageId), {
    method: 'PATCH',
    body: { body: input.body },
    nonJsonErrorAsApiError: true,
  });
}

/** Delete the caller's own message (no time limit; a repeat answers the same). */
export function deleteThreadMessage(threadId: string, messageId: string): Promise<MessageView> {
  return apiRequest<MessageView>(messagePath(threadId, messageId), {
    method: 'DELETE',
    nonJsonErrorAsApiError: true,
  });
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
