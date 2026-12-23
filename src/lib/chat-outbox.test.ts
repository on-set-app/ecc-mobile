import type { MessageQuote, MessageView } from '../shared/dto/messaging';
import {
  addOutgoing,
  admitPolled,
  chatItemKey,
  markFailed,
  mergePolled,
  newClientKey,
  optimisticMessage,
  removeOutgoing,
  retryOutgoing,
  settleSent,
  syncOutgoing,
  withOutgoing,
  type ChatItem,
} from './chat-outbox';

const ME = 'user-me';
const THEM = 'user-them';
const THREAD = 'thread-1';
const T0 = new Date('2026-12-23T10:00:00.000Z');
const at = (s: number) => new Date(T0.getTime() + s * 1000);

const server = (id: string, body: string, fromId: string, s = 0): MessageView => ({
  id,
  threadId: THREAD,
  kind: 'USER',
  body,
  fromId,
  fromDisplayName: null,
  flagged: false,
  systemEventType: null,
  bookingId: null,
  createdAt: at(s).toISOString(),
  replyTo: null,
});

/** The id a bubble was sent with. */
const cid = (key: string) => `cid-${key}-0000`;
/** The server's stored copy of a bubble, carrying its id back. */
const stored = (id: string, key: string, body: string, s = 0): MessageView => ({
  ...server(id, body, ME, s),
  clientMessageId: cid(key),
});

const pending = (key: string, body: string, s = 0, quote: MessageQuote | null = null): ChatItem =>
  optimisticMessage({
    clientKey: key, threadId: THREAD, body, quote, fromId: ME, fromSide: 'TALENT', clientMessageId: cid(key), now: at(s),
  });

const ids = (list: readonly ChatItem[]) => list.map((m) => m.id);

describe('a sent message shows at once', () => {
  it('as the newest bubble, mine, sending', () => {
    const before = [server('m1', 'Hello', THEM)];
    const list = addOutgoing(before, pending('local-a', 'Hi there', 5));
    expect(ids(list)).toEqual(['local-a', 'm1']);
    expect(list[0]).toMatchObject({ kind: 'USER', fromId: ME, fromSide: 'TALENT', body: 'Hi there' });
    expect(list[0]._outgoing?.status).toBe('sending');
  });

  it('carries the quote, as the reply will', () => {
    const quote: MessageQuote = { id: 'm1', kind: 'USER', fromId: THEM, fromSide: 'PRODUCER', excerpt: 'Hello' };
    const item = pending('local-a', 'Yes', 5, quote);
    expect(item.replyTo).toEqual(quote);
    expect(item._outgoing?.quote).toEqual(quote);
  });

  it('gets keys no server id takes, never the same twice', () => {
    const a = newClientKey(1);
    const b = newClientKey(1);
    expect(a).not.toBe(b);
    expect(a.startsWith('local-')).toBe(true);
  });
});

describe('success', () => {
  it('turns the bubble into the server copy in place, keeping its key and the redaction report', () => {
    const list = addOutgoing([server('m1', 'Hello', THEM)], pending('local-a', 'call 0100', 5));
    const settled = settleSent(list, 'local-a', {
      ...server('m2', 'call •••', ME, 5),
      flagged: true,
      _localSanitization: { detected: ['PHONE'], blocked: false },
    });
    expect(ids(settled)).toEqual(['m2', 'm1']);
    expect(settled[0]._outgoing).toBeUndefined();
    expect(settled[0]._localSanitization?.detected).toEqual(['PHONE']);
    expect(chatItemKey(settled[0])).toBe('local-a');
  });

  it('drops the bubble when a reload already listed the server copy', () => {
    const list: ChatItem[] = [pending('local-a', 'Hi', 5), server('m2', 'Hi', ME, 5), server('m1', 'Hello', THEM)];
    expect(ids(settleSent(list, 'local-a', server('m2', 'Hi', ME, 5)))).toEqual(['m2', 'm1']);
  });
});

describe('failure and retry', () => {
  it('keeps a failed bubble where it was', () => {
    const list = addOutgoing([server('m1', 'Hello', THEM)], pending('local-a', 'Hi', 5));
    const failed = markFailed(list, 'local-a');
    expect(ids(failed)).toEqual(['local-a', 'm1']);
    expect(failed[0]._outgoing?.status).toBe('failed');
  });

  it('Try again sends the same words and quote from the end of the conversation', () => {
    const quote: MessageQuote = { id: 'm1', kind: 'USER', fromId: THEM, fromSide: 'PRODUCER', excerpt: 'Hello' };
    let list = addOutgoing([server('m1', 'Hello', THEM)], pending('local-a', 'Yes', 5, quote));
    list = markFailed(list, 'local-a');
    list = mergePolled(list, [server('m3', 'Are you there?', THEM, 30)]);
    list = retryOutgoing(list, 'local-a', at(60));
    expect(ids(list)).toEqual(['local-a', 'm3', 'm1']);
    // The same id as the first try.
    expect(list[0]._outgoing).toEqual({ status: 'sending', body: 'Yes', quote, clientMessageId: cid('local-a') });
    expect(list[0].createdAt).toBe(at(60).toISOString());
  });

  it('Remove takes only the failed bubble away', () => {
    const list = markFailed(addOutgoing([server('m1', 'Hello', THEM)], pending('local-a', 'Hi', 5)), 'local-a');
    expect(ids(removeOutgoing(list, 'local-a'))).toEqual(['m1']);
    // A settled message keeps its key but is no longer removable.
    const settled = settleSent(addOutgoing([], pending('local-b', 'Yo', 6)), 'local-b', server('m9', 'Yo', ME, 6));
    expect(ids(removeOutgoing(settled, 'local-b'))).toEqual(['m9']);
  });
});

