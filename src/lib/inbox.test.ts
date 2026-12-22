import type { ThreadView } from '../shared/dto/messaging';
import {
  applyPinFields,
  compareInbox,
  inboxEmptyKey,
  inboxQuery,
  inboxRowStatusKey,
  InboxRowStatusKeys,
  InboxTabs,
  lastMessageIsOwn,
  markAllRead,
  inboxPageFailure,
  markAllReadToastKey,
  pinFields,
  reloadLimit,
  threadSearchParam,
  upsertThread,
} from './inbox';

function thread(id: string, over: Partial<ThreadView> = {}): ThreadView {
  return {
    id,
    state: 'OPEN',
    conversationStatus: 'PENDING',
    closedAt: null,
    lastMessageAt: '2026-12-20T10:00:00.000Z',
    unreadCount: 0,
    lastMessageBody: null,
    lastMessageKind: null,
    counterparty: { displayName: id, avatarUrl: null, role: 'PRODUCER', verified: false },
    context: {
      applicationId: 'a',
      roleId: 'r',
      roleTitle: 'Role',
      projectId: 'p',
      projectTitle: 'Project',
      shootStart: null,
      shootEnd: null,
      shootMode: 'RANGE',
      shootDays: [],
      projectCity: null,
    },
    closedByBlock: false,
    pinned: false,
    pinnedAt: null,
    ...over,
  };
}

const ids = (items: ThreadView[]) => items.map((t) => t.id);

describe('threadSearchParam', () => {
  it('trims and drops a blank search', () => {
    expect(threadSearchParam('  رسالة ')).toBe('رسالة');
    expect(threadSearchParam(' \n ')).toBeUndefined();
    expect(threadSearchParam(undefined)).toBeUndefined();
  });

  it('caps at 100 and never ends on half an emoji', () => {
    expect(threadSearchParam('b'.repeat(120))).toBe('b'.repeat(100));
    expect(threadSearchParam(`${'a'.repeat(99)}🎬`)).toBe('a'.repeat(99));
  });

  it('sends Arabic letter forms as typed (the server folds them)', () => {
    expect(threadSearchParam(' إيمان ')).toBe('إيمان');
    expect(threadSearchParam('مصطفى')).toBe('مصطفى');
    expect(threadSearchParam('القاهرة')).toBe('القاهرة');
  });
});

describe('inboxQuery', () => {
  const page = { limit: 20 };

  it('maps All, Unread and Pinned to no filter, unread=true and pinned=true', () => {
    expect(inboxQuery(InboxTabs.All, '', page)).toEqual({ limit: 20, state: 'all' });
    expect(inboxQuery(InboxTabs.Unread, '', page)).toEqual({ limit: 20, unread: true });
    expect(inboxQuery(InboxTabs.Pinned, '', page)).toEqual({ limit: 20, pinned: true });
  });

  it('asks All for closed threads; Pinned sends pinned alone; Unread stays open-only', () => {
    expect(inboxQuery(InboxTabs.All, '  giza ', page)).toEqual({ limit: 20, q: 'giza', state: 'all' });
    expect(inboxQuery(InboxTabs.Pinned, 'giza', page)).toEqual({ limit: 20, pinned: true, q: 'giza' });
    expect(inboxQuery(InboxTabs.Unread, '  giza ', page)).toEqual({ limit: 20, unread: true, q: 'giza' });
    expect(inboxQuery(InboxTabs.All, '   ', page)).toEqual({ limit: 20, state: 'all' });
  });

  it('passes the page cursor through', () => {
    expect(inboxQuery(InboxTabs.Unread, '', { limit: 20, cursor: 'c1' })).toEqual({
      limit: 20,
      unread: true,
      cursor: 'c1',
    });
  });
});

