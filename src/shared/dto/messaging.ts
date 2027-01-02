import { z } from 'zod';

import {
  ApplicationStatusValues,
  ConversationStatusValues,
  LeakageKindValues,
  MessageKindValues,
  MessageSideValues,
  ThreadStateValues,
  ShootModeValues,
} from '../enums';

import { BookingView } from './booking';

// =============================================================================
// Messaging DTOs — Sprint 6.
// -----------------------------------------------------------------------------
// Per-application threading. Talent + producer share the same wire
// surface — the API filters by participant role server-side. System
// messages are read-only narrations of booking events that render
// inline with user messages.
// =============================================================================

// ---------------------------------------------------------------------------
// Write inputs
// ---------------------------------------------------------------------------

/**
 * `POST /v1/threads/:id/messages` — append a user message to an open
 * thread. Body trimmed; max 2000 chars (long enough for a paragraph,
 * short enough to discourage email-style monologues that belong off
 * the platform).
 */
export const SendMessageInput = z.object({
  body: z.string().trim().min(1).max(2000),
  // UX B2: the USER message of this thread being replied to. Null or absent
  // = not a reply. A SYSTEM line or a message of another thread is refused
  // with 400 REPLY_TARGET_INVALID (see ReplyTargetRefusalReasonValues).
  replyToMessageId: z.string().min(1).max(64).nullable().optional(),
  // The sender's own id for this message, made when its bubble appears and
  // sent again on every retry. A repeat by the same sender in the same
  // thread answers 201 with the message already stored (no second
  // notification); the same id in another thread is 409 CONFLICT with
  // params.reason CLIENT_MESSAGE_ID_REUSED. 8–64 characters: letters,
  // digits, "-" and "_" (a UUID fits).
  clientMessageId: z
    .string()
    .trim()
    .min(8)
    .max(64)
    .regex(/^[A-Za-z0-9_-]+$/)
    .nullish(),
});
export type SendMessageInput = z.infer<typeof SendMessageInput>;

/**
 * `POST /v1/threads/:id/read` — mark the caller's side as caught up.
 * Sets talentLastReadAt or producerLastReadAt to NOW depending on
 * which side the actor is on.
 */
export const MarkThreadReadInput = z.object({}).strict();
export type MarkThreadReadInput = z.infer<typeof MarkThreadReadInput>;

// ---------------------------------------------------------------------------
// List queries
// ---------------------------------------------------------------------------

/** A query-string boolean: only the words `true` and `false`. */
const QueryBoolean = z.enum(['true', 'false']).transform((value) => value === 'true');

/** Longest inbox search the server accepts (after trimming). */
export const THREAD_SEARCH_MAX_LENGTH = 100;
/** The most threads one inbox page may ask for. */
export const THREAD_PAGE_LIMIT_MAX = 50;

export const ListThreadsQuery = z.object({
  // 'open' shows only threads where closedAt IS NULL; 'all' includes
  // closed threads (for paper-trail review). Default 'open' since the
  // closed bucket bloats over time.
  state: z.enum(['open', 'all']).optional(),
  // ON-SET Phase 2: filter the inbox by denormalized conversation status
  // (PENDING / CONFIRMED / ARCHIVED). Omitted = all statuses.
  status: z.enum(ConversationStatusValues).optional(),
  // UX B2 inbox filters, combinable with each other and with state/status.
  // unread=true: only threads with unreadCount > 0 for the caller.
  // pinned=true: only threads the caller pinned. false = no filter.
  unread: QueryBoolean.optional(),
  pinned: QueryBoolean.optional(),
  // Case-insensitive substring over the other side's name, the project and
  // role titles and the text of USER messages. Blank = no filter.
  q: z.string().trim().max(THREAD_SEARCH_MAX_LENGTH).optional(),
  // Opaque. The server reads a position out of it (pin time, lastMessageAt,
  // id); a malformed or foreign one is 400 VALIDATION_FAILED "Invalid
  // pagination cursor".
  cursor: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(THREAD_PAGE_LIMIT_MAX).default(20),
});
export type ListThreadsQuery = z.infer<typeof ListThreadsQuery>;

export const ListMessagesQuery = z.object({
  // Cursor pagination is "before this message id" — the thread screen
  // loads newest first then scrolls up to load older. Direction is
  // implicit: backwards in time.
  cursor: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
  // Edit and delete (server #84): only the messages edited or deleted after
  // this time, so an open chat can refresh the bubbles that changed. An
  // older server ignores it and answers the newest page.
  changedSince: z.string().datetime().optional(),
});
export type ListMessagesQuery = z.infer<typeof ListMessagesQuery>;

