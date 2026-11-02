import type { BookingView } from '../shared/dto/booking';
import { BookingStatuses } from '../shared/enums';

/**
 * Booking offers still waiting for the talent's answer, oldest first — the
 * one that has waited longest is the one most at risk of being withdrawn.
 * Home shows these above everything else (QA 2026-11-02: it showed none).
 */
export function pendingOffersOf(bookings: readonly BookingView[]): BookingView[] {
  return bookings
    .filter((b) => b.status === BookingStatuses.ISSUED)
    .sort((a, b) => a.issuedAt.localeCompare(b.issuedAt));
}
