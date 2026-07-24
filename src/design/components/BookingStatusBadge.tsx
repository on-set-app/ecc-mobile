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
// status pill.
// =============================================================================

export interface BookingStatusBadgeProps {
  readonly status: BookingStatus;
  readonly size?: TagSize;
}

export function BookingStatusBadge({ status, size = 'sm' }: BookingStatusBadgeProps) {
  const { t } = useTranslation();
  return (
    <Tag
      label={t(bookingStatusMeta(status).labelKey)}
      tone={bookingStatusTone(status)}
      size={size}
    />
  );
}
