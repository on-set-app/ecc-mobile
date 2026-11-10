import { useTranslation } from 'react-i18next';

import type { BookingStatus } from '@/src/shared/enums';

import { bookingStatusMeta } from '../booking-status';
import { bookingStatusTone } from '../status-tones';

import { Tag, type TagSize } from './Tag';

// =============================================================================
// BookingStatusBadge — the one way to render a booking status as a badge.
// -----------------------------------------------------------------------------
// Composes Tag (label from booking-status.ts, tone from status-tones.ts) so
// the offer card in a chat thread and the booking detail screen render the
// exact same pill for the same status. No screen should hand-roll a booking
// status pill. Three tones only: Offer = accent, Booked/Completed = green,
// Declined/Cancelled = neutral.
//
// The one wording that depends on who is reading: an ISSUED booking is
// "Offer sent" to the producer who sent it and "Offer" to the talent who
// received it.
// =============================================================================

export interface BookingStatusBadgeProps {
  readonly status: BookingStatus;
  readonly size?: TagSize;
  /** Who is reading. Changes only the ISSUED wording. Defaults to the producer's. */
  readonly viewer?: 'TALENT' | 'PRODUCER';
}

const TALENT_ISSUED_LABEL_KEY = 'bookings.status.offer';

export function BookingStatusBadge({ status, size = 'sm', viewer = 'PRODUCER' }: BookingStatusBadgeProps) {
  const { t } = useTranslation();
  const labelKey =
    status === 'ISSUED' && viewer === 'TALENT'
      ? TALENT_ISSUED_LABEL_KEY
      : bookingStatusMeta(status).labelKey;
  return <Tag label={t(labelKey)} tone={bookingStatusTone(status)} size={size} />;
}
