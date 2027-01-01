import type { MessageView } from '../shared/dto/messaging';
import {
  bubbleActions,
  bubbleBodyKey,
  bubbleNeedsMenu,
  canDeleteMessage,
  canEditMessage,
  editRefusalEndsEditing,
  editWindowClosedReason,
  isDeletedMessage,
  isEditedMessage,
  isEditRouteMissing,
  mergeChangedMessages,
  MESSAGE_EDIT_COPY_KEYS,
  nextChangedSince,
  quoteLine,
  supportsMessageChanges,
} from './message-edit';

const ME = 'u-me';
const NOW = Date.parse('2026-12-21T10:10:00.000Z');

function msg(overrides: Partial<MessageView> & { _outgoing?: unknown; _localSanitization?: unknown } = {}) {
  return {
    id: 'm1',
    threadId: 't1',
    kind: 'USER' as const,
    body: 'Hello',
    fromId: ME,
    fromDisplayName: 'Mona',
    flagged: false,
    systemEventType: null,
    bookingId: null,
    createdAt: '2026-12-21T10:00:00.000Z',
    ...overrides,
  };
}

describe('deleted and edited', () => {
  it('reads deletedAt and editedAt, and an older server without them', () => {
    expect(isDeletedMessage(msg())).toBe(false);
    expect(isDeletedMessage(msg({ deletedAt: null }))).toBe(false);
    expect(isDeletedMessage(msg({ deletedAt: '2026-12-21T10:05:00.000Z' }))).toBe(true);
    expect(isEditedMessage(msg())).toBe(false);
    expect(isEditedMessage(msg({ editedAt: '2026-12-21T10:05:00.000Z' }))).toBe(true);
    // Deleted after an edit: "deleted", not "Edited".
    expect(
      isEditedMessage(msg({ editedAt: '2026-12-21T10:05:00.000Z', deletedAt: '2026-12-21T10:06:00.000Z' })),
    ).toBe(false);
  });

  it("shows the app's own line for a deleted message, never the server body", () => {
    expect(bubbleBodyKey(msg({ deletedAt: '2026-12-21T10:05:00.000Z' }))).toBe(MESSAGE_EDIT_COPY_KEYS.deleted);
    expect(bubbleBodyKey(msg())).toBeNull();
    const t = (key: string) => `t:${key}`;
    expect(quoteLine({ excerpt: 'This message was deleted', deleted: true }, t)).toBe(`t:${MESSAGE_EDIT_COPY_KEYS.deleted}`);
    expect(quoteLine({ excerpt: 'Are you free?' }, t)).toBe('Are you free?');
    expect(quoteLine({ excerpt: 'Are you free?', deleted: false }, t)).toBe('Are you free?');
  });
});

describe('canEditMessage', () => {
  const until = '2026-12-21T10:15:00.000Z';

  it('offers Edit on my own message while editableUntil is ahead', () => {
    expect(canEditMessage(msg({ editableUntil: until }), ME, NOW)).toBe(true);
  });

  it('never offers Edit without editableUntil (an older server) or once it has passed', () => {
    expect(canEditMessage(msg(), ME, NOW)).toBe(false);
    expect(canEditMessage(msg({ editableUntil: null }), ME, NOW)).toBe(false);
    expect(canEditMessage(msg({ editableUntil: until }), ME, Date.parse(until))).toBe(false);
    expect(canEditMessage(msg({ editableUntil: 'not a time' }), ME, NOW)).toBe(false);
  });

  it("never offers Edit on someone else's, a teammate's, a deleted, a sending or a SYSTEM message", () => {
    expect(canEditMessage(msg({ editableUntil: until, fromId: 'u-other' }), ME, NOW)).toBe(false);
    expect(canEditMessage(msg({ editableUntil: until }), null, NOW)).toBe(false);
    expect(canEditMessage(msg({ editableUntil: until, deletedAt: '2026-12-21T10:05:00.000Z' }), ME, NOW)).toBe(false);
    expect(canEditMessage(msg({ editableUntil: until, _outgoing: { status: 'sending' } }), ME, NOW)).toBe(false);
    expect(canEditMessage(msg({ editableUntil: until, kind: 'SYSTEM', fromId: null }), ME, NOW)).toBe(false);
  });
});

