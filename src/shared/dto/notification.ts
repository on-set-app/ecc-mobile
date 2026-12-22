import { z } from 'zod';

import {
  NotificationPriorityValues,
  NotificationSubjectTypeValues,
  NotificationTypeValues,
} from '../enums';

// =============================================================================
// Notification DTOs — Sprint 5.
// -----------------------------------------------------------------------------
// In-app notification feed. Title/body are rendered server-side at write
// time using the recipient's locale (falls back to 'en'), so list reads
// are pure key-value lookups with no i18n round-trips.
//
// Push delivery via Expo is deferred to Sprint 6; this aggregate only
// covers persistence + listing + read tracking.
// =============================================================================

// ---------------------------------------------------------------------------
// Query
// ---------------------------------------------------------------------------

export const ListNotificationsQuery = z.object({
  // When `true`, returns only unread notifications. The mobile bell icon
  // calls this with `unread=true&limit=1` to populate the badge dot
  // without fetching the full list.
  unread: z.coerce.boolean().optional(),
  cursor: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});
export type ListNotificationsQuery = z.infer<typeof ListNotificationsQuery>;

// ---------------------------------------------------------------------------
// Read views
// ---------------------------------------------------------------------------

export const NotificationView = z.object({
  id: z.string(),
  // Tolerant: a type added on the server after this build (round 4 set 3
  // added TALENT_UNAVAILABLE) still parses. The row shows the server's
  // title and body and opens `actionRoute`, so no per-type code is needed.
  type: z.union([z.enum(NotificationTypeValues), z.string()]),
  title: z.string(),
  body: z.string(),
  subjectType: z.enum(NotificationSubjectTypeValues),
  subjectId: z.string(),
  // ON-SET Phase 8 — the tier this row was delivered at, decided server-side
  // at write time. The feed styles by it; it is the only place a user can see
  // that something arrived without a push. Pre-Phase-8 rows are STANDARD.
  priority: z.enum(NotificationPriorityValues),
  // Deep-link target. When null the mobile client falls back to the
  // canonical list (applications or bookings) for the subject type.
  actionRoute: z.string().nullable(),
  // ISO timestamp; null means the notification hasn't been read yet.
  // Mobile renders unread rows with the brand accent + dot.
  readAt: z.string().datetime().nullable(),
  createdAt: z.string().datetime(),
});
export type NotificationView = z.infer<typeof NotificationView>;

export const NotificationListResult = z.object({
  items: z.array(NotificationView),
  // Unread-count summary so the mobile bell badge reads from the same
  // round-trip as the list. When `unread=true` was passed, this still
  // reflects the user's TOTAL unread count, not the page size.
  unreadCount: z.number().int().min(0),
  nextCursor: z.string().nullable(),
});
export type NotificationListResult = z.infer<typeof NotificationListResult>;

// `GET /v1/notifications/unread-count` — micro-endpoint hit on app foreground
// to refresh the bell badge without paying for a full list read.
export const UnreadCountResult = z.object({
  unreadCount: z.number().int().min(0),
  // Round 4 (C1): the app-icon badge, what the user hasn't seen (unread bell
  // notifications + unread message threads, de-duplicated server-side).
  // Optional here only: a server older than round 4 doesn't send it, and
  // `src/lib/app-badge.ts` then falls back to `unreadCount`.
  badge: z.number().int().min(0).optional(),
});
export type UnreadCountResult = z.infer<typeof UnreadCountResult>;

// ---------------------------------------------------------------------------
// The account's push switch (contract B8)
// ---------------------------------------------------------------------------

// `GET /v1/me/notification-settings` and `PATCH` with the same shape. With
// push off the server sends no push of any kind to the account; bell rows,
// the unread count and the badge go on as before, and device tokens stay
// registered, so switching back on pushes again at once.
export const NotificationSettingsSchema = z.object({
  pushEnabled: z.boolean(),
});
export type NotificationSettings = z.infer<typeof NotificationSettingsSchema>;
