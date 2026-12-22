import type { AccountTypeBody } from '../shared/dto/auth';

import { REFERRAL_ERROR_CODES } from './referral-error-codes';
import { createProfileWithReferral, profileReferralFailure, setupReferralCode } from './referral-profile-create';

// POST /v1/talents/me can answer REFERRAL_CODE_REQUIRED / _INVALID for a
// talent whose role is confirmed but who has no profile and no redemption
// (referral contract §4, safety net). The wizard then shows the Referral
// code field, redeems through POST /auth/account-type and creates the profile again.

function apiError(code: string, params?: Record<string, unknown>) {
  return Object.assign(new Error(code), { status: 400, code, params });
}

const PROFILE = { id: 't1' };

function deps(overrides: {
  chooseAccountType?: jest.Mock<Promise<unknown>, [AccountTypeBody]>;
  createProfile?: jest.Mock<Promise<typeof PROFILE>, []>;
  sentCodes?: Set<string>;
} = {}) {
  const sentCodes = overrides.sentCodes ?? new Set<string>();
  return {
    sentCodes,
    onCodeSent: jest.fn((code: string) => sentCodes.add(code)),
    chooseAccountType: overrides.chooseAccountType ?? jest.fn<Promise<unknown>, [AccountTypeBody]>(async () => ({})),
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
    ['EMAIL_NOT_ALLOWED (a type-call refusal only)', apiError(REFERRAL_ERROR_CODES.EmailNotAllowed)],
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
    expect(d.chooseAccountType).not.toHaveBeenCalled();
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
    expect(d.chooseAccountType).not.toHaveBeenCalled();
  });

  it('redeems the code through POST /auth/account-type as a talent (never POST /auth/role), then creates the profile', async () => {
    const calls: string[] = [];
    const d = deps({
      chooseAccountType: jest.fn<Promise<unknown>, [AccountTypeBody]>(async () => {
        calls.push('type');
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
    expect(d.chooseAccountType).toHaveBeenCalledWith({ type: 'TALENT', referralCode: '7KQ4M2XA' });
    expect(calls).toEqual(['type', 'profile']);
  });

  it('stops before the profile when the type call refuses the code', async () => {
    const d = deps({
      chooseAccountType: jest.fn<Promise<unknown>, [AccountTypeBody]>(async () => {
        throw apiError(REFERRAL_ERROR_CODES.ReferralCodeInvalid, { reason: 'USED_UP' });
      }),
    });
    await expect(createProfileWithReferral({ referralCode: '7KQ4M2XA', ...d })).resolves.toEqual({
      kind: 'referralRefused',
      failure: { kind: 'invalid', reason: 'USED_UP', pausedMessage: null },
    });
    expect(d.createProfile).not.toHaveBeenCalled();
  });

  it('passes a type-call refusal about the email on to the field too', async () => {
    const d = deps({
      chooseAccountType: jest.fn<Promise<unknown>, [AccountTypeBody]>(async () => {
        throw apiError(REFERRAL_ERROR_CODES.EmailNotAllowed);
      }),
    });
    await expect(createProfileWithReferral({ referralCode: '7KQ4M2XA', ...d })).resolves.toEqual({
      kind: 'referralRefused',
      failure: { kind: 'emailNotAllowed' },
    });
  });

  it.each([
    [REFERRAL_ERROR_CODES.ReferralCodeRequired, {}, { kind: 'required' }],
    [REFERRAL_ERROR_CODES.ReferralCodeInvalid, { reason: 'EXPIRED' }, { kind: 'invalid', reason: 'EXPIRED', pausedMessage: null }],
  ])('shows %s from the profile create after the type call, under the field', async (code, params, failure) => {
    const d = deps({
      createProfile: jest.fn<Promise<typeof PROFILE>, []>(async () => {
        throw apiError(code, params);
      }),
    });
    await expect(createProfileWithReferral({ referralCode: '7KQ4M2XA', ...d })).resolves.toEqual({
      kind: 'referralRefused',
      failure,
    });
    expect(d.chooseAccountType).toHaveBeenCalledTimes(1);
    expect(d.onCodeSent).toHaveBeenCalledWith('7KQ4M2XA');
  });

  it('never sends the same code twice: the next Continue goes straight to the profile', async () => {
    const d = deps({
      sentCodes: new Set(['7KQ4M2XA']),
      createProfile: jest.fn<Promise<typeof PROFILE>, []>(async () => {
        throw apiError(REFERRAL_ERROR_CODES.ReferralCodeRequired);
      }),
    });
    await expect(createProfileWithReferral({ referralCode: '7KQ4M2XA', ...d })).resolves.toEqual({
      kind: 'referralRefused',
      failure: { kind: 'required' },
    });
    expect(d.chooseAccountType).not.toHaveBeenCalled();
  });

  it('sends a different code once', async () => {
    const d = deps({ sentCodes: new Set(['7KQ4M2XA']) });
    await createProfileWithReferral({ referralCode: 'AUCTHEATRE', ...d });
    expect(d.chooseAccountType).toHaveBeenCalledWith({ type: 'TALENT', referralCode: 'AUCTHEATRE' });
  });

  it('rethrows any other type-call failure without creating the profile', async () => {
    const offline = new TypeError('Network request failed');
    const d = deps({
      chooseAccountType: jest.fn<Promise<unknown>, [AccountTypeBody]>(async () => {
        throw offline;
      }),
    });
    await expect(createProfileWithReferral({ referralCode: '7KQ4M2XA', ...d })).rejects.toBe(offline);
    expect(d.createProfile).not.toHaveBeenCalled();
    expect(d.onCodeSent).not.toHaveBeenCalled();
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

describe('the code from the setup basics step', () => {
  it('is sent with the account-type call before the profile create', async () => {
    const calls: string[] = [];
    const d = deps({
      chooseAccountType: jest.fn<Promise<unknown>, [AccountTypeBody]>(async () => {
        calls.push('account-type');
        return {};
      }),
      createProfile: jest.fn<Promise<typeof PROFILE>, []>(async () => {
        calls.push('profile');
        return PROFILE;
      }),
    });
    const outcome = await createProfileWithReferral({ referralCode: setupReferralCode(' ab12cd '), ...d });
    expect(outcome).toEqual({ kind: 'created', profile: PROFILE });
    expect(d.chooseAccountType).toHaveBeenCalledWith({ type: 'TALENT', referralCode: 'AB12CD' });
    expect(calls).toEqual(['account-type', 'profile']);
  });

  it.each([
    ['an empty field', ''],
    ['a field of spaces', '   '],
    ['no code at all', undefined],
  ])('sends nothing for %s', async (_label, value) => {
    expect(setupReferralCode(value)).toBeUndefined();
    const d = deps();
    await createProfileWithReferral({ referralCode: setupReferralCode(value), ...d });
    expect(d.chooseAccountType).not.toHaveBeenCalled();
    expect(d.createProfile).toHaveBeenCalledTimes(1);
  });

  it('is not sent again once the type call took it', async () => {
    const d = deps({ sentCodes: new Set(['AB12CD']) });
    await createProfileWithReferral({ referralCode: setupReferralCode('AB12CD'), ...d });
    expect(d.chooseAccountType).not.toHaveBeenCalled();
  });
});
