import { BookingStatuses, type BookingStatus } from '../shared/enums';

/**
 * Visual tone — indexes into color.booking.* design tokens (theme.booking.*).
 * Only for screens rendering bespoke tinted pills from those tokens; for
 * Tag-based badges the canonical status → TagTone mapping lives in
 * status-tones.ts (see BookingStatusBadge).
 */
export type BookingTone = 'pending' | 'active' | 'completed' | 'disputed';

export interface BookingStatusMeta {
  labelKey: string;
  tone: BookingTone;
}

const META: Record<BookingStatus, BookingStatusMeta> = {
  ISSUED: { labelKey: 'bookings.status.issued', tone: 'pending' },
  ACCEPTED: { labelKey: 'bookings.status.accepted', tone: 'active' },
  DECLINED: { labelKey: 'bookings.status.declined', tone: 'disputed' },
  CANCELLED: { labelKey: 'bookings.status.cancelled', tone: 'disputed' },
  COMPLETED: { labelKey: 'bookings.status.completed', tone: 'completed' },
};

export function bookingStatusMeta(status: BookingStatus): BookingStatusMeta {
  return META[status];
}

/**
 * Whether the "booked" art on a booking's page is news to the person: the
 * booking became ACCEPTED while the page was open (the talent just accepted,
 * or the producer's page refreshed onto the acceptance). Only then does the
 * art play its entrance (a success moment, docs/design/motion-guideline.md);
 * opening a booking that was already accepted shows it still.
 * `firstSeen` is the status the page first loaded with (null before that).
 */
export function bookingAcceptedWhileOpen(input: {
  firstSeen: BookingStatus | null;
  current: BookingStatus;
}): boolean {
  return (
    input.firstSeen !== null &&
    input.firstSeen !== BookingStatuses.ACCEPTED &&
    input.current === BookingStatuses.ACCEPTED
  );
}
