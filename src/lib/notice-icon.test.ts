import { NotificationTypeValues } from '../shared/enums';
import { noticeIcon } from './notice-icon';

describe('noticeIcon', () => {
  it('gives every notification type this build knows its own icon', () => {
    for (const type of NotificationTypeValues) {
      expect(noticeIcon(type)).not.toBe('bell');
    }
  });

  it('groups notices by what they are about', () => {
    expect(noticeIcon('BOOKING_ISSUED')).toBe('calendar');
    expect(noticeIcon('SHOOT_TODAY')).toBe('calendar');
    expect(noticeIcon('INVITE_RECEIVED')).toBe('person.2');
    expect(noticeIcon('MESSAGE_RECEIVED')).toBe('bubble.left');
    expect(noticeIcon('VERIFICATION_APPROVED')).toBe('checkmark.seal.fill');
    expect(noticeIcon('REVIEW_RECEIVED')).toBe('star');
    expect(noticeIcon('MODERATION_WARNING')).toBe('exclamationmark.triangle');
    expect(noticeIcon('CONTENT_HIDDEN')).toBe('eye.slash');
  });

  it('falls back to the bell for a type added on the server later', () => {
    expect(noticeIcon('SOMETHING_NEW')).toBe('bell');
  });
});