describe('matching by clientMessageId', () => {
  it('a poll turns a sending bubble into its stored copy (a lost answer), and shows theirs', () => {
    const outbox = [pending('local-a', 'Hi', 5)];
    const page = [stored('m3', 'local-a', 'Hi', 5), server('m2', 'Wait', THEM, 4), server('m1', 'Hello', THEM)];
    const { admitted, claimed } = admitPolled(page, new Set(['m1']), ME, outbox);
    expect(admitted.map((m) => m.id)).toEqual(['m2']);
    expect(claimed).toEqual([{ clientKey: 'local-a', message: page[0] }]);
    // The bubble becomes it in place: shown once, its key kept.
    let list = addOutgoing([server('m1', 'Hello', THEM)], outbox[0]);
    list = mergePolled(settleSent(list, 'local-a', claimed[0].message), admitted);
    expect(ids(list)).toEqual(['m2', 'm3', 'm1']);
    expect(chatItemKey(list[1])).toBe('local-a');
    // The send's own answer later finds nothing left to settle.
    expect(ids(settleSent(list, 'local-a', claimed[0].message))).toEqual(['m2', 'm3', 'm1']);
  });

  it('a failed bubble whose copy a poll brings is sent, whatever the words became (redaction)', () => {
    const outbox = markFailed([pending('local-a', 'call 0100 123', 5)], 'local-a');
    const copy = { ...stored('m3', 'local-a', 'call •••', 6), flagged: true };
    const { admitted, claimed } = admitPolled([copy], new Set(), ME, outbox);
    expect(admitted).toEqual([]);
    expect(claimed.map((c) => c.clientKey)).toEqual(['local-a']);
  });

  it('my own message from another device (another id) shows even while one of mine is sending', () => {
    const outbox = [pending('local-a', 'Hi', 5)];
    const other = { ...server('m4', 'From my laptop', ME, 6), clientMessageId: 'laptop-1234' };
    expect(admitPolled([other], new Set(), ME, outbox).admitted.map((m) => m.id)).toEqual(['m4']);
  });

  it('the same words under another id are another message, not this bubble', () => {
    const outbox = markFailed([pending('local-a', 'ok', 5)], 'local-a');
    const other = { ...server('m5', 'ok', ME, 6), clientMessageId: 'another-id-1' };
    const { admitted, claimed } = admitPolled([other], new Set(), ME, outbox);
    expect(claimed).toEqual([]);
    expect(admitted.map((m) => m.id)).toEqual(['m5']);
  });

  it('a reload claims sending and failed bubbles whose copies it lists, and keeps the rest', () => {
    const outbox: ChatItem[] = [
      pending('local-c', 'Third', 12),
      pending('local-b', 'Second', 10),
      markFailed([pending('local-a', 'First', 5)], 'local-a')[0],
    ];
    const page = [stored('m4', 'local-b', 'Second', 10), stored('m3', 'local-a', 'First', 6), server('m1', 'Hello', THEM)];
    const { list, claimed } = withOutgoing(page, outbox, THREAD, ME);
    expect(ids(list)).toEqual(['local-c', 'm4', 'm3', 'm1']);
    expect(claimed.map((c) => [c.clientKey, c.message.id])).toEqual([['local-b', 'm4'], ['local-a', 'm3']]);
  });
});

