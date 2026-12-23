import { ApiError } from '../lib/api';
import { optimisticMessage, withOutgoing, type ChatItem } from '../lib/chat-outbox';
import { sendThreadMessage } from '../lib/messaging-client';
import type { TokenPair } from '../shared/dto/auth';
import type { MessageView, SendMessageResult } from '../shared/dto/messaging';
import {
  clearChatSends,
  isClientIdReused,
  isSendingIn,
  newClientMessageId,
  outgoingFor,
  refusalPlan,
  removeChatMessage,
  retryChatMessage,
  sendChatMessage,
  settleChatMessage,
  subscribeChatSends,
  type SendsChange,
} from './chat-sends';
import { clearSession, setSession } from './session';

// =============================================================================
// Sends live outside the chat screen, per account and thread
// (src/store/chat-sends.ts).
// =============================================================================

jest.mock('@react-native-async-storage/async-storage', () => {
  const store = new Map<string, string>();
  return { __esModule: true, default: {
    getItem: jest.fn(async (key: string) => store.get(key) ?? null),
    setItem: jest.fn(async (key: string, value: string) => { store.set(key, value); }),
    removeItem: jest.fn(async (key: string) => { store.delete(key); }),
  } };
});
jest.mock('../lib/api', () => ({
  ApiError: class extends Error {
    status: number;
    code?: string;
    params?: unknown;
    constructor(status: number, code?: string, message = 'test error', _detail?: string, params?: unknown) {
      super(message); this.status = status; this.code = code; this.params = params;
    }
  },
  // The session's profile check: always "present".
  apiRequest: jest.fn(async () => ({})),
}));
jest.mock('../lib/messaging-client', () => ({ sendThreadMessage: jest.fn() }));
let mockUuids = 0;
jest.mock('expo', () => ({ uuid: { v4: () => `00000000-0000-4000-8000-${String(++mockUuids).padStart(12, '0')}` } }));
jest.mock('../lib/legacy-takes-device', () => ({ clearLegacyTakes: jest.fn(() => false) }));

const send = jest.mocked(sendThreadMessage);
const ME = 'user-me';
const pair = (id: string): TokenPair => ({
  accessToken: `access-${id}`, refreshToken: `refresh-${id}`,
  user: { id, role: 'TALENT', roleConfirmed: true },
} as TokenPair);
const settle = async () => { for (let i = 0; i < 3; i += 1) await new Promise((resolve) => setTimeout(resolve, 0)); };

let n = 0;
function bubble(threadId: string, body: string): ChatItem {
  n += 1;
  return optimisticMessage({
    clientKey: `local-${n}`, threadId, body, quote: null, fromId: ME, fromSide: 'TALENT', clientMessageId: newClientMessageId(),
  });
}
const serverCopy = (threadId: string, id: string, body: string): MessageView => ({
  id, threadId, kind: 'USER', body, fromId: ME, fromDisplayName: null, flagged: false,
  systemEventType: null, bookingId: null, createdAt: new Date().toISOString(), replyTo: null,
});
/** A send that answers when the test says so. */
function held() {
  let answer!: (value: SendMessageResult) => void;
  let refuse!: (err: unknown) => void;
  send.mockImplementationOnce(() => new Promise<SendMessageResult>((resolve, reject) => { answer = resolve; refuse = reject; }));
  return { answer: (v: SendMessageResult) => answer(v), refuse: (e: unknown) => refuse(e) };
}

beforeEach(async () => {
  send.mockReset();
  await clearSession();
  await setSession(pair(ME));
  await settle();
  clearChatSends();
});

