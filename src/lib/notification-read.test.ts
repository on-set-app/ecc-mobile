import { markReadInList, openNotification, revertReadInList, type OpenNotificationSteps } from './notification-read';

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

type Row = { id: string; readAt: string | null };
const STAMP = '2026-12-23T09:00:00.000Z';

const list = (rows: Row[], unreadCount = rows.filter((r) => r.readAt === null).length) => ({
  items: rows,
  unreadCount,
});

describe('markReadInList', () => {
  it('flips the unread row and drops the count by one', () => {
    const next = markReadInList(list([{ id: 'a', readAt: null }, { id: 'b', readAt: null }]), 'a', STAMP);
    expect(next.items).toEqual([{ id: 'a', readAt: STAMP }, { id: 'b', readAt: null }]);
    expect(next.unreadCount).toBe(1);
  });

  it('leaves a read or missing row (and the count) alone', () => {
    const before = list([{ id: 'a', readAt: 'earlier' }], 0);
    expect(markReadInList(before, 'a', STAMP)).toBe(before);
    expect(markReadInList(before, 'zz', STAMP)).toBe(before);
  });

  it('never counts below zero', () => {
    expect(markReadInList(list([{ id: 'a', readAt: null }], 0), 'a', STAMP).unreadCount).toBe(0);
  });
});

describe('revertReadInList', () => {
  it('puts back the row this tap marked', () => {
    const marked = markReadInList(list([{ id: 'a', readAt: null }]), 'a', STAMP);
    expect(revertReadInList(marked, 'a', STAMP)).toEqual(list([{ id: 'a', readAt: null }], 1));
  });

  it('keeps what a refresh or Mark all brought in meanwhile', () => {
    const refreshed = list([{ id: 'a', readAt: '2026-12-23T09:00:05.000Z' }], 0);
    expect(revertReadInList(refreshed, 'a', STAMP)).toBe(refreshed);
  });
});

describe('openNotification', () => {
  function steps(overrides: Partial<OpenNotificationSteps> = {}) {
    const calls: string[] = [];
    const all: OpenNotificationSteps = {
      route: '/bookings/b1',
      needsMark: true,
      navigate: jest.fn((route: string) => void calls.push(`navigate ${route}`)),
      markLocally: jest.fn(() => void calls.push('markLocally')),
      markOnServer: jest.fn(() => {
        calls.push('markOnServer');
        return new Promise<void>(() => undefined); // a server that never answers
      }),
      onMarked: jest.fn(() => void calls.push('onMarked')),
      onMarkFailed: jest.fn(() => void calls.push('onMarkFailed')),
      ...overrides,
    };
    return { all, calls };
  }

  it('opens the page at once, without waiting for the read mark', () => {
    const { all, calls } = steps();
    void openNotification(all);
    // Synchronously, before the server has answered anything.
    expect(calls).toEqual(['markLocally', 'navigate /bookings/b1', 'markOnServer']);
    expect(all.onMarked).not.toHaveBeenCalled();
  });

  it('re-syncs after the server takes the mark', async () => {
    const { all } = steps({ markOnServer: jest.fn(() => Promise.resolve()) });
    await openNotification(all);
    expect(all.onMarked).toHaveBeenCalledTimes(1);
    expect(all.onMarkFailed).not.toHaveBeenCalled();
  });

  it('handles a refused mark quietly: navigation stands, the promise resolves', async () => {
    const { all } = steps({ markOnServer: jest.fn(() => Promise.reject(new Error('offline'))) });
    await expect(openNotification(all)).resolves.toBeUndefined();
    expect(all.navigate).toHaveBeenCalledWith('/bookings/b1');
    expect(all.onMarkFailed).toHaveBeenCalledTimes(1);
    expect(all.onMarked).not.toHaveBeenCalled();
  });

  it('survives a mark that throws before it returns a promise', async () => {
    const { all } = steps({
      markOnServer: jest.fn(() => {
        throw new Error('boom');
      }),
    });
    await expect(openNotification(all)).resolves.toBeUndefined();
    expect(all.navigate).toHaveBeenCalled();
    expect(all.onMarkFailed).toHaveBeenCalledTimes(1);
  });

  it('sends no mark for a read row (or one already on its way), and still opens it', async () => {
    const { all } = steps({ needsMark: false });
    await openNotification(all);
    expect(all.navigate).toHaveBeenCalledWith('/bookings/b1');
    expect(all.markLocally).not.toHaveBeenCalled();
    expect(all.markOnServer).not.toHaveBeenCalled();
  });

  it('marks a row that leads nowhere without navigating', async () => {
    const { all } = steps({ route: null, markOnServer: jest.fn(() => Promise.resolve()) });
    await openNotification(all);
    expect(all.navigate).not.toHaveBeenCalled();
    expect(all.onMarked).toHaveBeenCalled();
  });
});

describe('the notifications screen', () => {
  const source = readFileSync(join(__dirname, '..', '..', 'app', 'notifications', 'index.tsx'), 'utf8');

  it('opens rows through openNotification, never awaiting the mark first', () => {
    expect(source).toMatch(/openNotification\(\{/);
    expect(source).not.toMatch(/await markNotificationAsRead/);
  });
});
