// Talent profile phase (contract B1/B5): the requests the new client
// functions make. ./api reaches for expo-constants at import time, and the
// talent client notes owner reads in a store (jest hoists both mocks).
import { apiRequest } from './api';
import { clearIntroVideo, getUploadUrl, relabelMedia, setIntroVideo } from './media-client';
import { listSavedTalent } from './producer-client';
import { saveTalent, unsaveTalent, updateTalentProfile } from './talent-client';

jest.mock('./api', () => ({ apiRequest: jest.fn() }));
jest.mock('../store/talent-types', () => ({ noteOwnTalentProfile: jest.fn() }));

const mockApiRequest = apiRequest as jest.MockedFunction<typeof apiRequest>;

beforeEach(() => {
  jest.clearAllMocks();
  mockApiRequest.mockResolvedValue({});
});

describe('intro video', () => {
  it('sets and clears the intro on the video', async () => {
    await setIntroVideo('m/1');
    expect(mockApiRequest).toHaveBeenCalledWith('/media/m%2F1/intro', { method: 'POST' });
    await clearIntroVideo('m1');
    expect(mockApiRequest).toHaveBeenCalledWith('/media/m1/intro', { method: 'DELETE' });
  });
});

describe('photo slots (delta 1)', () => {
  it('upload-url sends the shot type and surfaces a 409 MEDIA_SLOT_FULL before any upload', async () => {
    const slotFull = Object.assign(new Error('Slot full'), {
      status: 409,
      code: 'MEDIA_SLOT_FULL',
      params: { shotType: 'DIGITALS', max: 4 },
    });
    mockApiRequest.mockRejectedValueOnce(slotFull);
    const input = {
      kind: 'IMAGE' as const,
      contentType: 'image/jpeg',
      sizeBytes: 1000,
      purpose: 'ASSET' as const,
      shotType: 'DIGITALS' as const,
    };
    await expect(getUploadUrl(input)).rejects.toBe(slotFull);
    expect(mockApiRequest).toHaveBeenCalledWith('/media/upload-url', { method: 'POST', body: input });
  });

  it('the intro calls resolve with the asset (200)', async () => {
    mockApiRequest.mockResolvedValueOnce({ id: 'm1', isIntro: true });
    await expect(setIntroVideo('m1')).resolves.toEqual({ id: 'm1', isIntro: true });
  });
});

describe('relabel a photo', () => {
  it('patches the shot type and capture date only', async () => {
    await relabelMedia('m1', { shotType: 'NATURAL', capturedAt: null });
    expect(mockApiRequest).toHaveBeenCalledWith('/media/m1', {
      method: 'PATCH',
      body: { shotType: 'NATURAL', capturedAt: null },
    });
  });
});

describe('saved talent', () => {
  it('saves and unsaves a talent', async () => {
    await saveTalent('t1');
    expect(mockApiRequest).toHaveBeenCalledWith('/talents/t1/save', { method: 'POST' });
    await unsaveTalent('t1');
    expect(mockApiRequest).toHaveBeenCalledWith('/talents/t1/save', { method: 'DELETE' });
  });

  it('lists the saved talent, 20 at a time by default', async () => {
    await listSavedTalent();
    expect(mockApiRequest).toHaveBeenCalledWith('/producers/me/saved-talent?limit=20', { method: 'GET' });
    await listSavedTalent({ cursor: 'c 1', limit: 50 });
    expect(mockApiRequest).toHaveBeenCalledWith('/producers/me/saved-talent?cursor=c+1&limit=50', {
      method: 'GET',
    });
  });
});

describe('the new profile keys', () => {
  it('go through the existing PATCH /talents/me', async () => {
    await updateTalentProfile({ availabilityStatus: 'BUSY', busyUntil: '2027-01-15' });
    expect(mockApiRequest).toHaveBeenCalledWith('/talents/me', {
      method: 'PATCH',
      body: { availabilityStatus: 'BUSY', busyUntil: '2027-01-15' },
    });
  });
});
