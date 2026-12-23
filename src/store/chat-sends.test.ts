import { ApiError } from '../lib/api';
import { optimisticMessage, withOutgoing, type ChatItem } from '../lib/chat-outbox';
import { sendThreadMessage } from '../lib/messaging-client';
import type { TokenPair } from '../shared/dto/auth';
import type { MessageView, SendMessageResult } from '../shared/dto/messaging';
import {
  clearChatSends,
  isSendingIn,
  outgoingFor,
  refusalPlan,
  removeChatMessage,
  retryChatMessage,
  sendChatMessage,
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
  return optimisticMessage({ clientKey: `local-${n}`, threadId, body, quote: null, fromId: ME, fromSide: 'TALENT' });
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
  const shown = withOutgoing([serverCopy('thread-a', 'm1', 'Hello')], outbox, 'thread-a', ME);
  expect(shown.map((m) => m.body)).toEqual(['See you at 8', 'Hello']);
  send.mockResolvedValueOnce({ message: serverCopy('thread-a', 'm2', 'See you at 8'), sanitization: null });
  retryChatMessage(ME, 'thread-a', item._clientKey ?? '');
  expect(isSendingIn(ME, 'thread-a')).toBe(true);
  await settle();
  expect(outgoingFor(ME, 'thread-a')).toEqual([]);
  expect(send).toHaveBeenLastCalledWith('thread-a', { body: 'See you at 8' });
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
