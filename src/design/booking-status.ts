import type { BookingStatus } from '@/src/shared/enums';

/** Visual tone — indexes into color.booking.* design tokens. */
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
