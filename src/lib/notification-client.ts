import type {
  ListNotificationsQuery,
  NotificationListResult,
  NotificationSettings,
  NotificationView,
  UnreadCountResult,
} from '../shared/dto/notification';
import { apiRequest } from './api';

// =============================================================================
// Notification client SDK (Sprint 5).
// -----------------------------------------------------------------------------
// Universal: same surface for both talent + producer. The mobile bell icon
// reads `unreadCount` from the list response (or the dedicated micro-
// endpoint /unread-count for cheap polls), then the screen renders the
// merged feed sorted newest-first.
// =============================================================================

export function listNotifications(
  query: ListNotificationsQuery = { limit: 20 },
): Promise<NotificationListResult> {
  const search = new URLSearchParams();
  if (query.unread === true) search.set('unread', 'true');
  if (query.cursor) search.set('cursor', query.cursor);
  search.set('limit', String(query.limit));
  return apiRequest<NotificationListResult>(
    `/notifications/me?${search.toString()}`,
    { method: 'GET' },
  );
}

export function getUnreadNotificationCount(): Promise<UnreadCountResult> {
  return apiRequest<UnreadCountResult>('/notifications/me/unread-count', {
    method: 'GET',
  });
}

export function markNotificationAsRead(id: string): Promise<NotificationView> {
  return apiRequest<NotificationView>(
    `/notifications/${encodeURIComponent(id)}/read`,
    { method: 'POST', body: {} },
  );
}

export function markAllNotificationsAsRead(): Promise<{ updatedCount: number }> {
  return apiRequest<{ updatedCount: number }>(
    '/notifications/me/read-all',
    { method: 'POST', body: {} },
  );
}

/**
 * The account's push switch (contract B8). A server without it answers
 * 404, JSON or not (see nonJsonErrorAsApiError), and Settings keeps the
 * device line.
 */
export function getNotificationSettings(): Promise<NotificationSettings> {
  return apiRequest<NotificationSettings>('/me/notification-settings', {
    method: 'GET',
    nonJsonErrorAsApiError: true,
  });
}

export function updateNotificationSettings(input: NotificationSettings): Promise<NotificationSettings> {
  return apiRequest<NotificationSettings>('/me/notification-settings', { method: 'PATCH', body: input });
}