test('a send that fails after the chat was left is there, failed, on return', async () => {
  const call = held();
  const item = bubble('thread-a', 'See you at 8');
  sendChatMessage(ME, item);
  await settle();
  // The screen is gone: nobody listens.
  call.refuse(new Error('offline'));
  await settle();
  const outbox = outgoingFor(ME, 'thread-a');
  expect(outbox.map((m) => m._outgoing?.status)).toEqual(['failed']);
  // Coming back: the reload shows it with the server's messages, ready for Try again or Remove.
  const shown = withOutgoing([serverCopy('thread-a', 'm1', 'Hello')], outbox, 'thread-a', ME).list;
  expect(shown.map((m) => m.body)).toEqual(['See you at 8', 'Hello']);
  send.mockResolvedValueOnce({ message: serverCopy('thread-a', 'm2', 'See you at 8'), sanitization: null });
  retryChatMessage(ME, 'thread-a', item._clientKey ?? '');
  expect(isSendingIn(ME, 'thread-a')).toBe(true);
  await settle();
  expect(outgoingFor(ME, 'thread-a')).toEqual([]);
  expect(send).toHaveBeenLastCalledWith('thread-a', { body: 'See you at 8', clientMessageId: item._outgoing?.clientMessageId });
});

test('a send that succeeds after the chat was left just leaves the outbox', async () => {
  send.mockResolvedValueOnce({ message: serverCopy('thread-a', 'm2', 'Hi'), sanitization: null });
  sendChatMessage(ME, bubble('thread-a', 'Hi'));
  await settle();
  expect(outgoingFor(ME, 'thread-a')).toEqual([]);
});

test('Remove takes a failed message away', async () => {
  send.mockRejectedValueOnce(new Error('offline'));
  const item = bubble('thread-a', 'Hi');
  sendChatMessage(ME, item);
  await settle();
  removeChatMessage(ME, 'thread-a', item._clientKey ?? '');
  expect(outgoingFor(ME, 'thread-a')).toEqual([]);
});

test('signing out clears the outbox, and an answer after it adds nothing back', async () => {
  send.mockRejectedValueOnce(new Error('offline'));
  sendChatMessage(ME, bubble('thread-a', 'Failed one'));
  await settle();
  const call = held();
  sendChatMessage(ME, bubble('thread-b', 'Still sending'));
  await settle();
  await clearSession();
  expect(outgoingFor(ME, 'thread-a')).toEqual([]);
  expect(outgoingFor(ME, 'thread-b')).toEqual([]);
  call.refuse(new Error('offline'));
  await settle();
  expect(outgoingFor(ME, 'thread-b')).toEqual([]);
});

test('another account signing in clears the outbox, and never sees the first one\'s', async () => {
  send.mockRejectedValueOnce(new Error('offline'));
  sendChatMessage(ME, bubble('thread-a', 'Mine'));
  await settle();
  await setSession(pair('someone-else'));
  await settle();
  expect(outgoingFor(ME, 'thread-a')).toEqual([]);
  expect(outgoingFor('someone-else', 'thread-a')).toEqual([]);
});

test('a refusal after the screen moved to another thread stays a failed bubble in its own thread', async () => {
  const changes: SendsChange[] = [];
  const stop = subscribeChatSends((change) => changes.push(change));
  const call = held();
  sendChatMessage(ME, bubble('thread-a', '01001234567'));
  await settle();
  call.refuse(new ApiError(422, 'MESSAGE_ONLY_CONTACT', 'only contact'));
  await settle();
  stop();
  const refused = changes.find((c) => c.outcome?.type === 'failed');
  expect(refused?.threadId).toBe('thread-a');
  // The screen now shows thread B, its composer empty: nothing goes there.
  const drafts: Record<string, string> = { 'thread-b': '' };
  expect(refusalPlan(refused as SendsChange, 'thread-b', (t) => drafts[t] ?? '')).toEqual({ kind: 'none' });
  expect(outgoingFor(ME, 'thread-a').map((m) => [m.body, m._outgoing?.status])).toEqual([['01001234567', 'failed']]);
  expect(outgoingFor(ME, 'thread-b')).toEqual([]);
  // Still on thread A, the words go back to A's composer (with the quote).
  expect(refusalPlan(refused as SendsChange, 'thread-a', () => '')).toEqual({ kind: 'to-composer', keepQuote: true });
  // ...unless something new is typed there already.
  expect(refusalPlan(refused as SendsChange, 'thread-a', () => 'new words')).toEqual({ kind: 'stay-failed' });
});

