// The requests the client makes are what is under test; ./api reaches for
// expo-constants at import time (jest hoists the mock above the imports).
import { MessageView, SendMessageInput } from '../shared/dto/messaging';
import { apiRequest } from './api';
import {
  deleteThreadMessage,
  editThreadMessage,
  listChangedMessages,
  listThreadMessages,
  listThreads,
  markAllThreadsRead,
  pinThread,
  sendThreadMessage,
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

  it('sends an Arabic search as typed, with no letter folding', async () => {
    await listThreads({ limit: 20, pinned: true, q: ' أحمد مصطفى ' });
    const [path] = mockApiRequest.mock.calls[0];
    const params = new URLSearchParams(path.split('?')[1]);
    expect(params.get('q')).toBe('أحمد مصطفى');
    expect(params.get('pinned')).toBe('true');
    expect(params.has('state')).toBe(false);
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

  it('sends the clientMessageId with the message, and is still a valid body', async () => {
    const id = '1b4e28ba-2fa1-41d2-883f-0016d3cca427';
    await sendThreadMessage('t1', { body: 'Yes', replyToMessageId: 'm9', clientMessageId: id });
    const body = { body: 'Yes', replyToMessageId: 'm9', clientMessageId: id };
    expect(mockApiRequest).toHaveBeenCalledWith('/threads/t1/messages', { method: 'POST', body });
    expect(SendMessageInput.safeParse(body).success).toBe(true);
  });

  it('matches the server\'s rule for the id: 8–64 of letters, digits, - and _', () => {
    const ok = (clientMessageId: string) => SendMessageInput.safeParse({ body: 'x', clientMessageId }).success;
    expect(ok('abcd_123')).toBe(true);
    expect(ok('a'.repeat(64))).toBe(true);
    expect(ok('short')).toBe(false);
    expect(ok('a'.repeat(65))).toBe(false);
    expect(ok('has space1')).toBe(false);
  });

  it('reads clientMessageId on a message, and a message from an older server without it', () => {
    const base = {
      id: 'm1', threadId: 't1', kind: 'USER', body: 'Hi', fromId: 'u1', fromDisplayName: null, flagged: false,
      systemEventType: null, bookingId: null, createdAt: '2026-12-23T10:00:00.000Z',
    };
    expect(MessageView.parse({ ...base, clientMessageId: 'abcd_123' }).clientMessageId).toBe('abcd_123');
    expect(MessageView.parse(base).clientMessageId).toBeUndefined();
  });
});

describe('edit and delete', () => {
  it('asks for the changed messages with changedSince', async () => {
    await listChangedMessages('t1', '2026-12-21T10:00:00.000Z');
    const [path, options] = mockApiRequest.mock.calls[0];
    const [route, query] = path.split('?');
    expect(route).toBe('/threads/t1/messages');
    const params = new URLSearchParams(query);
    expect(params.get('changedSince')).toBe('2026-12-21T10:00:00.000Z');
    expect(params.get('limit')).toBe('100');
    expect(options).toEqual({ method: 'GET' });
  });

  it('never sends changedSince on a plain page', async () => {
    await listThreadMessages('t1', { limit: 20 });
    expect(mockApiRequest).toHaveBeenCalledWith('/threads/t1/messages?limit=20', { method: 'GET' });
  });

  it('edits with PATCH and only the body', async () => {
    await editThreadMessage('t 1', 'm/2', { body: 'Fixed' });
    expect(mockApiRequest).toHaveBeenCalledWith('/threads/t%201/messages/m%2F2', {
      method: 'PATCH',
      body: { body: 'Fixed' },
      nonJsonErrorAsApiError: true,
    });
  });

  it('deletes with DELETE and no body', async () => {
    await deleteThreadMessage('t1', 'm2');
    expect(mockApiRequest).toHaveBeenCalledWith('/threads/t1/messages/m2', {
      method: 'DELETE',
      nonJsonErrorAsApiError: true,
    });
  });
});
