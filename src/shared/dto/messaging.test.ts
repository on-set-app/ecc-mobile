import {
  EditMessageInputSchema,
  ListMessagesQuery,
  ListThreadsQuery,
  MarkAllThreadsReadResultSchema,
  MessageView,
  SendMessageInput,
  ThreadView,
} from './messaging';

const thread = {
  id: 't1',
  state: 'OPEN',
  conversationStatus: 'PENDING',
  closedAt: null,
  lastMessageAt: '2026-12-21T10:00:00.000Z',
  unreadCount: 0,
  lastMessageBody: 'Hi',
  lastMessageKind: 'USER',
  counterparty: { displayName: 'Nile Studios', avatarUrl: null, role: 'PRODUCER', verified: true },
  context: {
    applicationId: 'a1',
    roleId: 'r1',
    roleTitle: 'Lead',
    projectId: 'p1',
    projectTitle: 'Giza',
    shootStart: null,
    shootEnd: null,
    shootMode: 'RANGE',
    shootDays: [],
    projectCity: null,
  },
};

const message = {
  id: 'm1',
  threadId: 't1',
  kind: 'USER',
  body: 'Yes',
  fromId: 'u1',
  fromDisplayName: 'Mona',
  flagged: false,
  systemEventType: null,
  bookingId: null,
  createdAt: '2026-12-21T10:00:00.000Z',
};

describe('messaging DTOs (UX B2)', () => {
  it('still parses a thread and a message from a server without pins or replies', () => {
    expect(ThreadView.parse(thread).pinned).toBeUndefined();
    expect(MessageView.parse(message).replyTo).toBeUndefined();
  });

  it('parses the caller pin and a reply quote', () => {
    const pinned = ThreadView.parse({ ...thread, pinned: true, pinnedAt: '2026-12-21T11:00:00.000Z' });
    expect(pinned.pinned).toBe(true);
    expect(ThreadView.parse({ ...thread, pinned: false, pinnedAt: null }).pinnedAt).toBeNull();
    const reply = MessageView.parse({
      ...message,
      replyTo: { id: 'm0', kind: 'USER', fromId: null, fromSide: null, excerpt: 'Are you free?' },
    });
    expect(reply.replyTo?.excerpt).toBe('Are you free?');
    expect(MessageView.parse({ ...message, replyTo: null }).replyTo).toBeNull();
  });

  it('reads the inbox filters as the server does', () => {
    const query = ListThreadsQuery.parse({ unread: 'true', pinned: 'false', q: '  nile ' });
    expect(query).toMatchObject({ unread: true, pinned: false, q: 'nile', limit: 20 });
    expect(ListThreadsQuery.safeParse({ unread: 'yes' }).success).toBe(false);
    expect(ListThreadsQuery.safeParse({ q: 'a'.repeat(101) }).success).toBe(false);
  });

  it('bounds the reply target id', () => {
    expect(SendMessageInput.safeParse({ body: 'Hi', replyToMessageId: 'm1' }).success).toBe(true);
    expect(SendMessageInput.safeParse({ body: 'Hi', replyToMessageId: null }).success).toBe(true);
    expect(SendMessageInput.safeParse({ body: 'Hi', replyToMessageId: '' }).success).toBe(false);
    expect(SendMessageInput.safeParse({ body: 'Hi', replyToMessageId: 'x'.repeat(65) }).success).toBe(false);
  });

  it('parses the mark-all-read answer', () => {
    expect(MarkAllThreadsReadResultSchema.parse({ count: 0 })).toEqual({ count: 0 });
  });

  it('parses edit and delete fields, and a message from an older server without them', () => {
    const old = MessageView.parse(message);
    expect(old.editedAt).toBeUndefined();
    expect(old.deletedAt).toBeUndefined();
    expect(old.editableUntil).toBeUndefined();
    const edited = MessageView.parse({
      ...message,
      editedAt: '2026-12-21T10:05:00.000Z',
      deletedAt: null,
      editableUntil: '2026-12-21T10:15:00.000Z',
    });
    expect(edited.editableUntil).toBe('2026-12-21T10:15:00.000Z');
    const quoted = MessageView.parse({
      ...message,
      replyTo: { id: 'm0', kind: 'USER', fromId: 'u2', fromSide: 'PRODUCER', excerpt: 'This message was deleted', deleted: true },
    });
    expect(quoted.replyTo?.deleted).toBe(true);
  });

  it('takes changedSince as a time and bounds the edited text', () => {
    expect(ListMessagesQuery.parse({ changedSince: '2026-12-21T10:00:00.000Z' }).changedSince).toBe(
      '2026-12-21T10:00:00.000Z',
    );
    expect(ListMessagesQuery.safeParse({ changedSince: 'yesterday' }).success).toBe(false);
    expect(EditMessageInputSchema.safeParse({ body: '  ' }).success).toBe(false);
    expect(EditMessageInputSchema.safeParse({ body: 'x'.repeat(2001) }).success).toBe(false);
    expect(EditMessageInputSchema.parse({ body: ' Fixed ' }).body).toBe('Fixed');
  });
});