describe('an older server (no clientMessageId back): matched by the words', () => {
  it('a poll holds back my own message while one of mine is sending, but shows theirs', () => {
    const page = [server('m3', 'Hi', ME, 5), server('m2', 'Wait', THEM, 4), server('m1', 'Hello', THEM)];
    const { admitted, claimed } = admitPolled(page, new Set(['m1']), ME, [pending('local-a', 'Hi', 5)]);
    expect(admitted.map((m) => m.id)).toEqual(['m2']);
    expect(claimed).toEqual([]);
  });

  it('the send answer after a held poll shows the message once', () => {
    const known = new Set(['m1']);
    let list = addOutgoing([server('m1', 'Hello', THEM)], pending('local-a', 'Hi', 5));
    const first = admitPolled([server('m3', 'Hi', ME, 5), server('m1', 'Hello', THEM)], known, ME, [list[0]]);
    list = mergePolled(list, first.admitted);
    list = settleSent(list, 'local-a', server('m3', 'Hi', ME, 5));
    known.add('m3');
    // The next poll, nothing sending: already known.
    expect(admitPolled([server('m3', 'Hi', ME, 5)], known, ME, []).admitted).toEqual([]);
    expect(ids(list)).toEqual(['m3', 'm1']);
  });

  it('a failed bubble whose words then arrive from the server is claimed by that copy', () => {
    const outbox = markFailed([pending('local-a', 'Hi', 5)], 'local-a');
    const { admitted, claimed } = admitPolled([server('m3', 'Hi', ME, 6)], new Set(['m1']), ME, outbox);
    expect(admitted).toEqual([]);
    expect(claimed.map((c) => [c.clientKey, c.message.id])).toEqual([['local-a', 'm3']]);
  });

  it('an older message with the same words is not the failed one', () => {
    const outbox = markFailed([pending('local-a', 'ok', 3600)], 'local-a');
    const { admitted, claimed } = admitPolled([server('m0', 'ok', ME, 0)], new Set(), ME, outbox);
    expect(claimed).toEqual([]);
    expect(admitted.map((m) => m.id)).toEqual(['m0']);
  });

  it('a reload keeps bubbles still on this device and hides the copy of a sending one', () => {
    const outbox: ChatItem[] = [
      pending('local-b', 'Second', 10),
      markFailed([pending('local-a', 'First', 5)], 'local-a')[0],
    ];
    const reloaded = withOutgoing(
      [server('m3', 'Second', ME, 10), server('m2', 'Wait', THEM, 8), server('m1', 'Hello', THEM)],
      outbox,
      THREAD,
      ME,
    );
    expect(ids(reloaded.list)).toEqual(['local-b', 'local-a', 'm2', 'm1']);
    expect(reloaded.claimed).toEqual([]);
    // Its answer then swaps the copy in.
    expect(ids(settleSent(reloaded.list, 'local-b', server('m3', 'Second', ME, 10)))).toEqual([
      'm3',
      'local-a',
      'm2',
      'm1',
    ]);
  });

  it('a reload claims a failed bubble the server has, and leaves out another thread\'s bubbles', () => {
    const outbox: ChatItem[] = [
      markFailed([pending('local-a', 'First', 5)], 'local-a')[0],
      { ...pending('local-x', 'Elsewhere', 5), threadId: 'thread-2' },
    ];
    const reloaded = withOutgoing([server('m3', 'First', ME, 6)], outbox, THREAD, ME);
    expect(ids(reloaded.list)).toEqual(['m3']);
    expect(reloaded.claimed.map((c) => c.clientKey)).toEqual(['local-a']);
  });
});

describe('order', () => {
  it('messages sent one after another stay in the order sent, whatever answers', () => {
    let list: ChatItem[] = [server('m1', 'Hello', THEM)];
    list = addOutgoing(list, pending('local-a', 'One', 5));
    list = addOutgoing(list, pending('local-b', 'Two', 6));
    list = addOutgoing(list, pending('local-c', 'Three', 7));
    list = settleSent(list, 'local-a', server('m2', 'One', ME, 5));
    list = markFailed(list, 'local-b');
    list = settleSent(list, 'local-c', server('m4', 'Three', ME, 7));
    expect(list.map((m) => m.body)).toEqual(['Three', 'Two', 'One', 'Hello']);
  });

  it('their message from a poll lands after mine that is still sending', () => {
    let list = addOutgoing([server('m1', 'Hello', THEM)], pending('local-a', 'Hi', 5));
    list = mergePolled(list, admitPolled([server('m2', 'Hey', THEM, 6)], new Set(['m1']), ME, [list[0]]).admitted);
    expect(list.map((m) => m.body)).toEqual(['Hey', 'Hi', 'Hello']);
  });
});

describe('the screen follows the thread\'s outbox', () => {
  it('adds new bubbles at the end, takes state changes, and drops what the outbox let go', () => {
    const a = pending('local-a', 'One', 5);
    const b = pending('local-b', 'Two', 6);
    let list: ChatItem[] = [server('m1', 'Hello', THEM)];
    list = syncOutgoing(list, [b, a]);
    expect(ids(list)).toEqual(['local-b', 'local-a', 'm1']);
    list = syncOutgoing(list, [b, markFailed([a], 'local-a')[0]]);
    expect(list[1]._outgoing?.status).toBe('failed');
    // Sent: swapped for the server copy first, then the outbox no longer holds it.
    list = syncOutgoing(settleSent(list, 'local-b', server('m2', 'Two', ME, 6)), [markFailed([a], 'local-a')[0]]);
    expect(ids(list)).toEqual(['m2', 'local-a', 'm1']);
    // Removed.
    expect(ids(syncOutgoing(list, []))).toEqual(['m2', 'm1']);
  });

  it('moves a bubble sending again after Try again to the end', () => {
    const failed = markFailed([pending('local-a', 'One', 5)], 'local-a')[0];
    const list: ChatItem[] = [server('m3', 'Later', THEM, 30), failed, server('m1', 'Hello', THEM)];
    const again = retryOutgoing([failed], 'local-a', at(60));
    expect(ids(syncOutgoing(list, again))).toEqual(['local-a', 'm3', 'm1']);
  });
});