// ---------------------------------------------------------------------------
// Read views
// ---------------------------------------------------------------------------

/** Counterparty preview shown on the thread row + thread header. */
export const ThreadParticipantPreview = z.object({
  // Generic actor view — talent uses displayName, producer uses
  // companyName as displayName. Avatar is talent's photo or null for
  // producer (we don't carry producer logos yet).
  displayName: z.string(),
  avatarUrl: z.string().url().nullable(),
  // 'TALENT' | 'PRODUCER' — drives bubble alignment + per-side
  // accent colors on mobile.
  role: z.enum(['TALENT', 'PRODUCER']),
  verified: z.boolean(),
  // The counterparty's PROFILE id (talent or producer profile). Optional
  // until the server sends it; the talent's thread menu needs it to block
  // the producer, and hides Block without it.
  profileId: z.string().optional(),
  // B7, the producer's side only: the talent is a guardian-managed child's
  // profile, and the guardian (who reads and writes this thread) is named.
  // Optional: absent everywhere else.
  guardianManaged: z.boolean().optional(),
  guardianName: z.string().nullable().optional(),
});
export type ThreadParticipantPreview = z.infer<typeof ThreadParticipantPreview>;

/** Role + project context that anchors the thread header. */
export const ThreadContextPreview = z.object({
  applicationId: z.string(),
  roleId: z.string(),
  roleTitle: z.string(),
  projectId: z.string(),
  projectTitle: z.string(),
  // ON-SET Phase 2: shoot window + city for the thread's context strip.
  // All nullable — projects may not have dates/city set yet.
  shootStart: z.string().datetime().nullable(),
  shootEnd: z.string().datetime().nullable(),
  // Production round 1 — DAYS: the shoot is exactly shootDays (YYYY-MM-DD);
  // RANGE: every day in shootStart..shootEnd, shootDays [].
  shootMode: z.enum(ShootModeValues),
  shootDays: z.array(z.string()),
  projectCity: z.string().nullable(),
});
export type ThreadContextPreview = z.infer<typeof ThreadContextPreview>;

export const ThreadView = z.object({
  id: z.string(),
  state: z.enum(ThreadStateValues),
  // ON-SET Phase 2: denormalized inbox status maintained server-side on
  // booking/application transitions. Drives the inbox status Tag + the
  // archived lock bar on the thread screen.
  conversationStatus: z.enum(ConversationStatusValues),
  closedAt: z.string().datetime().nullable(),
  lastMessageAt: z.string().datetime(),
  // Unread count for the *requesting* user (computed server-side from
  // the messages.createdAt > {side}LastReadAt comparison).
  unreadCount: z.number().int().min(0),
  // Last message excerpt — single-row inbox preview, kept short. SYSTEM
  // messages render with a slightly different style on mobile so
  // `lastMessageKind` lets the inbox tag the row.
  lastMessageBody: z.string().nullable(),
  lastMessageKind: z.enum(MessageKindValues).nullable(),
  // Bookings and messages phase: who wrote the last message, as on
  // MessageView (`fromId`, `fromSide`). The inbox says "You · " when the
  // side is the reader's own (a project team writes on the PRODUCER side).
  // Both null for a SYSTEM line, an empty thread or a deleted sender.
  // Optional only for older servers.
  lastMessageFromId: z.string().nullable().optional(),
  lastMessageFromSide: z.enum(['TALENT', 'PRODUCER']).nullable().optional(),
  // The OTHER side of the thread, from the requesting user's POV.
  // Producer requesting → talent shape. Talent requesting → producer
  // shape. Inbox rows show the counterparty's avatar + name.
  counterparty: ThreadParticipantPreview,
  context: ThreadContextPreview,
  // Simplification step 2: true when the viewing TALENT's block closed this
  // thread. Never sent to the producer (they only see a closed thread).
  // Optional so an older backend still parses.
  closedByBlock: z.boolean().optional().default(false),
  // UX B2: the CALLER's pin (the other side's pin is never shown) and when
  // it was set. Pinned threads lead the inbox, newest pin first. Optional
  // so an older backend still parses; the B2 server always sends both.
  pinned: z.boolean().optional(),
  pinnedAt: z.string().datetime().nullable().optional(),
});
export type ThreadView = z.infer<typeof ThreadView>;

