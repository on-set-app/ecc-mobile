// The requests the client makes are what is under test; ./api reaches for
// expo-constants at import time (jest hoists the mock above the imports).
import { apiRequest } from './api';
import {
  listThreads,
  markAllThreadsRead,
  pinThread,
  sendThreadMessage,
  threadSearchParam,
  unpinThread,
} from './messaging-client';

jest.mock('./api', () => ({ apiRequest: jest.fn() }));

const mockApiRequest = apiRequest as jest.MockedFunction<typeof apiRequest>;

beforeEach(() => {
  jest.clearAllMocks();
  mockApiRequest.mockResolvedValue({});
});

describe('listThreads', () => {
  it('sends only the limit when nothing is filtered', async () => {
    await listThreads({ limit: 20 });
    expect(mockApiRequest).toHaveBeenCalledWith('/threads/me?limit=20', { method: 'GET' });
  });

  it('sends unread, pinned, q and the cursor', async () => {
    await listThreads({
      limit: 20,
      unread: true,
      pinned: true,
      q: '  Nile Studios  ',
      cursor: 'eyJwIjoxfQ==',
      state: 'all',
    });
    expect(mockApiRequest).toHaveBeenCalledWith(
      '/threads/me?state=all&unread=true&pinned=true&q=Nile+Studios&cursor=eyJwIjoxfQ%3D%3D&limit=20',
      { method: 'GET' },
    );
  });

  it('never sends false filters or a blank search', async () => {
    await listThreads({ limit: 10, unread: false, pinned: false, q: '   ' });
    expect(mockApiRequest).toHaveBeenCalledWith('/threads/me?limit=10', { method: 'GET' });
  });

  it('passes the cursor back untouched', async () => {
    await listThreads({ limit: 20, cursor: 'opaque/+cursor' });
    const [path] = mockApiRequest.mock.calls[0];
    expect(new URLSearchParams(path.split('?')[1]).get('cursor')).toBe('opaque/+cursor');
  });

  it('caps the search at 100 characters', async () => {
    await listThreads({ limit: 20, q: 'a'.repeat(140) });
    const [path] = mockApiRequest.mock.calls[0];
    expect(new URLSearchParams(path.split('?')[1]).get('q')).toBe('a'.repeat(100));
  });
});

describe('threadSearchParam', () => {
  it('trims and drops a blank search', () => {
    expect(threadSearchParam('  رسالة ')).toBe('رسالة');
    expect(threadSearchParam(' \n ')).toBeUndefined();
    expect(threadSearchParam(undefined)).toBeUndefined();
  });

  it('never ends on half an emoji', () => {
    const q = threadSearchParam(`${'a'.repeat(99)}🎬`);
    expect(q).toBe('a'.repeat(99));
  });
});

describe('pin', () => {
  it('pins with POST and an empty body', async () => {
    await pinThread('t 1');
    expect(mockApiRequest).toHaveBeenCalledWith('/threads/t%201/pin', { method: 'POST', body: {} });
  });

  it('unpins with DELETE and no body', async () => {
    await unpinThread('t1');
    expect(mockApiRequest).toHaveBeenCalledWith('/threads/t1/pin', { method: 'DELETE' });
  });
});

describe('markAllThreadsRead', () => {
  it('posts an empty body and answers the count', async () => {
    mockApiRequest.mockResolvedValue({ count: 3 });
    await expect(markAllThreadsRead()).resolves.toEqual({ count: 3 });
    expect(mockApiRequest).toHaveBeenCalledWith('/threads/mark-all-read', { method: 'POST', body: {} });
  });
});

describe('sendThreadMessage', () => {
  it('sends a reply with replyToMessageId', async () => {
    await sendThreadMessage('t1', { body: 'Yes', replyToMessageId: 'm9' });
    expect(mockApiRequest).toHaveBeenCalledWith('/threads/t1/messages', {
      method: 'POST',
      body: { body: 'Yes', replyToMessageId: 'm9' },
    });
  });

  it('leaves replyToMessageId out of a plain message', async () => {
    await sendThreadMessage('t1', { body: 'Hello', replyToMessageId: null });
    expect(mockApiRequest).toHaveBeenCalledWith('/threads/t1/messages', {
      method: 'POST',
      body: { body: 'Hello' },
    });
  });
});
