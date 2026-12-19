import type { TokenPair } from '../shared/dto/auth';

// auth-client reaches for ./api (expo-constants) and the session store at
// import time; the role call is what is under test, so stubs are enough.
jest.mock('./api', () => ({ apiRequest: jest.fn() }));
jest.mock('../store/session', () => ({ setSession: jest.fn(async () => undefined) }));
jest.mock('../store/prelaunchRole', () => ({ setPrelaunchRole: jest.fn(async () => undefined) }));
jest.mock('../store/referral', () => ({ clearPendingInvite: jest.fn(async () => undefined) }));
jest.mock('../store/device-id', () => ({ getDeviceId: jest.fn(async () => null) }));

import { getDeviceId } from '../store/device-id';
import { setPrelaunchRole } from '../store/prelaunchRole';
import { clearPendingInvite } from '../store/referral';
import { setSession } from '../store/session';
import { apiRequest } from './api';
import {
  appleSignIn,
  forgotPassword,
  googleSignIn,
  passwordSignIn,
  passwordSignUp,
  resetPassword,
  setRole,
  storeAuthSession,
  talentDeviceId,
  updateMyName,
} from './auth-client';

const mockApiRequest = apiRequest as jest.MockedFunction<typeof apiRequest>;
const mockClearPendingInvite = clearPendingInvite as jest.MockedFunction<typeof clearPendingInvite>;
const mockGetDeviceId = getDeviceId as jest.MockedFunction<typeof getDeviceId>;

const DEVICE_ID = '1b4e28ba-2fa1-41d2-883f-0016d3cca427';

function sentBody(): Record<string, unknown> {
  const options = mockApiRequest.mock.calls[0]?.[1] as { body?: Record<string, unknown> } | undefined;
  return options?.body ?? {};
}

function pairFor(role: 'TALENT' | 'PRODUCER'): TokenPair {
  return { user: { role, roleConfirmed: true } } as unknown as TokenPair;
}

beforeEach(() => {
  jest.clearAllMocks();
});

describe('setRole and the invite link code kept on the device', () => {
  it('clears it once a talent role is confirmed with a code', async () => {
    mockApiRequest.mockResolvedValue(pairFor('TALENT'));
    await setRole({ role: 'TALENT', accountType: 'ADULT_TALENT', referralCode: '7KQ4M2XA' });
    expect(mockClearPendingInvite).toHaveBeenCalledTimes(1);
  });

  it('clears it once a talent role is confirmed without a code', async () => {
    mockApiRequest.mockResolvedValue(pairFor('TALENT'));
    await setRole({ role: 'TALENT', accountType: 'ADULT_TALENT' });
    expect(mockClearPendingInvite).toHaveBeenCalledTimes(1);
  });

  it('clears it once a producer role is confirmed', async () => {
    mockApiRequest.mockResolvedValue(pairFor('PRODUCER'));
    await setRole({ role: 'PRODUCER', accountType: 'AGENT_CLIENT' });
    expect(mockClearPendingInvite).toHaveBeenCalledTimes(1);
  });

  it('keeps it when the role call is refused', async () => {
    mockApiRequest.mockRejectedValue(Object.assign(new Error('refused'), { status: 400 }));
    await expect(setRole({ role: 'TALENT', accountType: 'ADULT_TALENT' })).rejects.toThrow('refused');
    expect(mockClearPendingInvite).not.toHaveBeenCalled();
  });
});