describe('canDeleteMessage', () => {
  it('offers Delete on my own message at any age, also from an older server', () => {
    expect(canDeleteMessage(msg(), ME)).toBe(true);
    expect(canDeleteMessage(msg({ createdAt: '2020-01-01T00:00:00.000Z' }), ME)).toBe(true);
  });

  it("never offers Delete on someone else's, a deleted or a sending message", () => {
    expect(canDeleteMessage(msg({ fromId: 'u-other' }), ME)).toBe(false);
    expect(canDeleteMessage(msg({ deletedAt: '2026-12-21T10:05:00.000Z' }), ME)).toBe(false);
    expect(canDeleteMessage(msg({ _outgoing: { status: 'failed' } }), ME)).toBe(false);
  });
});

describe('bubbleActions', () => {
  const until = '2026-12-21T10:15:00.000Z';

  it('offers Reply, Edit and Delete on my editable message in an open chat', () => {
    expect(bubbleActions(msg({ editableUntil: until }), { myUserId: ME, chatOpen: true, now: NOW })).toEqual([
      'reply',
      'edit',
      'delete',
    ]);
  });

  it('offers only Delete on my message in a closed chat', () => {
    expect(bubbleActions(msg({ editableUntil: until }), { myUserId: ME, chatOpen: false, now: NOW })).toEqual([
      'delete',
    ]);
  });

  it("offers only Reply on the other side's message, so a long press quotes at once", () => {
    const actions = bubbleActions(msg({ fromId: 'u-other' }), { myUserId: ME, chatOpen: true, now: NOW });
    expect(actions).toEqual(['reply']);
    expect(bubbleNeedsMenu(actions)).toBe(false);
    expect(bubbleNeedsMenu(['reply', 'delete'])).toBe(true);
  });

  it('offers nothing on a deleted message, a SYSTEM line or a bubble still sending', () => {
    const context = { myUserId: ME, chatOpen: true, now: NOW };
    expect(bubbleActions(msg({ deletedAt: '2026-12-21T10:05:00.000Z' }), context)).toEqual([]);
    expect(bubbleActions(msg({ kind: 'SYSTEM', fromId: null }), context)).toEqual([]);
    expect(bubbleActions(msg({ _outgoing: { status: 'sending' } }), context)).toEqual([]);
  });
});

describe('refusals', () => {
  it('reads a route missing on an older server, but not MESSAGE_NOT_FOUND', () => {
    expect(isEditRouteMissing({ status: 404, code: 'NOT_FOUND' })).toBe(true);
    expect(isEditRouteMissing({ status: 404 })).toBe(true);
    expect(isEditRouteMissing({ status: 405 })).toBe(true);
    expect(isEditRouteMissing({ status: 404, code: 'MESSAGE_NOT_FOUND' })).toBe(false);
    expect(isEditRouteMissing({ status: 409, code: 'MESSAGE_DELETED' })).toBe(false);
    expect(isEditRouteMissing(new Error('offline'))).toBe(false);
    expect(isEditRouteMissing(null)).toBe(false);
  });

  it('reads the reason the edit window closed', () => {
    expect(editWindowClosedReason({ code: 'MESSAGE_EDIT_WINDOW_CLOSED', params: { reason: 'MODERATED' } })).toBe(
      'MODERATED',
    );
    expect(editWindowClosedReason({ code: 'MESSAGE_EDIT_WINDOW_CLOSED', params: { reason: 'odd' } })).toBe('EXPIRED');
    expect(editWindowClosedReason({ code: 'MESSAGE_EDIT_WINDOW_CLOSED' })).toBe('EXPIRED');
    expect(editWindowClosedReason({ code: 'MESSAGE_DELETED' })).toBeNull();
  });

  it('ends editing only for a refusal that can never go through', () => {
    expect(editRefusalEndsEditing({ status: 409, code: 'MESSAGE_EDIT_WINDOW_CLOSED' })).toBe(true);
    expect(editRefusalEndsEditing({ status: 409, code: 'MESSAGE_DELETED' })).toBe(true);
    expect(editRefusalEndsEditing({ status: 404, code: 'MESSAGE_NOT_FOUND' })).toBe(true);
    expect(editRefusalEndsEditing({ status: 403, code: 'MESSAGE_NOT_YOURS' })).toBe(true);
    expect(editRefusalEndsEditing({ status: 404 })).toBe(true);
    expect(editRefusalEndsEditing({ status: 500 })).toBe(false);
    expect(editRefusalEndsEditing(new TypeError('Network request failed'))).toBe(false);
  });
});