test('a closed thread\'s refusal closes it only when it is on screen', async () => {
  const changes: SendsChange[] = [];
  const stop = subscribeChatSends((change) => changes.push(change));
  send.mockRejectedValueOnce(new ApiError(409, 'THREAD_CLOSED', 'closed'));
  sendChatMessage(ME, bubble('thread-a', 'Hello?'));
  await settle();
  stop();
  const refused = changes.find((c) => c.outcome?.type === 'failed') as SendsChange;
  expect(refusalPlan(refused, 'thread-a', () => '')).toEqual({ kind: 'close' });
  expect(refusalPlan(refused, 'thread-b', () => '')).toEqual({ kind: 'none' });
});

test('each thread has its own queue: one waits on nothing from another, and keeps its order', async () => {
  const a1 = held();
  sendChatMessage(ME, bubble('thread-a', 'A one'));
  send.mockResolvedValueOnce({ message: serverCopy('thread-b', 'b1', 'B one'), sanitization: null });
  sendChatMessage(ME, bubble('thread-b', 'B one'));
  await settle();
  // B went while A's first is still on its way.
  expect(send.mock.calls.map((c) => c[1].body)).toEqual(['A one', 'B one']);
  expect(outgoingFor(ME, 'thread-b')).toEqual([]);
  // A's second waits for A's first.
  send.mockResolvedValueOnce({ message: serverCopy('thread-a', 'a2', 'A two'), sanitization: null });
  sendChatMessage(ME, bubble('thread-a', 'A two'));
  await settle();
  expect(send.mock.calls.map((c) => c[1].body)).toEqual(['A one', 'B one']);
  a1.answer({ message: serverCopy('thread-a', 'a1', 'A one'), sanitization: null });
  await settle();
  expect(send.mock.calls.map((c) => c[1].body)).toEqual(['A one', 'B one', 'A two']);
  expect(outgoingFor(ME, 'thread-a')).toEqual([]);
});

test('a poll holds back the account\'s own messages only in the thread that is sending', async () => {
  held();
  sendChatMessage(ME, bubble('thread-a', 'Sending'));
  await settle();
  expect(isSendingIn(ME, 'thread-a')).toBe(true);
  expect(isSendingIn(ME, 'thread-b')).toBe(false);
  clearChatSends();
});

