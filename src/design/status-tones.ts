import type { ApplicationStatus, BookingStatus } from '@/src/shared/enums';

import type { TagTone } from './components/Tag';

// =============================================================================
// Status → Tag tone mapping — single source of truth.
// -----------------------------------------------------------------------------
// Every screen that renders an application / booking status
// inside a Tag must take its tone from here so the same lifecycle stage reads
// identically everywhere. ON-SET 2 allows three status tones (DESIGN.md
// noise budget):
//
//   neutral  — Sent, Seen, Not this time, Withdrawn, Cancelled, Declined.
//              "Not this time" is honest, not alarming: no red.
//   accent   — the ball is in someone's court: Shortlisted, Offer.
//   success  — Booked / accepted / completed.
//
// Relationship to booking-status.ts: that module's BookingTone is a COLOR-
// TOKEN index (theme.booking.*) for calendar dots and timeline marks. This
// file is the canonical mapping for Tag-based badges.
// =============================================================================

const APPLICATION_TONES: Record<ApplicationStatus, TagTone> = {
  SUBMITTED: 'neutral',
  SHORTLISTED: 'accent',
  REJECTED: 'neutral',
  BOOKED: 'success',
  WITHDRAWN: 'neutral',
};

const BOOKING_TONES: Record<BookingStatus, TagTone> = {
  ISSUED: 'accent',
  ACCEPTED: 'success',
  DECLINED: 'neutral',
  CANCELLED: 'neutral',
  COMPLETED: 'success',
};

export function applicationStatusTone(status: ApplicationStatus): TagTone {
  return APPLICATION_TONES[status];
}

export function bookingStatusTone(status: BookingStatus): TagTone {
  return BOOKING_TONES[status];
}