describe('inboxRowStatusKey', () => {
  it('says Closed for a closed, blocked or archived thread, Booked for a booked one', () => {
    expect(inboxRowStatusKey(thread('a'), 'TALENT')).toBeNull();
    expect(inboxRowStatusKey(thread('a', { conversationStatus: 'CONFIRMED' }), 'TALENT')).toBe(
      InboxRowStatusKeys.Booked,
    );
    expect(inboxRowStatusKey(thread('a', { conversationStatus: 'ARCHIVED' }), 'PRODUCER')).toBe(
      InboxRowStatusKeys.Closed,
    );
    expect(inboxRowStatusKey(thread('a', { state: 'CLOSED', conversationStatus: 'CONFIRMED' }), 'PRODUCER')).toBe(
      InboxRowStatusKeys.Closed,
    );
    expect(inboxRowStatusKey(thread('a', { closedByBlock: true }), 'TALENT')).toBe(InboxRowStatusKeys.Closed);
  });

  it('marks a closed pinned thread closed too', () => {
    const closedPin = thread('a', { state: 'CLOSED', pinned: true, pinnedAt: '2026-12-20T11:00:00.000Z' });
    expect(inboxRowStatusKey(closedPin, 'TALENT')).toBe(InboxRowStatusKeys.Closed);
  });
});

describe('reloadLimit', () => {
  it('reads back as many threads as are loaded, from one page up to the server cap', () => {
    expect(reloadLimit(0, 20)).toBe(20);
    expect(reloadLimit(7, 20)).toBe(20);
    expect(reloadLimit(37, 20)).toBe(37);
    expect(reloadLimit(100, 20)).toBe(50);
  });
});

describe('inbox order', () => {
  it('puts pinned threads first, newest pin first, then the newest message, then id', () => {
    const items = [
      thread('a', { lastMessageAt: '2026-12-21T09:00:00.000Z' }),
      thread('b', { pinned: true, pinnedAt: '2026-12-01T00:00:00.000Z' }),
      thread('c', { pinned: true, pinnedAt: '2026-12-02T00:00:00.000Z' }),
      thread('d', { lastMessageAt: '2026-12-21T09:00:00.000Z' }),
      thread('e', { lastMessageAt: '2026-12-21T12:00:00.000Z' }),
    ];
    expect(ids([...items].sort(compareInbox))).toEqual(['c', 'b', 'e', 'd', 'a']);
  });
});

describe('optimistic pin', () => {
  const now = '2026-12-21T12:00:00.000Z';
  const list = [
    thread('a', { lastMessageAt: '2026-12-21T10:00:00.000Z' }),
    thread('b', { lastMessageAt: '2026-12-21T09:00:00.000Z' }),
  ];

  it('moves a pinned thread to the top and keeps an earlier pin time', () => {
    const next = applyPinFields(list, list[1], pinFields(list[1], true, now), InboxTabs.All, false);
    expect(ids(next)).toEqual(['b', 'a']);
    expect(next[0]).toMatchObject({ pinned: true, pinnedAt: now });
    expect(pinFields(next[0], true, '2026-12-22T00:00:00.000Z').pinnedAt).toBe(now);
    expect(pinFields(next[0], false, now)).toEqual({ pinned: false, pinnedAt: null });
  });

  it('drops an unpinned thread from the Pinned tab and rolls it back on error', () => {
    const pinned = [thread('p', { pinned: true, pinnedAt: now })];
    const unpinned = applyPinFields(pinned, pinned[0], pinFields(pinned[0], false, now), InboxTabs.Pinned, false);
    expect(unpinned).toEqual([]);
    const rolledBack = applyPinFields(unpinned, pinned[0], pinned[0], InboxTabs.Pinned, false);
    expect(rolledBack).toEqual(pinned);
  });

  it('rolls back only the pin, keeping a later change to the row', () => {
    const before = list[1];
    const optimistic = applyPinFields(list, before, pinFields(before, true, now), InboxTabs.All, false);
    // A mark all as read lands while the pin is in flight.
    const read = optimistic.map((item) => ({ ...item, unreadCount: 0 }));
    const marked = read.map((item) => (item.id === 'b' ? { ...item, lastMessageBody: 'newer' } : item));
    const rolledBack = applyPinFields(marked, before, before, InboxTabs.All, false);
    expect(ids(rolledBack)).toEqual(['a', 'b']);
    expect(rolledBack[1]).toMatchObject({ pinned: false, pinnedAt: null, lastMessageBody: 'newer' });
  });

  it('does not add a thread the Unread tab would not list', () => {
    expect(upsertThread([], thread('x'), InboxTabs.Unread, false)).toEqual([]);
  });

  it('leaves an unpinned thread older than the loaded window to a later page', () => {
    const old = thread('old', { pinned: true, pinnedAt: now, lastMessageAt: '2026-11-01T00:00:00.000Z' });
    const loaded = [old, ...list];
    const unpinned = pinFields(old, false, now);
    expect(ids(applyPinFields(loaded, old, unpinned, InboxTabs.All, true))).toEqual(['a', 'b']);
    // With every page loaded it takes its place at the end.
    expect(ids(applyPinFields(loaded, old, unpinned, InboxTabs.All, false))).toEqual(['a', 'b', 'old']);
    // Inside the window it is sorted into place.
    const recent = thread('r', { pinned: true, pinnedAt: now, lastMessageAt: '2026-12-21T09:30:00.000Z' });
    expect(ids(applyPinFields([recent, ...list], recent, pinFields(recent, false, now), InboxTabs.All, true))).toEqual([
      'a',
      'r',
      'b',
    ]);
  });
});

