import type { ApplicationView } from '../shared/dto/application';

import { applicationGroups, MY_APPLICATIONS_SEGMENTS } from './my-applications';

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
