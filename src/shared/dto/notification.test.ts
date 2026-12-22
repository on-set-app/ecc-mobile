import { NotificationTypeValues, NotificationTypes } from '../enums';
import { NotificationView, UnreadCountResult } from './notification';

// Round 4 (C1): `badge` is additive on the server. The mobile copy keeps it
// optional so a response from an older server still parses.
describe('UnreadCountResult', () => {
  it('accepts the round-4 shape with badge', () => {
    expect(UnreadCountResult.parse({ unreadCount: 3, badge: 5 })).toEqual({
      unreadCount: 3,
      badge: 5,
    });
  });

  it('accepts an older server that sends no badge', () => {
    expect(UnreadCountResult.parse({ unreadCount: 3 })).toEqual({ unreadCount: 3 });
  });

  it.each([-1, 1.5, '2'])('refuses badge %p', (badge) => {
    expect(UnreadCountResult.safeParse({ unreadCount: 0, badge }).success).toBe(false);
  });
});

// Round 4 set 3 (SET3-CONTRACT §4.4): the neutral notice a producer gets when
// a talent blocks them. A row parses, and so does a type this build has never
// heard of (the list shows the server's title and body for any type).
describe('NotificationView type', () => {
  const row = (type: string) => ({
    id: 'n1',
    type,
    title: 'Mona is no longer available for Summer ad.',
    body: 'Summer ad',
    subjectType: 'project',
    subjectId: 'p1',
    priority: 'STANDARD',
    actionRoute: '/projects/p1',
    readAt: null,
    createdAt: '2026-12-16T10:00:00.000Z',
  });

  it('knows TALENT_UNAVAILABLE', () => {
    expect(NotificationTypeValues).toContain('TALENT_UNAVAILABLE');
    expect(NotificationTypes.TalentUnavailable).toBe('TALENT_UNAVAILABLE');
    expect(NotificationView.parse(row('TALENT_UNAVAILABLE')).type).toBe('TALENT_UNAVAILABLE');
  });

  it('knows PRODUCER_BOOKING_CANCELLED', () => {
    expect(NotificationTypes.ProducerBookingCancelled).toBe('PRODUCER_BOOKING_CANCELLED');
    expect(NotificationView.parse(row('PRODUCER_BOOKING_CANCELLED')).type).toBe('PRODUCER_BOOKING_CANCELLED');
  });

  it('still parses a type added later', () => {
    expect(NotificationView.parse(row('SOMETHING_NEW')).type).toBe('SOMETHING_NEW');
  });
});

// Saved searches were removed from the app, but the server may still send a
// SAVED_SEARCH_MATCH notice and old ones stay in the bell: the row must
// still parse (its subjectType is a strict enum) so it can open Saved roles.
describe('a retired saved-search notice', () => {
  const row = {
    id: 'n2',
    type: 'SAVED_SEARCH_MATCH',
    title: '3 new roles for Actor · Cairo',
    body: 'Actor · Cairo',
    subjectType: 'saved_search',
    subjectId: 's1',
    priority: 'STANDARD',
    actionRoute: '/saved?seg=searches',
    readAt: null,
    createdAt: '2026-12-16T10:00:00.000Z',
  };

  it('still parses, though the app no longer knows the type', () => {
    expect(NotificationTypeValues).not.toContain('SAVED_SEARCH_MATCH');
    const parsed = NotificationView.parse(row);
    expect(parsed.type).toBe('SAVED_SEARCH_MATCH');
    expect(parsed.subjectType).toBe('saved_search');
  });
});
