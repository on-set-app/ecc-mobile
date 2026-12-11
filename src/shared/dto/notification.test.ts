import { UnreadCountResult } from './notification';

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
