import { BookingStatuses, type BookingStatus, type ConversationStatus, type ThreadState } from '../shared/enums';

// =============================================================================
// Closed bookings and threads — simplification step 2 (blocking after a
// booking).
// -----------------------------------------------------------------------------
// Only a talent can block a producer. A block before the shoot ends cancels
// the accepted booking; a booking whose shoot is over stays, read only. While
// the block stands, no booking action works for either side (cancel,
// complete, accept, paid-on-time, rating, view profile): the server sends
// `closed: true` on the booking and refuses every action with 403
// BOOKING_CLOSED.
//
// What each side is told:
//   - the talent: "You blocked this producer", and "Cancelled because you
//     blocked this producer" on a booking the block cancelled
//     (`cancelReasonCode: "BLOCKED"`, sent to the talent only);
//   - the producer: only the neutral "This conversation is closed" or
//     "Booking cancelled". Nothing on the producer's side may depend on, or
//     hint at, the block.
//
// Every field is read defensively (`=== true`), so an older backend that
// sends none of them reads as "open", which is how it behaved before.
// =============================================================================

/** The 403 BOOKING_CLOSED refusal, re-exported so screens read every closed rule from here. */
export { isBookingClosedError } from './booking-error-codes';

export type ClosedViewer = 'TALENT' | 'PRODUCER';

/** The booking fields these rules read. */
export interface ClosableBooking {
  readonly status: BookingStatus;
  readonly closed?: boolean | null;
  readonly cancelReasonCode?: string | null;
}

/** The thread fields these rules read. */
export interface ClosableThread {
  readonly state: ThreadState;
  readonly closedAt: string | null;
  readonly conversationStatus: ConversationStatus;
  readonly closedByBlock?: boolean | null;
}

export const BOOKING_CANCEL_REASON_CODES = {
  /** The talent's block cancelled it. Sent to the talent only. */
  Blocked: 'BLOCKED',
} as const;

export const BOOKING_CLOSED_COPY_KEYS = {
  talentCancelledByBlock: 'bookings.closed.cancelledByBlock',
  producerCancelled: 'bookings.closed.cancelled',
  talentNote: 'bookings.closed.talentNote',
  producerNote: 'bookings.closed.producerNote',
  /** 403 BOOKING_CLOSED on any action, both sides (api-error-copy.ts). */
  refused: 'bookings.errors.closed',
} as const;

export const THREAD_LOCK_COPY_KEYS = {
  youBlocked: 'messaging.lock.youBlocked',
  closed: 'messaging.lock.closed',
  archived: 'messaging.archivedBar',
} as const;

/** True while a block stands between the two sides: every action is hidden. */
export function isBookingClosed(booking: ClosableBooking | null | undefined): boolean {
  return booking?.closed === true;
}

/** The talent's own block cancelled this booking. Never true for a producer. */
export function cancelledByViewerBlock(booking: ClosableBooking, viewer: ClosedViewer): boolean {
  return (
    viewer === 'TALENT' &&
    booking.status === BookingStatuses.CANCELLED &&
    booking.cancelReasonCode === BOOKING_CANCEL_REASON_CODES.Blocked
  );
}

/**
 * The booking screen's one-sentence headline. The talent's block-cancelled
 * booking says why; a producer's cancelled booking that is closed did not
 * come from them, so it reads neutrally rather than "You cancelled this
 * booking" (and never mentions the block).
 *
 * After an unblock, the producer's neutral line depends on the backend
 * keeping `closed: true` on a booking the block cancelled. If it ever
 * cleared it, a block-cancelled booking would read "You cancelled this
 * booking" to the producer again (asked of the backend; not checkable here).
 */
export function bookingHeadlineKey(booking: ClosableBooking, viewer: ClosedViewer): string {
  if (cancelledByViewerBlock(booking, viewer)) return BOOKING_CLOSED_COPY_KEYS.talentCancelledByBlock;
  if (viewer === 'PRODUCER' && booking.status === BookingStatuses.CANCELLED && isBookingClosed(booking)) {
    return BOOKING_CLOSED_COPY_KEYS.producerCancelled;
  }
  return `bookings.headline.${viewer === 'PRODUCER' ? 'producer' : 'talent'}.${booking.status}`;
}

/** The ticket's note on a booking the talent's block cancelled, or null. */
export function bookingBlockNoteKey(booking: ClosableBooking, viewer: ClosedViewer): string | null {
  return cancelledByViewerBlock(booking, viewer) ? BOOKING_CLOSED_COPY_KEYS.talentCancelledByBlock : null;
}

/** The statuses a closed booking explains with a footnote: the shoot was on. */
const CLOSED_NOTE_STATUSES: ReadonlySet<BookingStatus> = new Set([
  BookingStatuses.ACCEPTED,
  BookingStatuses.COMPLETED,
]);

/**
 * The footnote that says why a closed booking has no actions, or null. Only
 * on a closed ACCEPTED or COMPLETED booking: a cancelled one says nothing
 * more (the talent's headline already says the block cancelled it, and the
 * producer's must stay the neutral "cancelled").
 */
export function bookingClosedNoteKey(booking: ClosableBooking, viewer: ClosedViewer): string | null {
  if (!isBookingClosed(booking) || !CLOSED_NOTE_STATUSES.has(booking.status)) return null;
  return viewer === 'TALENT' ? BOOKING_CLOSED_COPY_KEYS.talentNote : BOOKING_CLOSED_COPY_KEYS.producerNote;
}

export interface ThreadCloseContext {
  readonly viewer: ClosedViewer;
  /** The talent blocked this producer on this screen (before the reload says so). */
  readonly blockedByViewer?: boolean;
}

function viewerBlocked(thread: ClosableThread, context: ThreadCloseContext): boolean {
  return context.viewer === 'TALENT' && (context.blockedByViewer === true || thread.closedByBlock === true);
}

/**
 * Closed: the thread's own state says so (state CLOSED, or a closedAt), or
 * the viewing talent blocked the producer. Archived-only threads are not
 * closed: they keep their booking actions, as before.
 */
export function isThreadClosed(thread: ClosableThread, context: ThreadCloseContext): boolean {
  return viewerBlocked(thread, context) || thread.state === 'CLOSED' || thread.closedAt != null;
}

/**
 * The lock bar's line in place of the composer, or null when the thread is
 * open. The talent who blocked is told so; everyone else gets the neutral
 * "closed" line; an archived conversation keeps its own line.
 */
export function threadLockKey(thread: ClosableThread, context: ThreadCloseContext): string | null {
  if (viewerBlocked(thread, context)) return THREAD_LOCK_COPY_KEYS.youBlocked;
  if (isThreadClosed(thread, context)) return THREAD_LOCK_COPY_KEYS.closed;
  if (thread.conversationStatus === 'ARCHIVED') return THREAD_LOCK_COPY_KEYS.archived;
  return null;
}

/**
 * Whether the booking's actions (accept, decline, cancel, complete, request
 * changes) and the counterpart link may be offered at all.
 */
export function bookingActionsAllowed(
  booking: ClosableBooking | null | undefined,
  threadClosed: boolean = false,
): boolean {
  return !threadClosed && !isBookingClosed(booking);
}