describe('mark all as read', () => {
  const items = [thread('a', { unreadCount: 2 }), thread('b')];

  it('clears every count, and empties the Unread tab', () => {
    expect(markAllRead(items, InboxTabs.All).map((t) => t.unreadCount)).toEqual([0, 0]);
    expect(markAllRead(items, InboxTabs.Unread)).toEqual([]);
  });

  it('says all caught up, or that nothing was unread', () => {
    expect(markAllReadToastKey(3)).toBe('messaging.markAllRead.done');
    expect(markAllReadToastKey(0)).toBe('messaging.markAllRead.nothing');
  });
});

describe('inboxEmptyKey', () => {
  it('has a line for every filter combination', () => {
    for (const tab of [InboxTabs.All, InboxTabs.Unread, InboxTabs.Pinned]) {
      expect(inboxEmptyKey(tab, 'nile')).toBe('messaging.emptySearch');
    }
    expect(inboxEmptyKey(InboxTabs.Unread, ' ')).toBe('messaging.emptyUnread');
    expect(inboxEmptyKey(InboxTabs.Pinned, '')).toBe('messaging.emptyPinned');
    expect(inboxEmptyKey(InboxTabs.All, '')).toBe('messaging.empty');
  });
});

describe('inboxPageFailure', () => {
  const stale = { status: 400, code: 'VALIDATION_FAILED' };

  it('restarts once after a refused page cursor, then stops paging', () => {
    expect(inboxPageFailure(stale, 'c1', false)).toBe('restart');
    expect(inboxPageFailure(stale, 'c1', true)).toBe('stop');
  });

  it('waits for a retry after any other failure', () => {
    expect(inboxPageFailure({ status: 500, code: 'INTERNAL' }, 'c1', false)).toBe('retry');
    expect(inboxPageFailure(new Error('offline'), 'c1', true)).toBe('retry');
    expect(inboxPageFailure(stale, null, false)).toBe('retry');
  });
});

describe('lastMessageIsOwn ("You · " on the row)', () => {
  it('is true when the reader\'s own side wrote the last message', () => {
    expect(lastMessageIsOwn({ lastMessageFromSide: 'PRODUCER' }, 'PRODUCER')).toBe(true);
    expect(lastMessageIsOwn({ lastMessageFromSide: 'TALENT' }, 'TALENT')).toBe(true);
  });

  it('is false when the other side wrote it', () => {
    expect(lastMessageIsOwn({ lastMessageFromSide: 'TALENT' }, 'PRODUCER')).toBe(false);
    expect(lastMessageIsOwn({ lastMessageFromSide: 'PRODUCER' }, 'TALENT')).toBe(false);
  });

  it('is false for a system line, an empty thread, a deleted sender or an older server', () => {
    expect(lastMessageIsOwn({ lastMessageFromSide: null }, 'PRODUCER')).toBe(false);
    expect(lastMessageIsOwn({}, 'TALENT')).toBe(false);
  });
});
