import type { TokenPair } from '../shared/dto/auth';

// auth-client reaches for ./api (expo-constants) and the session store at
// import time; the role call is what is under test, so stubs are enough.
jest.mock('./api', () => ({ apiRequest: jest.fn() }));
jest.mock('../store/session', () => ({ setSession: jest.fn(async () => undefined) }));
jest.mock('../store/prelaunchRole', () => ({ setPrelaunchRole: jest.fn(async () => undefined) }));
jest.mock('../store/referral', () => ({ clearPendingInvite: jest.fn(async () => undefined) }));

import { clearPendingInvite } from '../store/referral';
import { apiRequest } from './api';
import { setRole } from './auth-client';

const mockApiRequest = apiRequest as jest.MockedFunction<typeof apiRequest>;
const mockClearPendingInvite = clearPendingInvite as jest.MockedFunction<typeof clearPendingInvite>;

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