describe('setRole and the install id', () => {
  beforeEach(() => {
    mockGetDeviceId.mockResolvedValue(DEVICE_ID);
  });

  it('sends it as deviceId for a talent', async () => {
    mockApiRequest.mockResolvedValue(pairFor('TALENT'));
    await setRole({ role: 'TALENT', accountType: 'ADULT_TALENT', referralCode: '7KQ4M2XA' });
    expect(mockApiRequest).toHaveBeenCalledWith('/auth/role', expect.objectContaining({ method: 'POST' }));
    expect(sentBody()).toEqual({
      role: 'TALENT',
      accountType: 'ADULT_TALENT',
      referralCode: '7KQ4M2XA',
      deviceId: DEVICE_ID,
    });
  });

  it('never sends it for a producer', async () => {
    mockApiRequest.mockResolvedValue(pairFor('PRODUCER'));
    await setRole({ role: 'PRODUCER', accountType: 'AGENT_CLIENT' });
    expect(sentBody()).toEqual({ role: 'PRODUCER', accountType: 'AGENT_CLIENT' });
    expect(mockGetDeviceId).not.toHaveBeenCalled();
  });

  it('leaves it out when the device has none', async () => {
    mockGetDeviceId.mockResolvedValue(null);
    mockApiRequest.mockResolvedValue(pairFor('TALENT'));
    await setRole({ role: 'TALENT', accountType: 'ADULT_TALENT' });
    expect(sentBody()).toEqual({ role: 'TALENT', accountType: 'ADULT_TALENT' });
  });
});

describe('the sign-up and sign-in calls', () => {
  const CONSENT = { termsVersion: 't', privacyVersion: 'p', locale: 'ar' as const };

  it.each([
    ['/auth/password/signup', () => passwordSignUp({ email: 'a@b.co', password: '12345678', role: 'TALENT', consent: CONSENT })],
    ['/auth/password/login', () => passwordSignIn({ email: 'a@b.co', password: 'x' })],
    ['/auth/apple', () => appleSignIn({ identityToken: 'i', rawNonce: 'n', intent: 'signin' })],
    ['/auth/google', () => googleSignIn({ idToken: 'i', intent: 'signin' })],
    ['/auth/password/forgot', () => forgotPassword({ email: 'a@b.co', locale: 'en' })],
    ['/auth/password/reset', () => resetPassword({ token: 'tok', password: '12345678' })],
  ] as const)('POSTs %s without a session', async (path, call) => {
    mockApiRequest.mockResolvedValue(undefined);
    await call();
    expect(mockApiRequest).toHaveBeenCalledWith(
      path,
      expect.objectContaining({ method: 'POST', anonymous: true }),
    );
  });

  it('saves the name with PATCH /me, signed in', async () => {
    mockApiRequest.mockResolvedValue(undefined);
    await updateMyName({ fullName: 'Mona Zaki' });
    expect(mockApiRequest).toHaveBeenCalledWith('/me', { method: 'PATCH', body: { fullName: 'Mona Zaki' } });
  });
});

describe('storeAuthSession', () => {
  it('stores the session and the role, and ends a talent\'s invite link', async () => {
    const pair = pairFor('TALENT');
    await storeAuthSession(pair);
    expect(setSession).toHaveBeenCalledWith(pair);
    expect(setPrelaunchRole).toHaveBeenCalledWith('TALENT');
    expect(mockClearPendingInvite).toHaveBeenCalledTimes(1);
  });

  it('keeps a talent\'s invite link while the role is not confirmed (/role still sends it)', async () => {
    const pair = { user: { role: 'TALENT', roleConfirmed: false } } as unknown as TokenPair;
    await storeAuthSession(pair);
    expect(setSession).toHaveBeenCalledWith(pair);
    expect(mockClearPendingInvite).not.toHaveBeenCalled();
  });

  it('leaves the invite link alone for a producer', async () => {
    await storeAuthSession(pairFor('PRODUCER'));
    expect(setPrelaunchRole).toHaveBeenCalledWith('PRODUCER');
    expect(mockClearPendingInvite).not.toHaveBeenCalled();
  });
});

describe('talentDeviceId', () => {
  it('is the install id for a talent only', async () => {
    mockGetDeviceId.mockResolvedValue(DEVICE_ID);
    expect(await talentDeviceId('TALENT')).toBe(DEVICE_ID);
    expect(await talentDeviceId('PRODUCER')).toBeUndefined();
    mockGetDeviceId.mockResolvedValue(null);
    expect(await talentDeviceId('TALENT')).toBeUndefined();
  });
});
