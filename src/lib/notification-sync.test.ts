import { syncAppBadge } from './app-badge';
import { markNotificationAsRead } from './notification-client';
import { subscribeNotificationsChanged } from './notification-events';
import {
  afterThreadRead,
  createPushTapReader,
  notificationIdFromPush,
  pushTapReader,
  type PushTap,
  type PushTapReaderDeps,
} from './notification-sync';
import { handleTap } from './push-tap-handler';
import { getSessionStatus, getSessionUserId } from '../store/session';

// The app's tsconfig has no Node types; Jest runs this under Node, so the two
// modules it reads files with are typed here, narrowly (as in notice-route.test).
interface FsLike {
  readFileSync(path: string, encoding: 'utf8'): string;
}
interface PathLike {
  join(...parts: string[]): string;
}
declare const __dirname: string;
declare function require(id: 'fs'): FsLike;
declare function require(id: 'path'): PathLike;
const { readFileSync } = require('fs');
const { join } = require('path');

jest.mock('expo-constants', () => ({
  __esModule: true,
  default: { executionEnvironment: 'standalone' },
}));
jest.mock('./app-badge', () => ({ syncAppBadge: jest.fn(() => Promise.resolve()) }));
jest.mock('./notification-client', () => ({ markNotificationAsRead: jest.fn() }));
jest.mock('../store/session', () => ({
  getSessionStatus: jest.fn(),
  getSessionUserId: jest.fn(),
  subscribeSession: jest.fn(() => () => undefined),
}));

const markRead = jest.mocked(markNotificationAsRead);
const badge = jest.mocked(syncAppBadge);
const sessionStatus = jest.mocked(getSessionStatus);
const sessionUser = jest.mocked(getSessionUserId);

/** Let every already-resolved promise in the chain run. */
const settle = () => new Promise<void>((resolve) => setImmediate(resolve));

const tap = (data: unknown, identifier = 'req-1'): PushTap => ({
  notification: { request: { identifier, content: { data } } },
});

type SessionLike = ReturnType<PushTapReaderDeps['getSession']>;

/** A reader over a session the test moves by hand. */
function harness(initial: SessionLike) {
  let session = initial;
  const listeners = new Set<() => void>();
  const deps = {
    markRead: jest.fn((_id: string): Promise<unknown> => Promise.resolve({})),
    getSession: () => session,
    subscribeSession: jest.fn((listener: () => void) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    }),
    onMarked: jest.fn(),
  };
  const reader = createPushTapReader(deps);
  const moveTo = (next: SessionLike) => {
    session = next;
    for (const l of Array.from(listeners)) l();
  };
  return { deps, reader, moveTo, listeners };
}

const LOADING: SessionLike = { status: 'loading', userId: null };
const SIGNED_OUT: SessionLike = { status: 'signed-out', userId: null };
const signedIn = (userId: string): SessionLike => ({ status: 'signed-in', userId });

beforeEach(() => {
  jest.clearAllMocks();
  sessionStatus.mockReturnValue('signed-in');
  sessionUser.mockReturnValue('u1');
  markRead.mockResolvedValue({} as never);
});

describe('notificationIdFromPush', () => {
  it('reads a non-empty string', () => {
    expect(notificationIdFromPush({ notificationId: 'n1' })).toBe('n1');
    expect(notificationIdFromPush({ notificationId: '  n1 ' })).toBe('n1');
  });

  it.each([[{}], [{ notificationId: '' }], [{ notificationId: '   ' }], [{ notificationId: 7 }], [null], ['n1'], [undefined]])(
    'names no row for %p',
    (data) => {
      expect(notificationIdFromPush(data)).toBeNull();
    },
  );
});

