import type { ApplicationView } from '../shared/dto/application';

import { applicationGroups, hasOffer, MY_APPLICATIONS_SEGMENTS } from './my-applications';

function app(id: string, status: ApplicationView['status'], activeBookingId: string | null = null): ApplicationView {
  return {
    id,
    status,
    activeBookingId,
    role: { id: `r-${id}`, title: 'Lead', projectTitle: 'Ad' },
  } as ApplicationView;
}

const ITEMS = [
  app('sent', 'SUBMITTED'),
  app('short', 'SHORTLISTED'),
  app('offer', 'SHORTLISTED', 'b1'),
  app('booked', 'BOOKED', 'b2'),
  app('no', 'REJECTED'),
  app('gone', 'WITHDRAWN'),
  { ...app('orphan', 'SUBMITTED'), role: null },
];

const ids = (groups: ReturnType<typeof applicationGroups>) =>
  groups.map((group) => [group.key, group.items.map((item) => item.id)]);

describe('applicationGroups', () => {
  it('lists everything in progress first, then the closed ones', () => {
    expect(ids(applicationGroups(ITEMS, MY_APPLICATIONS_SEGMENTS.ALL))).toEqual([
      ['active', ['sent', 'short', 'offer', 'booked']],
      ['closed', ['no', 'gone']],
    ]);
  });

  it('keeps the ones waiting on the producer under Submitted', () => {
    expect(ids(applicationGroups(ITEMS, MY_APPLICATIONS_SEGMENTS.SUBMITTED))).toEqual([
      ['active', ['sent', 'short']],
    ]);
  });

  it('keeps offers and bookings under Offers', () => {
    expect(ids(applicationGroups(ITEMS, MY_APPLICATIONS_SEGMENTS.OFFERS))).toEqual([
      ['active', ['offer', 'booked']],
    ]);
  });

  it('drops empty groups', () => {
    expect(applicationGroups([], MY_APPLICATIONS_SEGMENTS.ALL)).toEqual([]);
  });
});

describe('hasOffer', () => {
  const withBooking = (
    status: ApplicationView['status'],
    activeBookingStatus: ApplicationView['activeBookingStatus'],
  ): ApplicationView => ({ ...app('a', status, 'b1'), activeBookingStatus });

  it('is an offer while the offer is out', () => {
    expect(hasOffer(withBooking('SHORTLISTED', 'ISSUED'))).toBe(true);
  });

  it('is an offer once the talent accepted (booked)', () => {
    expect(hasOffer(withBooking('BOOKED', 'ACCEPTED'))).toBe(true);
  });

  // The server keeps the id of a cancelled booking on the application.
  it('is not an offer once a block cancelled the booking (the application is withdrawn)', () => {
    expect(hasOffer(withBooking('WITHDRAWN', 'CANCELLED'))).toBe(false);
  });

  it('is not an offer once the producer cancelled it (the application is shortlisted again)', () => {
    expect(hasOffer(withBooking('SHORTLISTED', 'CANCELLED'))).toBe(false);
  });

  it('is not an offer once the talent declined it', () => {
    expect(hasOffer(withBooking('SHORTLISTED', 'DECLINED'))).toBe(false);
  });

  it('is not an offer with no booking', () => {
    expect(hasOffer({ ...app('a', 'SHORTLISTED'), activeBookingStatus: null })).toBe(false);
  });

  it('reads a server without the status as before: a booking id is an offer', () => {
    expect(hasOffer(app('a', 'SHORTLISTED', 'b1'))).toBe(true);
    expect(hasOffer(app('a', 'SHORTLISTED'))).toBe(false);
  });

  it('lists a blocked application under Closed with its own status, not under Offers', () => {
    const blocked = withBooking('WITHDRAWN', 'CANCELLED');
    expect(ids(applicationGroups([blocked], MY_APPLICATIONS_SEGMENTS.OFFERS))).toEqual([]);
    expect(ids(applicationGroups([blocked], MY_APPLICATIONS_SEGMENTS.ALL))).toEqual([['closed', ['a']]]);
  });

  it('lists an application whose offer the producer cancelled under Submitted again', () => {
    const cancelled = withBooking('SHORTLISTED', 'CANCELLED');
    expect(ids(applicationGroups([cancelled], MY_APPLICATIONS_SEGMENTS.SUBMITTED))).toEqual([['active', ['a']]]);
  });
});
