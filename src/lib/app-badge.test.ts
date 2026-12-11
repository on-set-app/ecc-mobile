import Constants from 'expo-constants';
import * as Notifications from 'expo-notifications';

import {
  clearAppBadge,
  fetchUnreadCountAndSyncBadge,
  onSessionStatusForBadge,
  resolveBadgeCount,
  sanitizeBadgeCount,
  syncAppBadge,
} from './app-badge';
import { getUnreadNotificationCount } from './notification-client';
import { getAccessToken } from '../store/session';

jest.mock('expo-constants', () => ({
  __esModule: true,
  default: { executionEnvironment: 'standalone' },
}));
jest.mock('expo-notifications', () => ({ setBadgeCountAsync: jest.fn() }));
jest.mock('./notification-client', () => ({ getUnreadNotificationCount: jest.fn() }));
jest.mock('../store/session', () => ({ getAccessToken: jest.fn() }));

const setBadge = jest.mocked(Notifications.setBadgeCountAsync);
const fetchUnread = jest.mocked(getUnreadNotificationCount);
const accessToken = jest.mocked(getAccessToken);
const constants = Constants as { executionEnvironment: string | null };

/** Let every already-resolved promise in the chain run. */
const settle = () => new Promise<void>((resolve) => setImmediate(resolve));

beforeEach(() => {
  jest.clearAllMocks();
  constants.executionEnvironment = 'standalone';
  setBadge.mockResolvedValue(true);
  accessToken.mockReturnValue('token');
});

describe('sanitizeBadgeCount', () => {
  it.each([
    [0, 0],
    [7, 7],
    [2.9, 2],
    [-3, 0],
    [Number.NaN, 0],
    [Number.POSITIVE_INFINITY, 0],
    ['4', 0],
    [null, 0],
    [undefined, 0],
  ])('turns %p into %p', (input, expected) => {
    expect(sanitizeBadgeCount(input)).toBe(expected);
  });
});

describe('resolveBadgeCount', () => {
  it('uses the server badge when it is sent', () => {
    expect(resolveBadgeCount({ unreadCount: 9, badge: 4 })).toBe(4);
    expect(resolveBadgeCount({ unreadCount: 9, badge: 0 })).toBe(0);
  });

  it('falls back to the unread bell count when an old server sends no badge', () => {
    expect(resolveBadgeCount({ unreadCount: 3 })).toBe(3);
  });

  it('treats an unusable badge as missing', () => {
    expect(resolveBadgeCount({ unreadCount: 3, badge: Number.NaN })).toBe(3);
    expect(resolveBadgeCount({ unreadCount: 3, badge: '5' as unknown as number })).toBe(3);
  });

  it('never returns a negative or fractional count', () => {
    expect(resolveBadgeCount({ unreadCount: 3, badge: -1 })).toBe(0);
    expect(resolveBadgeCount({ unreadCount: 3, badge: 1.5 })).toBe(1);
    expect(resolveBadgeCount({ unreadCount: -2 })).toBe(0);
  });
});

