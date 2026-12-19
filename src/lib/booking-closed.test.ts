import {
  BOOKING_CLOSED_COPY_KEYS,
  THREAD_LOCK_COPY_KEYS,
  bookingActionsAllowed,
  bookingBlockNoteKey,
  bookingClosedNoteKey,
  bookingHeadlineKey,
  cancelledByViewerBlock,
  isBookingClosed,
  isThreadClosed,
  threadLockKey,
  type ClosableBooking,
  type ClosableThread,
} from './booking-closed';

const booking = (overrides: Partial<ClosableBooking> = {}): ClosableBooking => ({
  status: 'ACCEPTED',
  closed: false,
  cancelReasonCode: null,
  ...overrides,
});

const blockCancelled = booking({ status: 'CANCELLED', closed: true, cancelReasonCode: 'BLOCKED' });

const thread = (overrides: Partial<ClosableThread> = {}): ClosableThread => ({
  state: 'OPEN',
  closedAt: null,
  conversationStatus: 'CONFIRMED',
  ...overrides,
});

describe('isBookingClosed', () => {
  it('reads an older backend (no field) as open', () => {
    expect(isBookingClosed({ status: 'ACCEPTED' })).toBe(false);
    expect(isBookingClosed(null)).toBe(false);
    expect(isBookingClosed(undefined)).toBe(false);
  });

  it('is closed only when the server says so', () => {
    expect(isBookingClosed(booking({ closed: true }))).toBe(true);
    expect(isBookingClosed(booking({ closed: false }))).toBe(false);
  });
});

describe('cancelledByViewerBlock', () => {
  it('is the talent’s own block-cancelled booking', () => {
    expect(cancelledByViewerBlock(blockCancelled, 'TALENT')).toBe(true);
  });

  it('is never true for the producer, even if the code leaked to them', () => {
    expect(cancelledByViewerBlock(blockCancelled, 'PRODUCER')).toBe(false);
  });

  it('needs both the CANCELLED status and the BLOCKED code', () => {
    expect(cancelledByViewerBlock(booking({ status: 'CANCELLED' }), 'TALENT')).toBe(false);
    expect(cancelledByViewerBlock(booking({ cancelReasonCode: 'BLOCKED' }), 'TALENT')).toBe(false);
  });
});

describe('bookingHeadlineKey', () => {
  const cancelled = (overrides: Partial<ClosableBooking> = {}) => booking({ status: 'CANCELLED', ...overrides });

  it('tells the talent their block cancelled it, while blocked and after an unblock', () => {
    expect(bookingHeadlineKey(blockCancelled, 'TALENT')).toBe(BOOKING_CLOSED_COPY_KEYS.talentCancelledByBlock);
    expect(bookingHeadlineKey({ ...blockCancelled, closed: false }, 'TALENT')).toBe(
      BOOKING_CLOSED_COPY_KEYS.talentCancelledByBlock,
    );
  });

  it('says "You cancelled" only for the viewer’s own cancel', () => {
    expect(bookingHeadlineKey(cancelled({ cancelledByViewer: true }), 'PRODUCER')).toBe(
      'bookings.headline.producer.CANCELLED',
    );
  });

  it('gives the producer a neutral "cancelled" for a block-cancel, blocked or not', () => {
    for (const closed of [true, false]) {
      expect(bookingHeadlineKey(cancelled({ closed, cancelledByViewer: false }), 'PRODUCER')).toBe(
        BOOKING_CLOSED_COPY_KEYS.cancelled,
      );
    }
  });

  it('is neutral when the field is missing (an older backend), on both sides', () => {
    expect(bookingHeadlineKey(cancelled(), 'PRODUCER')).toBe(BOOKING_CLOSED_COPY_KEYS.cancelled);
    expect(bookingHeadlineKey({ status: 'CANCELLED' }, 'TALENT')).toBe(BOOKING_CLOSED_COPY_KEYS.cancelled);
  });

  it('never tells the producer about the block, even if the code leaked', () => {
    expect(bookingHeadlineKey(cancelled({ cancelReasonCode: 'BLOCKED' }), 'PRODUCER')).toBe(
      BOOKING_CLOSED_COPY_KEYS.cancelled,
    );
  });

  it('keeps the usual headline for every other status', () => {
    expect(bookingHeadlineKey(booking({ status: 'COMPLETED', closed: true }), 'TALENT')).toBe(
      'bookings.headline.talent.COMPLETED',
    );
    expect(bookingHeadlineKey(booking({ status: 'ACCEPTED', cancelledByViewer: true }), 'PRODUCER')).toBe(
      'bookings.headline.producer.ACCEPTED',
    );
  });
});

