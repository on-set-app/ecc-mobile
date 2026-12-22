import { notificationsRowState } from './settings-notifications';

describe('the Settings Notifications row', () => {
  it('is on only when the account switch and the device both allow push', () => {
    expect(notificationsRowState({ accountPush: true, devicePush: true })).toBe(true);
    expect(notificationsRowState({ accountPush: false, devicePush: true })).toBe(false);
    expect(notificationsRowState({ accountPush: true, devicePush: false })).toBe(false);
  });

  it('lets the known side decide while the other is unknown', () => {
    expect(notificationsRowState({ accountPush: null, devicePush: true })).toBe(true);
    expect(notificationsRowState({ accountPush: true, devicePush: null })).toBe(true);
    expect(notificationsRowState({ accountPush: null, devicePush: false })).toBe(false);
    expect(notificationsRowState({ accountPush: false, devicePush: null })).toBe(false);
  });

  it('shows nothing with neither known', () => {
    expect(notificationsRowState({ accountPush: null, devicePush: null })).toBeNull();
  });
});