describe('a push tap while signed in', () => {
  it('marks the named row read, then refreshes', async () => {
    const { deps, reader } = harness(signedIn('u1'));
    reader.handle(tap({ notificationId: 'n1' }));
    expect(deps.markRead).toHaveBeenCalledWith('n1');
    await settle();
    expect(deps.onMarked).toHaveBeenCalledWith('n1');
  });

  it('does nothing without a notificationId', async () => {
    const { deps, reader } = harness(signedIn('u1'));
    reader.handle(tap({ actionRoute: '/bookings/b1' }));
    reader.handle(tap({ actionRoute: '/bookings/b1', notificationId: '' }, 'req-2'));
    await settle();
    expect(deps.markRead).not.toHaveBeenCalled();
    expect(deps.onMarked).not.toHaveBeenCalled();
  });

  it('is quiet when the mark fails, rejected or thrown', async () => {
    const { deps, reader } = harness(signedIn('u1'));
    deps.markRead.mockRejectedValueOnce(new Error('offline'));
    deps.markRead.mockImplementationOnce(() => {
      throw new Error('boom');
    });
    expect(() => reader.handle(tap({ notificationId: 'n1' }, 'a'))).not.toThrow();
    expect(() => reader.handle(tap({ notificationId: 'n2' }, 'b'))).not.toThrow();
    await settle();
    expect(deps.onMarked).not.toHaveBeenCalled();
  });

  it('marks once when the cold-start response and the listener both bring the tap', async () => {
    const { deps, reader } = harness(signedIn('u1'));
    const same = tap({ notificationId: 'n1' }, 'req-1');
    reader.handle(same); // getLastNotificationResponseAsync
    reader.handle(same); // addNotificationResponseReceivedListener
    reader.handle(tap({ notificationId: 'n1' }, 'req-other')); // same row, another response
    reader.handle(tap({ notificationId: 'n2' }, 'req-1')); // same request id
    await settle();
    expect(deps.markRead).toHaveBeenCalledTimes(1);
    expect(deps.markRead).toHaveBeenCalledWith('n1');
  });
});

describe('a push tap before the session has loaded', () => {
  it('waits until signed in, then sends once', async () => {
    const { deps, reader, moveTo, listeners } = harness(LOADING);
    reader.handle(tap({ notificationId: 'n1' }));
    reader.handle(tap({ notificationId: 'n1' }));
    expect(deps.markRead).not.toHaveBeenCalled();
    moveTo(LOADING);
    expect(deps.markRead).not.toHaveBeenCalled();
    moveTo(signedIn('u1'));
    moveTo(signedIn('u1'));
    await settle();
    expect(deps.markRead).toHaveBeenCalledTimes(1);
    expect(deps.markRead).toHaveBeenCalledWith('n1');
    expect(deps.onMarked).toHaveBeenCalledTimes(1);
    expect(listeners.size).toBe(0);
  });

  it('is dropped when the session loads signed out, and not sent for the next user', async () => {
    const { deps, reader, moveTo, listeners } = harness(LOADING);
    reader.handle(tap({ notificationId: 'n1' }));
    moveTo(SIGNED_OUT);
    moveTo(signedIn('someone-else'));
    await settle();
    expect(deps.markRead).not.toHaveBeenCalled();
    expect(listeners.size).toBe(0);
  });

  it('is not sent when the user changed before it went out', async () => {
    let calls = 0;
    const { deps, reader, moveTo } = harness(LOADING);
    // The session reads u1 when draining, then u2 by the time it is sent.
    const getSession = deps.getSession;
    (deps as { getSession: () => SessionLike }).getSession = () => {
      calls += 1;
      return calls === 1 ? getSession() : signedIn('u2');
    };
    reader.handle(tap({ notificationId: 'n1' }));
    calls = 0;
    moveTo(signedIn('u1'));
    await settle();
    expect(deps.markRead).not.toHaveBeenCalled();
  });

  it('is dropped when tapped while signed out', async () => {
    const { deps, reader, moveTo } = harness(SIGNED_OUT);
    reader.handle(tap({ notificationId: 'n1' }));
    moveTo(signedIn('u1'));
    await settle();
    expect(deps.markRead).not.toHaveBeenCalled();
    expect(deps.subscribeSession).not.toHaveBeenCalled();
  });
});

