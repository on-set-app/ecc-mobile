import type { TokenPair } from '../shared/dto/auth';

// auth-client reaches for ./api (expo-constants) and the session store at
// import time; the calls are what is under test, so stubs are enough.
jest.mock('./api', () => ({ apiRequest: jest.fn() }));
jest.mock('../store/session', () => ({
  setSession: jest.fn(async () => undefined),
  setSessionUser: jest.fn(async () => undefined),
}));
jest.mock('../store/referral', () => ({ clearPendingInvite: jest.fn(async () => undefined) }));
jest.mock('../store/device-id', () => ({ getDeviceId: jest.fn(async () => null) }));

import { getDeviceId } from '../store/device-id';
import { clearPendingInvite } from '../store/referral';
import { setSession, setSessionUser } from '../store/session';
import { apiRequest } from './api';
import {
  appleSignIn,
  chooseAccountType,
  forgotPassword,
  getMe,
  googleSignIn,
  passwordSignIn,
  passwordSignUp,
  resetPassword,
  sendEmailVerification,
  storeAuthSession,
  updateMyName,
  verifyEmail,
} from './auth-client';

const mockApiRequest = apiRequest as jest.MockedFunction<typeof apiRequest>;
const mockClearPendingInvite = clearPendingInvite as jest.MockedFunction<typeof clearPendingInvite>;
const mockGetDeviceId = getDeviceId as jest.MockedFunction<typeof getDeviceId>;

const DEVICE_ID = '1b4e28ba-2fa1-41d2-883f-0016d3cca427';

function sentBody(): Record<string, unknown> {
  const options = mockApiRequest.mock.calls[0]?.[1] as { body?: Record<string, unknown> } | undefined;
  return options?.body ?? {};
}

function pairFor(role: 'TALENT' | 'PRODUCER', roleConfirmed = true): TokenPair {
  return { accessToken: 'a', refreshToken: 'r', user: { role, roleConfirmed } } as unknown as TokenPair;
}

beforeEach(() => {
  jest.clearAllMocks();
});

describe('chooseAccountType (POST /auth/account-type)', () => {
  it('sends a talent\'s code with this install\'s id and stores the new session at once', async () => {
    mockGetDeviceId.mockResolvedValue(DEVICE_ID);
    const pair = pairFor('TALENT');
    mockApiRequest.mockResolvedValue(pair);
    await expect(chooseAccountType({ type: 'TALENT', referralCode: '7KQ4M2XA' })).resolves.toBe(pair);
    expect(mockApiRequest).toHaveBeenCalledWith('/auth/account-type', expect.objectContaining({ method: 'POST' }));
    expect(sentBody()).toEqual({ type: 'TALENT', referralCode: '7KQ4M2XA', deviceId: DEVICE_ID });
    expect(setSession).toHaveBeenCalledWith(pair);
    expect(mockClearPendingInvite).toHaveBeenCalledTimes(1);
  });

  it('sends a producer\'s type alone', async () => {
    mockGetDeviceId.mockResolvedValue(DEVICE_ID);
    mockApiRequest.mockResolvedValue(pairFor('PRODUCER'));
    await chooseAccountType({ type: 'PRODUCER' });
    expect(sentBody()).toEqual({ type: 'PRODUCER' });
    expect(mockGetDeviceId).not.toHaveBeenCalled();
  });

  it('leaves the install id out when the device has none', async () => {
    mockGetDeviceId.mockResolvedValue(null);
    mockApiRequest.mockResolvedValue(pairFor('TALENT'));
    await chooseAccountType({ type: 'TALENT' });
    expect(sentBody()).toEqual({ type: 'TALENT' });
  });

  it('keeps the session and the invite link when refused', async () => {
    mockApiRequest.mockRejectedValue(Object.assign(new Error('refused'), { status: 409 }));
    await expect(chooseAccountType({ type: 'TALENT' })).rejects.toThrow('refused');
    expect(setSession).not.toHaveBeenCalled();
    expect(mockClearPendingInvite).not.toHaveBeenCalled();
  });

  it('never calls the retired POST /auth/role', async () => {
    mockApiRequest.mockResolvedValue(pairFor('TALENT'));
    await chooseAccountType({ type: 'TALENT' });
    expect(mockApiRequest.mock.calls.map(([path]) => path)).not.toContain('/auth/role');
  });
});