describe('changedSince', () => {
  it('waits for a server that knows the fields', () => {
    expect(supportsMessageChanges([msg(), msg({ id: 'm2' })])).toBe(false);
    expect(supportsMessageChanges([msg({ editableUntil: null })])).toBe(true);
    expect(supportsMessageChanges([msg({ deletedAt: null })])).toBe(true);
    expect(supportsMessageChanges([])).toBe(false);
  });

  it("moves the cursor to the latest server time it has seen, never back", () => {
    expect(nextChangedSince(null, [])).toBeNull();
    const list = [
      msg({ id: 'a', createdAt: '2026-12-21T10:00:00.000Z' }),
      msg({ id: 'b', createdAt: '2026-12-21T09:00:00.000Z', editedAt: '2026-12-21T10:02:00.000Z' }),
    ];
    expect(nextChangedSince(null, list)).toBe('2026-12-21T10:02:00.000Z');
    expect(nextChangedSince('2026-12-21T11:00:00.000Z', list)).toBe('2026-12-21T11:00:00.000Z');
    expect(nextChangedSince('2026-12-21T10:01:00.000Z', [msg({ deletedAt: '2026-12-21T10:03:00.000Z' })])).toBe(
      '2026-12-21T10:03:00.000Z',
    );
  });
});

describe('mergeChangedMessages', () => {
  it('replaces a loaded message with its changed copy, keeping its list key', () => {
    const list = [msg({ id: 'm2', body: 'Second' }), { ...msg({ id: 'm1', body: 'Helo' }), _clientKey: 'local-1' }];
    const edited = msg({ id: 'm1', body: 'Hello', editedAt: '2026-12-21T10:05:00.000Z' });
    const merged = mergeChangedMessages(list, [edited]);
    expect(merged[1]).toMatchObject({ id: 'm1', body: 'Hello', editedAt: edited.editedAt, _clientKey: 'local-1' });
    expect(merged[0]).toBe(list[0]);
  });

  it("drops the send's redaction note once the words changed", () => {
    const list = [msg({ _localSanitization: { detected: ['PHONE'], blocked: false } })];
    const deleted = msg({ deletedAt: '2026-12-21T10:05:00.000Z', body: 'This message was deleted', flagged: false });
    const merged = mergeChangedMessages(list, [deleted]);
    expect(merged[0]).not.toHaveProperty('_localSanitization');
    expect(isDeletedMessage(merged[0])).toBe(true);
  });

  it('keeps the redaction note when the copy is the same words', () => {
    const list = [msg({ _localSanitization: { detected: ['PHONE'], blocked: false } })];
    const merged = mergeChangedMessages(list, [msg({ editableUntil: '2026-12-21T10:15:00.000Z' })]);
    expect(merged[0]).toHaveProperty('_localSanitization');
  });

  it('updates a quote of the changed message: deleted, or the new excerpt', () => {
    const quote = { id: 'm1', kind: 'USER' as const, fromId: 'u-other', fromSide: 'PRODUCER' as const, excerpt: 'Helo' };
    const list = [msg({ id: 'r1', replyTo: quote }), msg({ id: 'm1', fromId: 'u-other', body: 'Helo' })];
    const edited = mergeChangedMessages(list, [
      msg({ id: 'm1', fromId: 'u-other', body: 'Hello   there', editedAt: '2026-12-21T10:05:00.000Z' }),
    ]);
    expect(edited[0].replyTo?.excerpt).toBe('Hello there');
    const deleted = mergeChangedMessages(edited, [
      msg({ id: 'm1', fromId: 'u-other', body: 'This message was deleted', deletedAt: '2026-12-21T10:06:00.000Z' }),
    ]);
    expect(deleted[0].replyTo).toMatchObject({ id: 'm1', deleted: true });
  });

  it('never lets an older copy or an edit undo a deletion', () => {
    const list = [msg({ deletedAt: '2026-12-21T10:06:00.000Z', body: 'This message was deleted' })];
    const stale = mergeChangedMessages(list, [msg({ body: 'Hello', editedAt: '2026-12-21T10:05:00.000Z' })]);
    expect(stale).toBe(list);
    const older = [msg({ body: 'v2', editedAt: '2026-12-21T10:06:00.000Z' })];
    expect(mergeChangedMessages(older, [msg({ body: 'v1', editedAt: '2026-12-21T10:05:00.000Z' })])).toBe(older);
  });

  it('leaves unloaded messages and bubbles still sending alone, and returns the same list when nothing changed', () => {
    const list = [msg({ id: 'm1', _outgoing: { status: 'sending' } })];
    expect(mergeChangedMessages(list, [msg({ id: 'm1', body: 'x', editedAt: '2026-12-21T10:05:00.000Z' })])).toBe(list);
    expect(mergeChangedMessages(list, [msg({ id: 'elsewhere', editedAt: '2026-12-21T10:05:00.000Z' })])).toBe(list);
    expect(mergeChangedMessages(list, [])).toBe(list);
  });
});