describe('the push tap handler', () => {
  it('routes at once and marks the row with the app client, then refreshes the bell and badge', async () => {
    const router = { push: jest.fn() };
    const refreshed = jest.fn();
    const unsubscribe = subscribeNotificationsChanged(refreshed);
    handleTap(router as never, tap({ actionRoute: '/bookings/b1', notificationId: 'handler-n1' }, 'handler-1') as never);
    expect(router.push).toHaveBeenCalledWith('/bookings/b1');
    expect(markRead).toHaveBeenCalledWith('handler-n1');
    expect(router.push.mock.invocationCallOrder[0]).toBeLessThan(markRead.mock.invocationCallOrder[0]);
    await settle();
    expect(refreshed).toHaveBeenCalledTimes(1);
    expect(badge).toHaveBeenCalledTimes(1);
    unsubscribe();
  });

  it('routes exactly as before when the push names no row', async () => {
    const router = { push: jest.fn() };
    handleTap(router as never, tap({ actionRoute: '/bookings/b2' }, 'handler-2') as never);
    await settle();
    expect(router.push).toHaveBeenCalledTimes(1);
    expect(router.push).toHaveBeenCalledWith('/bookings/b2');
    expect(markRead).not.toHaveBeenCalled();
    expect(badge).not.toHaveBeenCalled();
  });

  it('still routes when the route throws, and still marks', () => {
    const router = {
      push: jest.fn(() => {
        throw new Error('bad route');
      }),
    };
    expect(() =>
      handleTap(router as never, tap({ actionRoute: '/bookings/b3', notificationId: 'handler-n3' }, 'handler-3') as never),
    ).not.toThrow();
    expect(markRead).toHaveBeenCalledWith('handler-n3');
  });

  it('the app reader sends nothing for a failed mark beyond the call', async () => {
    markRead.mockRejectedValueOnce(new Error('500'));
    pushTapReader.handle(tap({ notificationId: 'handler-n4' }, 'handler-4'));
    await settle();
    expect(badge).not.toHaveBeenCalled();
  });
});

describe('after a chat is read', () => {
  it('tells the bell and the list to read again and re-syncs the badge', () => {
    const refreshed = jest.fn();
    const unsubscribe = subscribeNotificationsChanged(refreshed);
    afterThreadRead();
    expect(refreshed).toHaveBeenCalledTimes(1);
    expect(badge).toHaveBeenCalledTimes(1);
    unsubscribe();
    afterThreadRead();
    expect(refreshed).toHaveBeenCalledTimes(1);
  });

  it('runs after every thread read in the app', () => {
    const thread = readFileSync(join(__dirname, '..', '..', 'app', 'threads', '[id].tsx'), 'utf8');
    const inbox = readFileSync(join(__dirname, '..', '..', 'app', '(tabs)', 'messages', 'index.tsx'), 'utf8');
    const reads = thread.match(/markThreadRead\(id\)\.then\([^,]+/g) ?? [];
    expect(reads.length).toBeGreaterThan(0);
    for (const read of reads) expect(read).toMatch(/afterThreadRead/);
    expect(inbox).toMatch(/markAllThreadsRead\(\)[\s\S]*afterThreadRead\(\)/);
  });

  it('is what the bell and the notifications list listen for', () => {
    const bell = readFileSync(join(__dirname, '..', 'design', 'components', 'NotificationBell.tsx'), 'utf8');
    const list = readFileSync(join(__dirname, '..', '..', 'app', 'notifications', 'index.tsx'), 'utf8');
    expect(bell).toMatch(/useNotificationsChanged\(/);
    expect(list).toMatch(/useNotificationsChanged\(/);
  });
});
