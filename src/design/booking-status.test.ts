import { bookingStatusMeta } from './booking-status';

test.each([
  ['ISSUED', 'pending', 'bookings.status.issued'],
  ['ACCEPTED', 'active', 'bookings.status.accepted'],
  ['COMPLETED', 'completed', 'bookings.status.completed'],
  ['DECLINED', 'disputed', 'bookings.status.declined'],
  ['CANCELLED', 'disputed', 'bookings.status.cancelled'],
] as const)('%s → tone %s / key %s', (status, tone, labelKey) => {
  expect(bookingStatusMeta(status)).toEqual({ tone, labelKey });
});
