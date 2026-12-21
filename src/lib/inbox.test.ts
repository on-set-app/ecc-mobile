import type { ThreadView } from '../shared/dto/messaging';
import {
  compareInbox,
  inboxEmptyCopy,
  inboxQuery,
  InboxTabs,
  markAllRead,
  markAllReadToastKey,
  shouldRestartInbox,
  threadSearchParam,
  upsertThread,
  withPin,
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
});

describe('inboxQuery', () => {
  const page = { limit: 20 };

  it('maps All, Unread and Pinned to no filter, unread=true and pinned=true', () => {
    expect(inboxQuery(InboxTabs.All, '', page)).toEqual({ limit: 20 });
    expect(inboxQuery(InboxTabs.Unread, '', page)).toEqual({ limit: 20, unread: true });
    expect(inboxQuery(InboxTabs.Pinned, '', page)).toEqual({ limit: 20, pinned: true, state: 'all' });
  });

  it('sends a trimmed search, which also reaches closed threads', () => {
    expect(inboxQuery(InboxTabs.Unread, '  giza ', page)).toEqual({
      limit: 20,
      unread: true,
      q: 'giza',
      state: 'all',
    });
    expect(inboxQuery(InboxTabs.All, '   ', page)).toEqual({ limit: 20 });
  });

  it('passes the page cursor through', () => {
    expect(inboxQuery(InboxTabs.All, '', { limit: 20, cursor: 'c1' })).toEqual({ limit: 20, cursor: 'c1' });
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
    const next = upsertThread(list, withPin(list[1], true, now), InboxTabs.All);
    expect(ids(next)).toEqual(['b', 'a']);
    expect(next[0]).toMatchObject({ pinned: true, pinnedAt: now });
    const again = withPin(next[0], true, '2026-12-22T00:00:00.000Z');
    expect(again.pinnedAt).toBe(now);
  });

  it('drops an unpinned thread from the Pinned tab and rolls it back on error', () => {
    const pinned = [thread('p', { pinned: true, pinnedAt: now })];
    const unpinned = upsertThread(pinned, withPin(pinned[0], false, now), InboxTabs.Pinned);
    expect(unpinned).toEqual([]);
    const rolledBack = upsertThread(unpinned, pinned[0], InboxTabs.Pinned);
    expect(rolledBack).toEqual(pinned);
  });

  it('takes the server answer in place of the optimistic thread', () => {
    const optimistic = upsertThread(list, withPin(list[1], true, now), InboxTabs.All);
    const server = { ...optimistic[0], pinnedAt: '2026-12-21T12:00:01.000Z' };
    expect(upsertThread(optimistic, server, InboxTabs.All)[0].pinnedAt).toBe('2026-12-21T12:00:01.000Z');
  });

  it('does not add a thread the Unread tab would not list', () => {
    expect(upsertThread([], thread('x'), InboxTabs.Unread)).toEqual([]);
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

describe('inboxEmptyCopy', () => {
  it('has a state for every filter combination', () => {
    for (const tab of [InboxTabs.All, InboxTabs.Unread, InboxTabs.Pinned]) {
      expect(inboxEmptyCopy(tab, 'nile', false).titleKey).toBe('messaging.emptySearch.title');
    }
    expect(inboxEmptyCopy(InboxTabs.Unread, ' ', false).titleKey).toBe('messaging.emptyUnread.title');
    expect(inboxEmptyCopy(InboxTabs.Pinned, '', true).titleKey).toBe('messaging.emptyPinned.title');
    expect(inboxEmptyCopy(InboxTabs.All, '', false)).toEqual({
      titleKey: 'messaging.empty',
      hintKey: 'messaging.emptyHint',
    });
    expect(inboxEmptyCopy(InboxTabs.All, '', true).hintKey).toBe('messaging.emptyHintProducer');
  });
});

describe('shouldRestartInbox', () => {
  const stale = { status: 400, code: 'VALIDATION_FAILED' };

  it('restarts once after a refused page cursor', () => {
    expect(shouldRestartInbox(stale, 'c1', false)).toBe(true);
    expect(shouldRestartInbox(stale, 'c1', true)).toBe(false);
  });

  it('ignores first pages and other failures', () => {
    expect(shouldRestartInbox(stale, null, false)).toBe(false);
    expect(shouldRestartInbox({ status: 500, code: 'INTERNAL' }, 'c1', false)).toBe(false);
    expect(shouldRestartInbox(new Error('offline'), 'c1', false)).toBe(false);
  });
});
