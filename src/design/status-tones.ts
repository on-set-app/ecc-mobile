import type {
  ApplicationStatus,
  BookingStatus,
  TapeRequestStatus,
} from '@/src/shared/enums';

import type { TagTone } from './components/Tag';

// =============================================================================
// Status → Tag tone mapping — single source of truth.
// -----------------------------------------------------------------------------
// Every screen that renders an application / booking / tape-request status
// inside a Tag must take its tone from here so the same lifecycle stage reads
// identically everywhere. Canonical rules:
//
//   neutral  — initial / pending states (application SUBMITTED, WITHDRAWN)
//              and terminal states self-withdrawn BY THE REQUESTER
//              (booking + tape CANCELLED): nothing happened TO you, so no
//              alarm color.
//   accent   — in-progress / awaiting-response (SHORTLISTED, booking ISSUED,
//              tape REQUESTED): the ball is in someone's court.
//   success  — positive / completed outcomes (BOOKED, ACCEPTED, COMPLETED,
//              tape SUBMITTED).
//   danger   — terminal negative BY THE COUNTERPARTY (REJECTED, DECLINED —
//              both booking and tape): the other party said no.
//
// Relationship to booking-status.ts: that module's BookingTone is a COLOR-
// TOKEN index (theme.booking.* — pending/active/completed/disputed) used by
// screens that render bespoke tinted pills. This file is the canonical
// mapping for Tag-based badges (BookingStatusBadge); prefer it for any new
// status rendering.
// =============================================================================

const APPLICATION_TONES: Record<ApplicationStatus, TagTone> = {
  SUBMITTED: 'neutral',
  SHORTLISTED: 'accent',
  REJECTED: 'danger',
  BOOKED: 'success',
  WITHDRAWN: 'neutral',
};

const BOOKING_TONES: Record<BookingStatus, TagTone> = {
  ISSUED: 'accent',
  ACCEPTED: 'success',
  DECLINED: 'danger',
  CANCELLED: 'neutral',
  COMPLETED: 'success',
};

const TAPE_TONES: Record<TapeRequestStatus, TagTone> = {
  REQUESTED: 'accent',
  SUBMITTED: 'success',
  DECLINED: 'danger',
  CANCELLED: 'neutral',
};

export function applicationStatusTone(status: ApplicationStatus): TagTone {
  return APPLICATION_TONES[status];
}

export function bookingStatusTone(status: BookingStatus): TagTone {
  return BOOKING_TONES[status];
}

export function tapeStatusTone(status: TapeRequestStatus): TagTone {
  return TAPE_TONES[status];
}
