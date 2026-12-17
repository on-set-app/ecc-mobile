import { VERIFICATION_DOC_MAX_BYTES } from '../shared/constants/trust';

// The module reaches for ./api at import time; the size guard under test
// runs before any request, so a stub is enough.
jest.mock('./api', () => ({
  apiRequest: jest.fn(),
  ApiError: class ApiError extends Error {},
}));

import { apiRequest } from './api';
import {
  uploadVerificationDocument,
  loadLatestIdentityVerification,
  loadLatestProducerIdentityVerification,
  VerificationDocTooLargeError,
} from './verification-client';

const mockApiRequest = apiRequest as jest.MockedFunction<typeof apiRequest>;

function stubFetch(blobSize: number) {
  const putCalls: string[] = [];
  globalThis.fetch = jest.fn(async (input: unknown) => {
    const url = String(input);
    if (url.startsWith('file://')) {
      return {
        ok: true,
        blob: async () => ({ size: blobSize }) as Blob,
      } as unknown as Response;
    }
    putCalls.push(url);
    return { ok: true } as Response;
  }) as unknown as typeof fetch;
  return putCalls;
}

describe('uploadVerificationDocument', () => {
  beforeEach(() => {
    mockApiRequest.mockReset();
    mockApiRequest.mockResolvedValue({
      key: 'private/identity/u1/abc.jpg',
      uploadUrl: 'https://upload.example/abc',
      expiresAt: '2026-08-06T00:15:00.000Z',
      headers: {},
    } as never);
  });

  it('returns the object key, never a URL', async () => {
    stubFetch(1024);

    const key = await uploadVerificationDocument('file://doc.jpg');

    expect(key).toBe('private/identity/u1/abc.jpg');
    expect(key).not.toMatch(/^https?:/);
  });

  it('rejects an oversized document before spending a presign', async () => {
    // The point of checking client-side: an 8MB photo should fail instantly
    // on the device, not after a slow upload over a phone connection.
    stubFetch(VERIFICATION_DOC_MAX_BYTES + 1);

    await expect(uploadVerificationDocument('file://huge.jpg')).rejects.toBeInstanceOf(
      VerificationDocTooLargeError,
    );
    expect(mockApiRequest).not.toHaveBeenCalled();
  });

  it('accepts a document exactly at the limit', async () => {
    stubFetch(VERIFICATION_DOC_MAX_BYTES);

    await expect(uploadVerificationDocument('file://exact.jpg')).resolves.toBe(
      'private/identity/u1/abc.jpg',
    );
  });

  it('throws rather than degrading when the upload fails', async () => {
    // Unlike thumbnails, there is no useful degraded path: a verification
    // without its document is one a reviewer can only reject.
    stubFetch(1024);
    globalThis.fetch = jest.fn(async (input: unknown) => {
      const url = String(input);
      if (url.startsWith('file://')) {
        return { ok: true, blob: async () => ({ size: 1024 }) as Blob } as unknown as Response;
      }
      return { ok: false } as Response;
    }) as unknown as typeof fetch;

    await expect(uploadVerificationDocument('file://doc.jpg')).rejects.toThrow(
      /Upload failed/,
    );
  });

  it('throws on an empty file rather than uploading zero bytes', async () => {
    stubFetch(0);

    await expect(uploadVerificationDocument('file://empty.jpg')).rejects.toThrow(
      /empty/,
    );
    expect(mockApiRequest).not.toHaveBeenCalled();
  });
});


describe('loadLatestIdentityVerification', () => {
  beforeEach(() => mockApiRequest.mockReset());
  it('reconciles the pending Didit session before returning its server verdict', async () => {
    const pending = { id: 'id-check', kind: 'NATIONAL_ID', provider: 'DIDIT', status: 'PENDING', createdAt: '2026-11-15T12:00:00Z' };
    const approved = { ...pending, status: 'APPROVED', providerEnvironment: 'sandbox' };
    mockApiRequest.mockResolvedValueOnce([pending]).mockResolvedValueOnce(approved);
    await expect(loadLatestIdentityVerification()).resolves.toEqual(approved);
    expect(mockApiRequest).toHaveBeenNthCalledWith(2, '/verifications/identity/id-check/refresh', { method: 'POST' });
  });
  it.each([['DIDIT', 'APPROVED'], ['MANUAL', 'PENDING']])('does not refresh %s checks with status %s', async (provider, status) => {
    const approved = { id: 'id-check', kind: 'NATIONAL_ID', provider, status, createdAt: '2026-11-15T12:00:00Z' };
    mockApiRequest.mockResolvedValueOnce([approved]);
    await expect(loadLatestIdentityVerification()).resolves.toEqual(approved);
    expect(mockApiRequest).toHaveBeenCalledTimes(1);
  });
});

describe('loadLatestProducerIdentityVerification', () => {
  beforeEach(() => mockApiRequest.mockReset());
  const check = (over: Record<string, unknown>) => ({
    id: 'id-check', kind: 'NATIONAL_ID', provider: 'DIDIT', status: 'APPROVED', createdAt: '2026-11-15T12:00:00Z', ...over,
  });

  it('a pending passport check is nothing on record for a producer: not refreshed, not returned', async () => {
    mockApiRequest.mockResolvedValueOnce([check({ id: 'pp', kind: 'PASSPORT', status: 'PENDING' })]);
    await expect(loadLatestProducerIdentityVerification()).resolves.toBeNull();
    expect(mockApiRequest).toHaveBeenCalledTimes(1);
  });

  it('the national ID decides even when a passport check is newer', async () => {
    const id = check({});
    mockApiRequest.mockResolvedValueOnce([id, check({ id: 'pp', kind: 'PASSPORT', createdAt: '2026-11-16T12:00:00Z' })]);
    await expect(loadLatestProducerIdentityVerification()).resolves.toEqual(id);
  });

  it('reconciles a pending national ID Didit session', async () => {
    const pending = check({ status: 'PENDING' });
    const approved = { ...pending, status: 'APPROVED' };
    mockApiRequest.mockResolvedValueOnce([pending]).mockResolvedValueOnce(approved);
    await expect(loadLatestProducerIdentityVerification()).resolves.toEqual(approved);
    expect(mockApiRequest).toHaveBeenNthCalledWith(2, '/verifications/identity/id-check/refresh', { method: 'POST' });
  });

  it('the talent loader still counts a passport', async () => {
    const passport = check({ kind: 'PASSPORT' });
    mockApiRequest.mockResolvedValueOnce([passport]);
    await expect(loadLatestIdentityVerification()).resolves.toEqual(passport);
  });
});
