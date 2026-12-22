// Delta 2: addToSlot reaches both the presign (so a full slot is refused
// before any bytes move) and register. ./api reaches for expo-constants at
// import time, so the media client is mocked.
import { getUploadUrl, registerMedia } from './media-client';
import { UploadError, uploadAsset } from './upload-asset';

jest.mock('./api', () => ({ ApiError: class ApiError extends Error {} }));
jest.mock('./media-client', () => ({ getUploadUrl: jest.fn(), registerMedia: jest.fn() }));

const mockGetUploadUrl = getUploadUrl as jest.MockedFunction<typeof getUploadUrl>;
const mockRegisterMedia = registerMedia as jest.MockedFunction<typeof registerMedia>;
const mockFetch = jest.fn();

beforeEach(() => {
  jest.clearAllMocks();
  globalThis.fetch = mockFetch as unknown as typeof fetch;
  mockFetch.mockImplementation(async (url: string) =>
    url.startsWith('file:')
      ? { ok: true, blob: async () => new Blob(['x'], { type: 'image/jpeg' }) }
      : { ok: true },
  );
  mockGetUploadUrl.mockResolvedValue({
    key: 'k1',
    uploadUrl: 'https://upload/k1',
    expiresAt: '2026-12-21T00:00:00.000Z',
    headers: {},
  });
  mockRegisterMedia.mockResolvedValue({ id: 'm1' } as never);
});

describe('uploadAsset and addToSlot', () => {
  test('a new digitals cell sends addToSlot on the presign and on register', async () => {
    await uploadAsset({ uri: 'file://a.jpg', kind: 'IMAGE', shotType: 'DIGITALS', addToSlot: true });
    expect(mockGetUploadUrl).toHaveBeenCalledWith(expect.objectContaining({ shotType: 'DIGITALS', addToSlot: true }));
    expect(mockRegisterMedia).toHaveBeenCalledWith(expect.objectContaining({ shotType: 'DIGITALS', addToSlot: true }));
  });

  test('without it, neither request carries the key', async () => {
    await uploadAsset({ uri: 'file://a.jpg', kind: 'IMAGE', shotType: 'HEADSHOT' });
    expect(mockGetUploadUrl.mock.calls[0][0]).not.toHaveProperty('addToSlot');
    expect(mockRegisterMedia.mock.calls[0][0]).not.toHaveProperty('addToSlot');
  });

  test('a full slot at the presign stops before any bytes move, with the API error as the cause', async () => {
    const full = Object.assign(new Error('Slot full'), { code: 'MEDIA_SLOT_FULL', params: { shotType: 'NATURAL', max: 6 } });
    mockGetUploadUrl.mockRejectedValueOnce(full);
    const upload = uploadAsset({ uri: 'file://a.jpg', kind: 'IMAGE', shotType: 'NATURAL', addToSlot: true });
    await expect(upload).rejects.toBeInstanceOf(UploadError);
    await upload.catch((err: UploadError) => expect(err.cause).toBe(full));
    expect(mockFetch).toHaveBeenCalledTimes(1);
    expect(mockRegisterMedia).not.toHaveBeenCalled();
  });
});

describe('uploadAsset and the voice sample', () => {
  test('AUDIO sends the checked content type and the length on both requests', async () => {
    await uploadAsset({ uri: 'file://take.m4a', kind: 'AUDIO', contentType: 'audio/x-m4a', durationMs: 42_000 });
    expect(mockGetUploadUrl).toHaveBeenCalledWith(
      expect.objectContaining({ kind: 'AUDIO', contentType: 'audio/x-m4a', purpose: 'ASSET' }),
    );
    expect(mockRegisterMedia).toHaveBeenCalledWith(
      expect.objectContaining({ kind: 'AUDIO', mimeType: 'audio/x-m4a', durationMs: 42_000, isPrimary: false }),
    );
  });
});
