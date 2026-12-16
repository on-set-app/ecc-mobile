import type { SetRoleInput } from '../shared/dto/auth';
import { Roles } from '../shared/enums';

import { REFERRAL_ERROR_CODES } from './referral-error-codes';
import { createProfileWithReferral, profileReferralFailure } from './referral-profile-create';

// POST /v1/talents/me can answer REFERRAL_CODE_REQUIRED / _INVALID for a
// talent whose role is confirmed but who has no profile and no redemption
// (referral contract §4, safety net). The wizard then shows the Referral
// code field, redeems through POST /auth/role and creates the profile again.

function apiError(code: string, params?: Record<string, unknown>) {
  return Object.assign(new Error(code), { status: 400, code, params });
}

const PROFILE = { id: 't1' };

function deps(overrides: {
  setRole?: jest.Mock<Promise<unknown>, [SetRoleInput]>;
  createProfile?: jest.Mock<Promise<typeof PROFILE>, []>;
} = {}) {
  return {
    setRole: overrides.setRole ?? jest.fn<Promise<unknown>, [SetRoleInput]>(async () => ({})),
    createProfile: overrides.createProfile ?? jest.fn<Promise<typeof PROFILE>, []>(async () => PROFILE),
  };
}

describe('reading a profile-create refusal', () => {
  it('reads REFERRAL_CODE_REQUIRED', () => {
    expect(profileReferralFailure(apiError(REFERRAL_ERROR_CODES.ReferralCodeRequired))).toEqual({
      kind: 'required',
    });
  });

  it('reads REFERRAL_CODE_INVALID with its reason', () => {
    expect(
      profileReferralFailure(apiError(REFERRAL_ERROR_CODES.ReferralCodeInvalid, { reason: 'REVOKED' })),
    ).toEqual({ kind: 'invalid', reason: 'REVOKED', pausedMessage: null });
  });

  it.each([
    ['another 400', apiError('VALIDATION_FAILED')],
    ['a 409 (profile exists)', Object.assign(new Error('conflict'), { status: 409 })],
    ['EMAIL_NOT_ALLOWED (a role-call refusal only)', apiError(REFERRAL_ERROR_CODES.EmailNotAllowed)],
    ['a network failure', new TypeError('Network request failed')],
  ])('leaves %s to the screen', (_label, err) => {
    expect(profileReferralFailure(err)).toBeNull();
  });
});

describe('creating the talent profile with the referral safety net', () => {
  it('creates the profile straight away when no code is asked for', async () => {
    const d = deps();
    await expect(createProfileWithReferral({ referralCode: undefined, ...d })).resolves.toEqual({
      kind: 'created',
      profile: PROFILE,
    });
    expect(d.setRole).not.toHaveBeenCalled();
    expect(d.createProfile).toHaveBeenCalledTimes(1);
  });

  it.each([
    [REFERRAL_ERROR_CODES.ReferralCodeRequired, { kind: 'required' }],
    [
      REFERRAL_ERROR_CODES.ReferralCodeInvalid,
      { kind: 'invalid', reason: 'NOT_FOUND', pausedMessage: null },
    ],
  ])('asks for the code when the profile create answers %s', async (code, failure) => {
    const d = deps({
      createProfile: jest.fn<Promise<typeof PROFILE>, []>(async () => {
        throw apiError(code);
      }),
    });
    await expect(createProfileWithReferral({ referralCode: undefined, ...d })).resolves.toEqual({
      kind: 'referralRefused',
      failure,
    });
    expect(d.setRole).not.toHaveBeenCalled();
  });

  it('redeems the code through POST /auth/role as a talent, then creates the profile', async () => {
    const calls: string[] = [];
    const d = deps({
      setRole: jest.fn<Promise<unknown>, [SetRoleInput]>(async () => {
        calls.push('role');
        return {};
      }),
      createProfile: jest.fn<Promise<typeof PROFILE>, []>(async () => {
        calls.push('profile');
        return PROFILE;
      }),
    });
    await expect(createProfileWithReferral({ referralCode: '7KQ4M2XA', ...d })).resolves.toEqual({
      kind: 'created',
      profile: PROFILE,
    });
    expect(d.setRole).toHaveBeenCalledWith({
      role: Roles.TALENT,
      accountType: 'ADULT_TALENT',
      referralCode: '7KQ4M2XA',
    });
    expect(calls).toEqual(['role', 'profile']);
  });

  it('stops before the profile when the role call refuses the code', async () => {
    const d = deps({
      setRole: jest.fn<Promise<unknown>, [SetRoleInput]>(async () => {
        throw apiError(REFERRAL_ERROR_CODES.ReferralCodeInvalid, { reason: 'USED_UP' });
      }),
    });
    await expect(createProfileWithReferral({ referralCode: '7KQ4M2XA', ...d })).resolves.toEqual({
      kind: 'referralRefused',
      failure: { kind: 'invalid', reason: 'USED_UP', pausedMessage: null },
    });
    expect(d.createProfile).not.toHaveBeenCalled();
  });

  it('passes a role-call refusal about the email on to the field too', async () => {
    const d = deps({
      setRole: jest.fn<Promise<unknown>, [SetRoleInput]>(async () => {
        throw apiError(REFERRAL_ERROR_CODES.EmailNotAllowed);
      }),
    });
    await expect(createProfileWithReferral({ referralCode: '7KQ4M2XA', ...d })).resolves.toEqual({
      kind: 'referralRefused',
      failure: { kind: 'emailNotAllowed' },
    });
  });

  it('asks again when the profile create still refuses after the role call', async () => {
    const d = deps({
      createProfile: jest.fn<Promise<typeof PROFILE>, []>(async () => {
        throw apiError(REFERRAL_ERROR_CODES.ReferralCodeRequired);
      }),
    });
    await expect(createProfileWithReferral({ referralCode: '7KQ4M2XA', ...d })).resolves.toEqual({
      kind: 'referralRefused',
      failure: { kind: 'required' },
    });
  });

  it('rethrows any other role-call failure without creating the profile', async () => {
    const offline = new TypeError('Network request failed');
    const d = deps({
      setRole: jest.fn<Promise<unknown>, [SetRoleInput]>(async () => {
        throw offline;
      }),
    });
    await expect(createProfileWithReferral({ referralCode: '7KQ4M2XA', ...d })).rejects.toBe(offline);
    expect(d.createProfile).not.toHaveBeenCalled();
  });

  it('rethrows any other profile-create failure (409 stays the screen\'s)', async () => {
    const conflict = Object.assign(new Error('conflict'), { status: 409 });
    const d = deps({
      createProfile: jest.fn<Promise<typeof PROFILE>, []>(async () => {
        throw conflict;
      }),
    });
    await expect(createProfileWithReferral({ referralCode: undefined, ...d })).rejects.toBe(conflict);
  });
});
