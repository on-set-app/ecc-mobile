// referral-client reaches for ./api (expo-constants) and the install id at
// import time; the requests it makes are what is under test.
jest.mock('./api', () => ({ apiRequest: jest.fn() }));
jest.mock('../store/device-id', () => ({ getDeviceId: jest.fn(async () => null) }));

import { getDeviceId } from '../store/device-id';
import { apiRequest } from './api';
import { DEVICE_ID_HEADER, checkReferralCode, getOwnReferrals } from './referral-client';

const mockApiRequest = apiRequest as jest.MockedFunction<typeof apiRequest>;
const mockGetDeviceId = getDeviceId as jest.MockedFunction<typeof getDeviceId>;

const DEVICE_ID = '1b4e28ba-2fa1-41d2-883f-0016d3cca427';

beforeEach(() => {
  jest.clearAllMocks();
  mockGetDeviceId.mockResolvedValue(DEVICE_ID);
});

it('names the header the contract gives', () => {
  expect(DEVICE_ID_HEADER).toBe('X-Device-Id');
});

describe('GET /referrals/:code', () => {
  beforeEach(() => {
    mockApiRequest.mockResolvedValue({ valid: false, reason: 'NOT_FOUND' });
  });

  it('sends the install id as X-Device-Id, anonymously', async () => {
    await checkReferralCode('onset-7kq4 m2xa');
    expect(mockApiRequest).toHaveBeenCalledWith('/referrals/7KQ4M2XA', {
      method: 'GET',
      anonymous: true,
      headers: { 'X-Device-Id': DEVICE_ID },
    });
  });

  it('sends no header when the device has no id', async () => {
    mockGetDeviceId.mockResolvedValue(null);
    await checkReferralCode('7KQ4M2XA');
    expect(mockApiRequest).toHaveBeenCalledWith('/referrals/7KQ4M2XA', { method: 'GET', anonymous: true });
  });
});

describe('GET /me/referrals', () => {
  it('sends the install id as X-Device-Id', async () => {
    mockApiRequest.mockResolvedValue({});
    await getOwnReferrals();
    expect(mockApiRequest).toHaveBeenCalledWith('/me/referrals', {
      method: 'GET',
      headers: { 'X-Device-Id': DEVICE_ID },
    });
  });
});