/**
 * `GET /v1/threads/:id` — thread header + the state the thread screen
 * needs to render inline booking actions without extra round-trips:
 * the application's lifecycle status (drives the "Send booking offer"
 * affordance) and the application's LATEST booking (drives the offer
 * card). Inbox rows intentionally do NOT carry this — one join per
 * inbox row is a cost we refuse (see plan Global Constraints).
 */
export const ThreadDetailView = ThreadView.extend({
  applicationStatus: z.enum(ApplicationStatusValues),
  booking: BookingView.nullable(),
});
export type ThreadDetailView = z.infer<typeof ThreadDetailView>;

export const ThreadListResult = z.object({
  items: z.array(ThreadView),
  // Cumulative unread count across ALL the user's open threads — drives
  // the messages-tab badge dot. Always reflects the canonical total
  // regardless of pagination.
  totalUnreadCount: z.number().int().min(0),
  nextCursor: z.string().nullable(),
});
export type ThreadListResult = z.infer<typeof ThreadListResult>;

/**
 * UX B2: the message a reply answers, as the reader sees it now. `excerpt`
 * is its current text, whitespace collapsed, cut at 100 code points with
 * "…" as the 100th. `kind` is always USER today (SYSTEM lines cannot be
 * replied to).
 */
export const MessageQuoteSchema = z.object({
  id: z.string(),
  kind: z.enum(MessageKindValues),
  // Sender user id; null if the account row is gone.
  fromId: z.string().nullable(),
  fromSide: z.enum(['TALENT', 'PRODUCER']).nullable(),
  excerpt: z.string(),
  // Edit and delete: the quoted message was deleted. The excerpt is then the
  // server's "deleted" line, never the original; the app shows its own.
  // Optional so an older backend still parses.
  deleted: z.boolean().optional(),
});
export type MessageQuote = z.infer<typeof MessageQuoteSchema>;

/**
 * Single message row. Sender preview is intentionally compact — the
 * thread already shows the counterparty in its header, so the bubble
 * itself only needs alignment + style cues.
 */
export const MessageView = z.object({
  id: z.string(),
  threadId: z.string(),
  kind: z.enum(MessageKindValues),
  body: z.string(),
  // For USER messages: the sender's user id (so mobile can right-align
  // own messages). NULL for SYSTEM messages.
  fromId: z.string().nullable(),
  // For USER messages: caller-friendly sender label (talent display name
  // or producer company name). NULL for SYSTEM messages.
  fromDisplayName: z.string().nullable(),
  // Anti-leakage signal — the original body had a phone/email/URL
  // stripped or partially masked. Mobile renders a small footnote on
  // flagged bubbles so the SENDER knows their content was sanitized.
  // Recipient does not see the flag (it'd just call attention to the
  // missing content). SYSTEM messages are never flagged.
  flagged: z.boolean(),
  // For SYSTEM messages: the upstream domain event name, e.g.
  // 'booking.issued'. Mobile uses this to pick a SYSTEM bubble icon.
  systemEventType: z.string().nullable(),
  // For booking-narration SYSTEM messages: the referenced booking id.
  // Mobile renders the interactive offer card when this matches the
  // thread's embedded booking. NULL otherwise.
  bookingId: z.string().nullable(),
  createdAt: z.string().datetime(),
  // UX B2: the quoted message when this one is a reply, null otherwise.
  // Optional so an older backend still parses.
  replyTo: MessageQuoteSchema.nullable().optional(),
  // UX phase B6 (project team). The side that wrote the message (null on
  // SYSTEM lines): a teammate's message sits on the viewer's side even
  // though its fromId is not the viewer's. Absent on an older server.
  fromSide: z.enum(MessageSideValues).nullable().optional(),
  // On a person's message written from the producer side: the writer's own
  // producer profile id (a teammate's, not always the project's). Null
  // otherwise.
  fromProducerId: z.string().nullable().optional(),
  // The clientMessageId the sender sent with this message, on the reader's
  // own messages only (in the send's answer and in the list); null on
  // everyone else's and when none was sent. Absent on an older server.
  clientMessageId: z.string().nullable().optional(),
  // Edit and delete (server #84). All three optional so an older backend
  // still parses; an older backend sends none of them.
  // When the sender last edited the text; null when never edited.
  editedAt: z.string().datetime().nullable().optional(),
  // When the sender deleted it. The body is then the server's "This message
  // was deleted" line in the reader's language (older apps show that);
  // newer apps show their own label. flagged false, replyTo null.
  deletedAt: z.string().datetime().nullable().optional(),
  // On the reader's own USER message while it can still be edited (sent
  // less than MESSAGE_EDIT_WINDOW_MINUTES ago, not deleted, not hidden by a
  // moderator); null otherwise.
  editableUntil: z.string().datetime().nullable().optional(),
});
export type MessageView = z.infer<typeof MessageView>;

