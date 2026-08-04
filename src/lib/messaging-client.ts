import type {
  ListMessagesQuery,
  ListThreadsQuery,
  MessageListResult,
  SendMessageInput,
  SendMessageResult,
  ThreadDetailView,
  ThreadListResult,
  ThreadUnreadCountResult,
  ThreadView,
} from '../shared/dto/messaging';
import { apiRequest } from './api';

// =============================================================================
// Messaging client SDK (Sprint 6).
// -----------------------------------------------------------------------------
// Same surface for talents and producers — the API filters by participant
// server-side. Errors map to ApiError.code:
//   THREAD_CLOSED        (409) — append to closed thread
//   MESSAGE_BLOCKED      (422) — reserved for a future block-vs-sanitize
//   NOT_FOUND            (404) — caller is not a thread participant
// =============================================================================

export function listThreads(
  query: ListThreadsQuery = { limit: 20 },
): Promise<ThreadListResult> {
  const search = new URLSearchParams();
  if (query.state) search.set('state', query.state);
  if (query.status) search.set('status', query.status);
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

export function sendThreadMessage(
  threadId: string,
  input: SendMessageInput,
): Promise<SendMessageResult> {
  return apiRequest<SendMessageResult>(
    `/threads/${encodeURIComponent(threadId)}/messages`,
    { method: 'POST', body: input },
  );
}

export function markThreadRead(threadId: string): Promise<ThreadView> {
  return apiRequest<ThreadView>(
    `/threads/${encodeURIComponent(threadId)}/read`,
    { method: 'POST', body: {} },
  );
}