describe('syncAppBadge', () => {
  it('fetches the unread count and sets the icon badge to the server number', async () => {
    fetchUnread.mockResolvedValue({ unreadCount: 9, badge: 4 });
    await syncAppBadge();
    expect(setBadge).toHaveBeenCalledWith(4);
  });

  it('falls back to unreadCount against an old server', async () => {
    fetchUnread.mockResolvedValue({ unreadCount: 6 });
    await syncAppBadge();
    expect(setBadge).toHaveBeenCalledWith(6);
  });

  it('does nothing while signed out', async () => {
    accessToken.mockReturnValue(null);
    await syncAppBadge();
    expect(fetchUnread).not.toHaveBeenCalled();
    expect(setBadge).not.toHaveBeenCalled();
  });

  it('swallows a failed fetch', async () => {
    fetchUnread.mockRejectedValue(new Error('offline'));
    await expect(syncAppBadge()).resolves.toBeUndefined();
    expect(setBadge).not.toHaveBeenCalled();
  });

  it('swallows a rejecting setBadgeCountAsync', async () => {
    fetchUnread.mockResolvedValue({ unreadCount: 1, badge: 1 });
    setBadge.mockRejectedValue(new Error('unsupported'));
    await expect(syncAppBadge()).resolves.toBeUndefined();
  });

  it('swallows a throwing setBadgeCountAsync', async () => {
    fetchUnread.mockResolvedValue({ unreadCount: 1, badge: 1 });
    setBadge.mockImplementation(() => {
      throw new Error('no native module');
    });
    await expect(syncAppBadge()).resolves.toBeUndefined();
  });

  it('never touches expo-notifications in Expo Go', async () => {
    constants.executionEnvironment = 'storeClient';
    fetchUnread.mockResolvedValue({ unreadCount: 1, badge: 1 });
    await syncAppBadge();
    await clearAppBadge();
    expect(setBadge).not.toHaveBeenCalled();
  });

  it('lets only the newest of two overlapping syncs set the badge', async () => {
    let resolveFirst: (value: { unreadCount: number; badge: number }) => void = () => undefined;
    fetchUnread
      .mockReturnValueOnce(new Promise((resolve) => (resolveFirst = resolve)))
      .mockResolvedValueOnce({ unreadCount: 2, badge: 2 });
    const first = syncAppBadge();
    await syncAppBadge();
    resolveFirst({ unreadCount: 8, badge: 8 });
    await first;
    expect(setBadge.mock.calls).toEqual([[2]]);
  });
});

describe('fetchUnreadCountAndSyncBadge', () => {
  it('returns the result to the caller and syncs the badge', async () => {
    const result = { unreadCount: 5, badge: 2 };
    fetchUnread.mockResolvedValue(result);
    await expect(fetchUnreadCountAndSyncBadge()).resolves.toBe(result);
    expect(setBadge).toHaveBeenCalledWith(2);
  });

  it('lets the fetch error reach the caller', async () => {
    const error = new Error('offline');
    fetchUnread.mockRejectedValue(error);
    await expect(fetchUnreadCountAndSyncBadge()).rejects.toBe(error);
  });

  it('still returns the result when the badge cannot be set', async () => {
    const result = { unreadCount: 5, badge: 2 };
    fetchUnread.mockResolvedValue(result);
    setBadge.mockRejectedValue(new Error('unsupported'));
    await expect(fetchUnreadCountAndSyncBadge()).resolves.toBe(result);
  });
});

describe('clearAppBadge', () => {
  it('sets the badge to 0', async () => {
    await clearAppBadge();
    expect(setBadge).toHaveBeenCalledWith(0);
  });

  it('never throws', async () => {
    setBadge.mockRejectedValue(new Error('unsupported'));
    await expect(clearAppBadge()).resolves.toBeUndefined();
  });

  it('wins over a sync that was still in flight at sign-out', async () => {
    let resolveFetch: (value: { unreadCount: number; badge: number }) => void = () => undefined;
    fetchUnread.mockReturnValueOnce(new Promise((resolve) => (resolveFetch = resolve)));
    const inFlight = syncAppBadge();
    await clearAppBadge();
    resolveFetch({ unreadCount: 8, badge: 8 });
    await inFlight;
    expect(setBadge.mock.calls).toEqual([[0]]);
  });
});

describe('onSessionStatusForBadge', () => {
  it('syncs once the session is signed in', async () => {
    fetchUnread.mockResolvedValue({ unreadCount: 1, badge: 3 });
    onSessionStatusForBadge('signed-in');
    await settle();
    expect(setBadge).toHaveBeenCalledWith(3);
  });

  it('clears on sign-out, however it happened', async () => {
    onSessionStatusForBadge('signed-out');
    await settle();
    expect(fetchUnread).not.toHaveBeenCalled();
    expect(setBadge).toHaveBeenCalledWith(0);
  });

  it('leaves the badge alone while the session is still loading', async () => {
    onSessionStatusForBadge('loading');
    await settle();
    expect(fetchUnread).not.toHaveBeenCalled();
    expect(setBadge).not.toHaveBeenCalled();
  });
});