/** How long after sending the sender may edit a message (the server's rule). */
export const MESSAGE_EDIT_WINDOW_MINUTES = 15;

/**
 * `PATCH /v1/threads/:threadId/messages/:messageId` — new text for the
 * caller's own USER message, inside the edit window. The same text rules as
 * sending. Answers the MessageView.
 */
export const EditMessageInputSchema = z.object({
  body: z.string().trim().min(1).max(2000),
});
export type EditMessageInput = z.infer<typeof EditMessageInputSchema>;

/** 404: the message is not in this thread (or the caller cannot see it). */
export const MESSAGE_NOT_FOUND = 'MESSAGE_NOT_FOUND';
/** 403: an edit or delete of someone else's message. */
export const MESSAGE_NOT_YOURS = 'MESSAGE_NOT_YOURS';
/** 409: an edit after the window, or of a message a moderator hid. */
export const MESSAGE_EDIT_WINDOW_CLOSED = 'MESSAGE_EDIT_WINDOW_CLOSED';
/** 409: an edit of a deleted message. */
export const MESSAGE_DELETED = 'MESSAGE_DELETED';

/** `params.reason` of MESSAGE_EDIT_WINDOW_CLOSED. */
export const EditWindowClosedReasonValues = ['EXPIRED', 'MODERATED'] as const;
export type EditWindowClosedReason = (typeof EditWindowClosedReasonValues)[number];

export const MessageListResult = z.object({
  items: z.array(MessageView),
  // Cursor for older messages (chronologically before items[items.length-1]).
  // NULL when no older messages remain.
  nextCursor: z.string().nullable(),
});
export type MessageListResult = z.infer<typeof MessageListResult>;

/**
 * Response shape for `POST /v1/threads/mark-all-read` (body none or `{}`):
 * every thread the caller can list, open and closed, is now read on the
 * caller's side.
 */
export const MarkAllThreadsReadResultSchema = z.object({
  // Threads that had something unread for the caller and are now read;
  // 0 when nothing was unread.
  count: z.number().int().min(0),
});
export type MarkAllThreadsReadResult = z.infer<typeof MarkAllThreadsReadResultSchema>;

// ---------------------------------------------------------------------------
// Reply refusals
// ---------------------------------------------------------------------------

/** 400 on send when `replyToMessageId` names something that can't be quoted. */
export const REPLY_TARGET_INVALID = 'REPLY_TARGET_INVALID';

/**
 * `params.reason` of REPLY_TARGET_INVALID: NOT_IN_THREAD (unknown id or
 * another thread's message, one answer for both) or SYSTEM_MESSAGE.
 */
export const ReplyTargetRefusalReasonValues = ['NOT_IN_THREAD', 'SYSTEM_MESSAGE'] as const;
export type ReplyTargetRefusalReason = (typeof ReplyTargetRefusalReasonValues)[number];

// ---------------------------------------------------------------------------
// Anti-leakage feedback
// ---------------------------------------------------------------------------

/**
 * Returned alongside the persisted message when the body was sanitized.
 * Mobile uses this to render a one-line caption beneath the sender's
 * own bubble: "We removed a phone number — share contact details after
 * the booking is accepted."
 */
export const SanitizationReport = z.object({
  detected: z.array(z.enum(LeakageKindValues)),
  // True when the message was BLOCKED outright (not just sanitized).
  // Sprint 6 default: never block, always sanitize + flag — but the
  // shape is here so a future moderation policy can switch behaviour
  // per-message-kind without a breaking change.
  blocked: z.boolean(),
});
export type SanitizationReport = z.infer<typeof SanitizationReport>;

/** Response shape for `POST /v1/threads/:id/messages`. */
export const SendMessageResult = z.object({
  message: MessageView,
  sanitization: SanitizationReport.nullable(),
});
export type SendMessageResult = z.infer<typeof SendMessageResult>;

// ---------------------------------------------------------------------------
// Unread count micro-endpoint
// ---------------------------------------------------------------------------

/**
 * `GET /v1/threads/me/unread-count` — fast path for the messages-tab
 * badge. Intentionally separate from `/notifications/me/unread-count`
 * because messaging unread count drives a different badge and we want
 * to keep the queries indexed independently.
 */
export const ThreadUnreadCountResult = z.object({
  totalUnreadCount: z.number().int().min(0),
});
export type ThreadUnreadCountResult = z.infer<typeof ThreadUnreadCountResult>;
