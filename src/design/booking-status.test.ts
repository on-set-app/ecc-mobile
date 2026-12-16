import { bookingAcceptedWhileOpen, bookingStatusMeta } from './booking-status';

test.each([
  ['ISSUED', 'pending', 'bookings.status.issued'],
  ['ACCEPTED', 'active', 'bookings.status.accepted'],
  ['COMPLETED', 'completed', 'bookings.status.completed'],
  ['DECLINED', 'disputed', 'bookings.status.declined'],
  ['CANCELLED', 'disputed', 'bookings.status.cancelled'],
] as const)('%s → tone %s / key %s', (status, tone, labelKey) => {
  expect(bookingStatusMeta(status)).toEqual({ tone, labelKey });
});

describe('bookingAcceptedWhileOpen', () => {
  it('is true when the page opened on an offer that has since been accepted', () => {
    expect(bookingAcceptedWhileOpen({ firstSeen: 'ISSUED', current: 'ACCEPTED' })).toBe(true);
  });

  it('is false for a booking that was already accepted when the page opened', () => {
    expect(bookingAcceptedWhileOpen({ firstSeen: 'ACCEPTED', current: 'ACCEPTED' })).toBe(false);
  });

  it('is false before the first load and for any status other than accepted', () => {
    expect(bookingAcceptedWhileOpen({ firstSeen: null, current: 'ACCEPTED' })).toBe(false);
    expect(bookingAcceptedWhileOpen({ firstSeen: 'ISSUED', current: 'DECLINED' })).toBe(false);
    expect(bookingAcceptedWhileOpen({ firstSeen: 'ISSUED', current: 'ISSUED' })).toBe(false);
  });
});