describe('email verification', () => {
  it('asks for a code with POST /auth/email/verify/send, signed in', async () => {
    mockApiRequest.mockResolvedValue(undefined);
    await sendEmailVerification();
    expect(mockApiRequest).toHaveBeenCalledWith('/auth/email/verify/send', { method: 'POST' });
  });

  it('marks the account verified and keeps the tokens when no session comes back', async () => {
    mockApiRequest.mockResolvedValue({ emailVerified: true });
    await verifyEmail({ code: '123456' });
    expect(mockApiRequest).toHaveBeenCalledWith('/auth/email/verify', { method: 'POST', body: { code: '123456' } });
    expect(setSession).not.toHaveBeenCalled();
    expect(setSessionUser).toHaveBeenCalledWith({ emailVerified: true });
  });

  it('replaces the tokens at once when the answer carries a session', async () => {
    const session = pairFor('TALENT');
    mockApiRequest.mockResolvedValue({ emailVerified: true, session });
    await verifyEmail({ code: '123456' });
    expect(setSession).toHaveBeenCalledWith(session);
    expect(setSessionUser).toHaveBeenCalledWith({ emailVerified: true });
  });

  it('changes nothing when the code is refused', async () => {
    mockApiRequest.mockRejectedValue(new Error('OTP_INVALID'));
    await expect(verifyEmail({ code: '000000' })).rejects.toThrow('OTP_INVALID');
    expect(setSession).not.toHaveBeenCalled();
    expect(setSessionUser).not.toHaveBeenCalled();
  });

  it('reads the account with GET /me', async () => {
    mockApiRequest.mockResolvedValue({ id: 'u1' });
    await getMe();
    expect(mockApiRequest).toHaveBeenCalledWith('/me');
  });
});

describe('the sign-up and sign-in calls', () => {
  const CONSENT = { termsVersion: 't', privacyVersion: 'p', ageConfirmationVersion: '2026-12-21', locale: 'ar' as const };

  it.each([
    ['/auth/password/signup', () => passwordSignUp({ email: 'a@b.co', password: '12345678', consent: CONSENT })],
    ['/auth/password/login', () => passwordSignIn({ email: 'a@b.co', password: 'x' })],
    ['/auth/apple', () => appleSignIn({ identityToken: 'i', rawNonce: 'n', intent: 'signin' })],
    ['/auth/google', () => googleSignIn({ idToken: 'i', intent: 'signin' })],
    ['/auth/password/forgot', () => forgotPassword({ email: 'a@b.co', locale: 'en' })],
    [
      '/auth/password/reset',
      () => resetPassword({ email: 'a@b.co', code: '123456', newPassword: '12345678' }),
    ],
  ] as const)('POSTs %s without a session', async (path, call) => {
    mockApiRequest.mockResolvedValue(undefined);
    await call();
    expect(mockApiRequest).toHaveBeenCalledWith(
      path,
      expect.objectContaining({ method: 'POST', anonymous: true }),
    );
  });

  it('sends the reset body as the contract names it', async () => {
    mockApiRequest.mockResolvedValue(pairFor('TALENT'));
    await resetPassword({ email: 'a@b.co', code: '123456', newPassword: '12345678' });
    expect(sentBody()).toEqual({ email: 'a@b.co', code: '123456', newPassword: '12345678' });
  });

  it('signs up without a role', async () => {
    mockApiRequest.mockResolvedValue(pairFor('TALENT', false));
    await passwordSignUp({ email: 'a@b.co', password: '12345678', consent: CONSENT });
    expect(sentBody()).not.toHaveProperty('role');
    expect(sentBody()).toMatchObject({ consent: { ageConfirmationVersion: '2026-12-21' } });
  });

  it('saves the name with PATCH /me, signed in', async () => {
    mockApiRequest.mockResolvedValue(undefined);
    await updateMyName({ fullName: 'Mona Zaki' });
    expect(mockApiRequest).toHaveBeenCalledWith('/me', { method: 'PATCH', body: { fullName: 'Mona Zaki' } });
  });
});

describe('storeAuthSession', () => {
  it('stores the session and ends a confirmed talent\'s invite link', async () => {
    const pair = pairFor('TALENT');
    await storeAuthSession(pair);
    expect(setSession).toHaveBeenCalledWith(pair);
    expect(mockClearPendingInvite).toHaveBeenCalledTimes(1);
  });

  it('keeps the invite link while the account type is not chosen (Choose your account sends it)', async () => {
    const pair = pairFor('TALENT', false);
    await storeAuthSession(pair);
    expect(setSession).toHaveBeenCalledWith(pair);
    expect(mockClearPendingInvite).not.toHaveBeenCalled();
  });

  it('leaves the invite link alone for a producer', async () => {
    await storeAuthSession(pairFor('PRODUCER'));
    expect(mockClearPendingInvite).not.toHaveBeenCalled();
  });
});