describe('booking notes', () => {
  it('puts the block note on the talent’s ticket only', () => {
    expect(bookingBlockNoteKey(blockCancelled, 'TALENT')).toBe(BOOKING_CLOSED_COPY_KEYS.talentCancelledByBlock);
    expect(bookingBlockNoteKey(blockCancelled, 'PRODUCER')).toBeNull();
  });

  it('explains a closed booking once, in each side’s words', () => {
    const pastShoot = booking({ status: 'COMPLETED', closed: true });
    expect(bookingClosedNoteKey(pastShoot, 'TALENT')).toBe(BOOKING_CLOSED_COPY_KEYS.talentNote);
    expect(bookingClosedNoteKey(pastShoot, 'PRODUCER')).toBe(BOOKING_CLOSED_COPY_KEYS.producerNote);
    expect(bookingClosedNoteKey(booking({ closed: true }), 'PRODUCER')).toBe(BOOKING_CLOSED_COPY_KEYS.producerNote);
    // The headline already says the block cancelled it.
    expect(bookingClosedNoteKey(blockCancelled, 'TALENT')).toBeNull();
    // A cancelled booking adds nothing for the producer either.
    expect(bookingClosedNoteKey(booking({ status: 'CANCELLED', closed: true }), 'PRODUCER')).toBeNull();
    expect(bookingClosedNoteKey(booking({ status: 'ISSUED', closed: true }), 'TALENT')).toBeNull();
    expect(bookingClosedNoteKey(booking(), 'TALENT')).toBeNull();
  });
});

describe('bookingActionsAllowed', () => {
  it('hides every action on a closed booking or in a closed thread', () => {
    expect(bookingActionsAllowed(booking())).toBe(true);
    expect(bookingActionsAllowed(booking({ closed: true }))).toBe(false);
    expect(bookingActionsAllowed(booking(), true)).toBe(false);
    expect(bookingActionsAllowed({ status: 'ISSUED' })).toBe(true);
  });
});

describe('threads', () => {
  it('locks the talent’s blocked thread with "You blocked this producer"', () => {
    const blocked = thread({ state: 'CLOSED', closedByBlock: true });
    expect(threadLockKey(blocked, { viewer: 'TALENT' })).toBe(THREAD_LOCK_COPY_KEYS.youBlocked);
    expect(isThreadClosed(blocked, { viewer: 'TALENT' })).toBe(true);
  });

  it('says so the moment the block lands, before the reload', () => {
    expect(threadLockKey(thread(), { viewer: 'TALENT', blockedByViewer: true })).toBe(
      THREAD_LOCK_COPY_KEYS.youBlocked,
    );
  });

  it('gives the producer only the neutral "closed" line', () => {
    const closed = thread({ state: 'CLOSED', closedAt: '2026-12-18T10:00:00.000Z' });
    expect(threadLockKey(closed, { viewer: 'PRODUCER' })).toBe(THREAD_LOCK_COPY_KEYS.closed);
    // Even a flag that should never reach them does not change their words.
    expect(threadLockKey({ ...closed, closedByBlock: true }, { viewer: 'PRODUCER' })).toBe(
      THREAD_LOCK_COPY_KEYS.closed,
    );
  });

  it('keeps the archived line, and the booking actions, for an archived thread', () => {
    const archived = thread({ conversationStatus: 'ARCHIVED' });
    expect(threadLockKey(archived, { viewer: 'TALENT' })).toBe(THREAD_LOCK_COPY_KEYS.archived);
    expect(isThreadClosed(archived, { viewer: 'TALENT' })).toBe(false);
  });

  it('reads an older thread without the flag by its state', () => {
    expect(threadLockKey(thread(), { viewer: 'TALENT' })).toBeNull();
    expect(isThreadClosed(thread({ closedAt: '2026-12-18T10:00:00.000Z' }), { viewer: 'TALENT' })).toBe(true);
  });
});