describe('clientMessageId', () => {
  test('is made once, when the bubble appears, and sent with every try', async () => {
    send.mockRejectedValueOnce(new Error('offline'));
    send.mockRejectedValueOnce(new Error('offline'));
    send.mockResolvedValueOnce({ message: serverCopy('thread-a', 'm2', 'Hi'), sanitization: null });
    const item = bubble('thread-a', 'Hi');
    const id = item._outgoing?.clientMessageId ?? '';
    expect(id).toMatch(/^[A-Za-z0-9_-]{8,64}$/);
    sendChatMessage(ME, item);
    await settle();
    retryChatMessage(ME, 'thread-a', item._clientKey ?? '');
    await settle();
    retryChatMessage(ME, 'thread-a', item._clientKey ?? '');
    await settle();
    expect(send.mock.calls.map((c) => c[1].clientMessageId)).toEqual([id, id, id]);
    expect(outgoingFor(ME, 'thread-a')).toEqual([]);
  });

  test('ids are never the same twice, and fit the server\'s rule without the native maker', () => {
    const a = newClientMessageId();
    const b = newClientMessageId();
    expect(a).not.toBe(b);
    const v4 = jest.requireMock<{ uuid: { v4: () => string } }>('expo').uuid;
    const real = v4.v4;
    v4.v4 = () => { throw new Error('no native'); };
    try {
      expect(newClientMessageId()).toMatch(/^[A-Za-z0-9_-]{8,64}$/);
    } finally {
      v4.v4 = real;
    }
  });

  test('a lost answer: the stored copy found by a poll sends the bubble, and the late failure changes nothing', async () => {
    const changes: SendsChange[] = [];
    const stop = subscribeChatSends((change) => changes.push(change));
    const call = held();
    const item = bubble('thread-a', 'Hi');
    sendChatMessage(ME, item);
    await settle();
    const copy = { ...serverCopy('thread-a', 'm7', 'Hi'), clientMessageId: item._outgoing?.clientMessageId };
    settleChatMessage(ME, 'thread-a', item._clientKey ?? '', copy);
    expect(outgoingFor(ME, 'thread-a')).toEqual([]);
    expect(changes.at(-1)?.outcome).toEqual({ type: 'sent', clientKey: item._clientKey, message: copy });
    // The request itself then times out: no failed bubble comes back, no toast.
    const before = changes.length;
    call.refuse(new Error('timeout'));
    await settle();
    stop();
    expect(changes.length).toBe(before);
    expect(outgoingFor(ME, 'thread-a')).toEqual([]);
  });

  test('a lost answer found by a reload is sent too, once', () => {
    const item = bubble('thread-a', 'Hi');
    send.mockImplementationOnce(() => new Promise(() => undefined));
    sendChatMessage(ME, item);
    const copy = { ...serverCopy('thread-a', 'm7', 'Hi'), clientMessageId: item._outgoing?.clientMessageId };
    const reloaded = withOutgoing([copy], outgoingFor(ME, 'thread-a'), 'thread-a', ME);
    expect(reloaded.list.map((m) => m.id)).toEqual(['m7']);
    for (const c of reloaded.claimed) settleChatMessage(ME, 'thread-a', c.clientKey, c.message);
    expect(outgoingFor(ME, 'thread-a')).toEqual([]);
    clearChatSends();
  });

  const reused = () => new ApiError(409, 'CONFLICT', 'reused', undefined, { reason: 'CLIENT_MESSAGE_ID_REUSED' });

  test('409 CLIENT_MESSAGE_ID_REUSED: sent once more under a fresh id, kept for later tries', async () => {
    expect(isClientIdReused(reused())).toBe(true);
    expect(isClientIdReused(new ApiError(409, 'CONFLICT', 'other'))).toBe(false);
    send.mockRejectedValueOnce(reused());
    send.mockResolvedValueOnce({ message: serverCopy('thread-a', 'm2', 'Hi'), sanitization: null });
    const item = bubble('thread-a', 'Hi');
    sendChatMessage(ME, item);
    await settle();
    const [first, second] = send.mock.calls.map((c) => c[1].clientMessageId);
    expect(first).toBe(item._outgoing?.clientMessageId);
    expect(second).not.toBe(first);
    expect(second).toMatch(/^[A-Za-z0-9_-]{8,64}$/);
    expect(outgoingFor(ME, 'thread-a')).toEqual([]);
  });

  test('409 CLIENT_MESSAGE_ID_REUSED twice: failed, and Try again uses the fresh id', async () => {
    send.mockRejectedValueOnce(reused());
    send.mockRejectedValueOnce(reused());
    const item = bubble('thread-a', 'Hi');
    sendChatMessage(ME, item);
    await settle();
    const held1 = outgoingFor(ME, 'thread-a')[0];
    expect(held1._outgoing?.status).toBe('failed');
    expect(send).toHaveBeenCalledTimes(2);
    const fresh = send.mock.calls[1][1].clientMessageId;
    expect(held1._outgoing?.clientMessageId).toBe(fresh);
    send.mockResolvedValueOnce({ message: serverCopy('thread-a', 'm2', 'Hi'), sanitization: null });
    retryChatMessage(ME, 'thread-a', item._clientKey ?? '');
    await settle();
    expect(send.mock.calls[2][1].clientMessageId).toBe(fresh);
  });
});
