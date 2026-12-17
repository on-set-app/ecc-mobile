import { DEFAULT_SIGNUP_CONFIG, type SignupConfig } from '../shared/dto/referral';
import { Roles } from '../shared/enums';

import { REFERRAL_ERROR_CODES } from './referral-error-codes';
import {
  checkStateFromResult,
  checkStateNote,
  currentCheckState,
  inviteCodeFromText,
  isPlausibleReferralCode,
  localCheckState,
  pausedConfigNote,
  referralFailureFieldNote,
  referralFailureFromError,
  referralFailureNote,
  referralFieldRequired,
  referralFieldVisible,
  referralDraftValue,
  referralPrefill,
  referralSubmitIssue,
  joinSignupReferralCode,
  roleCallReferralCode,
  signupConfigFrom,
  type ReferralCheckState,
} from './referral-signup';

const REQUIRED: SignupConfig = { ...DEFAULT_SIGNUP_CONFIG, talentReferralRequired: true };

describe('signup config', () => {
  it('reads a well-formed payload', () => {
    expect(signupConfigFrom(REQUIRED)).toEqual(REQUIRED);
  });

  it.each([null, undefined, {}, { talentReferralRequired: 'yes' }, 'oops'])(
    'falls back to not required for %j (old server, 404, garbage)',
    (payload) => {
      expect(signupConfigFrom(payload)).toEqual(DEFAULT_SIGNUP_CONFIG);
    },
  );
});

describe('the Referral code field', () => {
  it('is hidden when the switch is off', () => {
    expect(referralFieldVisible({ isTalent: true, config: DEFAULT_SIGNUP_CONFIG, revealed: false })).toBe(false);
  });

  it('shows for a talent when the switch is on', () => {
    expect(referralFieldVisible({ isTalent: true, config: REQUIRED, revealed: false })).toBe(true);
  });

  it('never shows to a producer', () => {
    expect(referralFieldVisible({ isTalent: false, config: REQUIRED, revealed: true })).toBe(false);
  });

  it('is revealed by REFERRAL_CODE_REQUIRED even when the config said off', () => {
    expect(referralFieldVisible({ isTalent: true, config: DEFAULT_SIGNUP_CONFIG, revealed: true })).toBe(true);
  });

  it('says sign-ups are paused before anything is typed, in the current language', () => {
    const paused: SignupConfig = {
      ...REQUIRED,
      referralsPaused: true,
      referralsPausedMessage: { en: 'Back on Monday', ar: 'راجعين يوم الاتنين' },
    };
    expect(pausedConfigNote(paused, 'ar')).toEqual({ tone: 'error', text: 'راجعين يوم الاتنين' });
    expect(pausedConfigNote({ ...paused, referralsPausedMessage: null }, 'en')).toEqual({
      tone: 'error',
      key: 'referral.errors.paused',
    });
    expect(pausedConfigNote({ ...paused, talentReferralRequired: false }, 'en')).toBeNull();
  });
});

describe('codes typed or pasted', () => {
  it.each([
    ['https://on-set.app/i/7KQ4M2XA', '7KQ4M2XA'],
    ['onset://i/7kq4m2xa', '7KQ4M2XA'],
    ['Join me: https://on-set.app/i/AUC-THEATRE?x=1', 'AUCTHEATRE'],
    [' ONSET-7KQ4 M2XA ', '7KQ4M2XA'],
  ])('%j gives %j', (text, code) => {
    expect(inviteCodeFromText(text)).toBe(code);
  });

  it.each([
    ['7KQ4M2XA', true],
    ['AUCTHEATRE', true],
    ['ABC', false],
    ['A'.repeat(25), false],
    ['7KQ4/M2', false],
  ])('%j plausible: %s', (code, plausible) => {
    expect(isPlausibleReferralCode(code)).toBe(plausible);
  });
});

describe('check results under the field', () => {
  it('names the inviter', () => {
    const state = checkStateFromResult('7KQ4M2XA', {
      valid: true,
      code: '7KQ4M2XA',
      displayCode: 'ONSET-7KQ4M2XA',
      kind: 'PERSONAL',
      inviterFirstName: 'Mona',
      inviterPhotoUrl: null,
      partnerName: null,
    });
    expect(checkStateNote(state, 'en')).toEqual({
      tone: 'helper',
      key: 'referral.field.invitedBy',
      params: { name: 'Mona' },
    });
  });

  it('names the partner of a campaign code', () => {
    const state = checkStateFromResult('AUCTHEATRE', {
      valid: true,
      code: 'AUCTHEATRE',
      displayCode: 'AUC-THEATRE',
      kind: 'CAMPAIGN',
      inviterFirstName: null,
      inviterPhotoUrl: null,
      partnerName: 'AUC Theatre',
    });
    expect(checkStateNote(state, 'en')).toEqual({
      tone: 'helper',
      key: 'referral.field.invitedBy',
      params: { name: 'AUC Theatre' },
    });
  });

  it('accepts a campaign code with no partner without a name', () => {
    const state = checkStateFromResult('SPRING', {
      valid: true,
      code: 'SPRING',
      displayCode: 'SPRING',
      kind: 'CAMPAIGN',
      inviterFirstName: null,
      inviterPhotoUrl: null,
      partnerName: null,
    });
    expect(checkStateNote(state, 'en')).toEqual({ tone: 'helper', key: 'referral.field.valid' });
  });

  it.each([
    ['NOT_FOUND', 'referral.errors.notFound'],
    ['USED_UP', 'referral.errors.usedUp'],
    ['EXPIRED', 'referral.errors.expired'],
    ['REVOKED', 'referral.errors.revoked'],
    ['PAUSED', 'referral.errors.paused'],
  ] as const)('reason %s shows %s', (reason, key) => {
    const state = checkStateFromResult('7KQ4M2XA', { valid: false, reason });
    expect(checkStateNote(state, 'en')).toEqual({ tone: 'error', key });
  });

  it('shows the paused message in the current language', () => {
    const state = checkStateFromResult('7KQ4M2XA', {
      valid: false,
      reason: 'PAUSED',
      pausedMessage: { en: 'Paused for Eid', ar: 'واقفين لحد بعد العيد' },
    });
    expect(checkStateNote(state, 'en')).toEqual({ tone: 'error', text: 'Paused for Eid' });
    expect(checkStateNote(state, 'ar')).toEqual({ tone: 'error', text: 'واقفين لحد بعد العيد' });
  });

  it('says nothing while empty or when the check could not run', () => {
    expect(checkStateNote({ kind: 'empty' }, 'en')).toBeNull();
    expect(checkStateNote({ kind: 'unknown', code: 'X' }, 'en')).toBeNull();
  });

  it('calls a malformed code one that does not exist, without asking the server', () => {
    expect(checkStateNote({ kind: 'malformed' }, 'en')).toEqual({
      tone: 'error',
      key: 'referral.errors.notFound',
    });
  });
});

describe('Create account with the field', () => {
  const visible = true;

  it('needs a code when the field is shown', () => {
    expect(referralSubmitIssue({ visible, state: { kind: 'empty' } }, 'en')).toEqual({
      tone: 'error',
      key: 'referral.errors.required',
    });
  });

  it('blocks a code the check already refused', () => {
    const state: ReferralCheckState = { kind: 'invalid', code: 'X', reason: 'EXPIRED', pausedMessage: null };
    expect(referralSubmitIssue({ visible, state }, 'en')).toEqual({
      tone: 'error',
      key: 'referral.errors.expired',
    });
  });

  it.each<ReferralCheckState>([
    { kind: 'checking', code: '7KQ4M2XA' },
    { kind: 'unknown', code: '7KQ4M2XA' },
    { kind: 'valid', code: '7KQ4M2XA', inviterFirstName: null, partnerName: null },
  ])('lets the server decide on %j', (state) => {
    expect(referralSubmitIssue({ visible, state }, 'en')).toBeNull();
  });

  it('asks nothing when the field is hidden', () => {
    expect(referralSubmitIssue({ visible: false, state: { kind: 'empty' } }, 'en')).toBeNull();
  });

  it('lets an optional field go empty (the talent join screen, switch off)', () => {
    expect(referralSubmitIssue({ visible, required: false, state: { kind: 'empty' } }, 'en')).toBeNull();
  });

  it('still blocks a refused code in an optional field', () => {
    const state: ReferralCheckState = { kind: 'malformed' };
    expect(referralSubmitIssue({ visible, required: false, state }, 'en')).toEqual({
      tone: 'error',
      key: 'referral.errors.notFound',
    });
  });
});

describe('the talent join screen (2026-12-17)', () => {
  it('always shows the field to a talent, never to a producer', () => {
    const base = { config: DEFAULT_SIGNUP_CONFIG, revealed: false, alwaysForTalent: true };
    expect(referralFieldVisible({ ...base, isTalent: true })).toBe(true);
    expect(referralFieldVisible({ ...base, isTalent: false })).toBe(false);
  });

  it('requires a code only while the switch is on, or the server asked', () => {
    expect(referralFieldRequired({ isTalent: true, config: DEFAULT_SIGNUP_CONFIG, revealed: false })).toBe(false);
    expect(referralFieldRequired({ isTalent: true, config: REQUIRED, revealed: false })).toBe(true);
    expect(referralFieldRequired({ isTalent: true, config: DEFAULT_SIGNUP_CONFIG, revealed: true })).toBe(true);
    expect(referralFieldRequired({ isTalent: false, config: REQUIRED, revealed: true })).toBe(false);
  });
});

describe('referralPrefill', () => {
  it('fills from the invite link when nothing was typed', () => {
    expect(referralPrefill({ edited: false, draftCode: undefined, pendingInvite: '7KQ4M2XA' })).toBe('7KQ4M2XA');
  });

  it('prefers what was typed earlier on this device', () => {
    expect(referralPrefill({ edited: false, draftCode: 'ABCD2345', pendingInvite: '7KQ4M2XA' })).toBe('ABCD2345');
  });

  it('never overwrites a field the user has typed in', () => {
    expect(referralPrefill({ edited: true, draftCode: 'ABCD2345', pendingInvite: '7KQ4M2XA' })).toBeNull();
  });

  it('leaves the field alone when there is nothing to fill', () => {
    expect(referralPrefill({ edited: false, draftCode: ' ', pendingInvite: null })).toBeNull();
  });

  it('does not bring back an invite code the talent cleared', () => {
    expect(referralPrefill({ edited: false, draftCode: '', pendingInvite: '7KQ4M2XA' })).toBeNull();
  });
});

describe('referralDraftValue', () => {
  it('keeps a typed code, trimmed', () => {
    expect(referralDraftValue(' 7KQ4M2XA ', true)).toBe('7KQ4M2XA');
  });

  it("records a field cleared by hand as '', and an untouched empty one as nothing", () => {
    expect(referralDraftValue('  ', true)).toBe('');
    expect(referralDraftValue('', false)).toBeUndefined();
  });
});

describe('POST /auth/role failures', () => {
  const apiError = (code: string, params?: Record<string, unknown>) => ({ status: 400, code, params });

  it('REFERRAL_CODE_REQUIRED reveals the field as required', () => {
    const failure = referralFailureFromError(apiError(REFERRAL_ERROR_CODES.ReferralCodeRequired));
    expect(failure).toEqual({ kind: 'required' });
    expect(referralFailureNote(failure!, 'en')).toEqual({ tone: 'error', key: 'referral.errors.required' });
  });

  it('a seat taken between the check and the call is "just used up"', () => {
    const failure = referralFailureFromError(
      apiError(REFERRAL_ERROR_CODES.ReferralCodeInvalid, { reason: 'USED_UP' }),
    );
    expect(referralFailureNote(failure!, 'en')).toEqual({ tone: 'error', key: 'referral.errors.justUsedUp' });
  });

  it.each([
    ['NOT_FOUND', 'referral.errors.notFound'],
    ['EXPIRED', 'referral.errors.expired'],
    ['REVOKED', 'referral.errors.revoked'],
  ])('REFERRAL_CODE_INVALID %s shows %s', (reason, key) => {
    const failure = referralFailureFromError(apiError(REFERRAL_ERROR_CODES.ReferralCodeInvalid, { reason }));
    expect(referralFailureNote(failure!, 'en')).toEqual({ tone: 'error', key });
  });

  it('reads the reason from a nested details object too', () => {
    const failure = referralFailureFromError(
      apiError(REFERRAL_ERROR_CODES.ReferralCodeInvalid, {
        details: { reason: 'PAUSED', pausedMessage: { en: 'Later', ar: 'بعدين' } },
      }),
    );
    expect(referralFailureNote(failure!, 'ar')).toEqual({ tone: 'error', text: 'بعدين' });
  });

  it('treats an unknown reason as a code that does not exist', () => {
    const failure = referralFailureFromError(apiError(REFERRAL_ERROR_CODES.ReferralCodeInvalid, { reason: 'NEW' }));
    expect(referralFailureNote(failure!, 'en')).toEqual({ tone: 'error', key: 'referral.errors.notFound' });
  });

  it('EMAIL_NOT_ALLOWED is a form error about the address', () => {
    const failure = referralFailureFromError(apiError(REFERRAL_ERROR_CODES.EmailNotAllowed));
    expect(failure).toEqual({ kind: 'emailNotAllowed' });
    expect(referralFailureNote(failure!, 'en')).toEqual({ tone: 'form', key: 'referral.errors.emailNotAllowed' });
  });

  it('anything else is not a referral failure', () => {
    expect(referralFailureFromError(apiError('VALIDATION_FAILED'))).toBeNull();
    expect(referralFailureFromError(new Error('offline'))).toBeNull();
    expect(referralFailureFromError(null)).toBeNull();
  });
});

describe('the line a refusal leaves under the field', () => {
  it('says "required" under an empty field', () => {
    expect(referralFailureFieldNote({ kind: 'required' }, 'en', '')).toEqual({
      tone: 'error',
      key: 'referral.errors.required',
    });
  });

  it('says nothing over a pre-filled code that was never sent (profile safety net)', () => {
    expect(referralFailureFieldNote({ kind: 'required' }, 'en', '7KQ4M2XA')).toBeNull();
  });

  it('says why a sent code was refused', () => {
    expect(
      referralFailureFieldNote({ kind: 'invalid', reason: 'EXPIRED', pausedMessage: null }, 'en', '7KQ4M2XA'),
    ).toEqual({ tone: 'error', key: 'referral.errors.expired' });
  });

  it('leaves a form-level refusal off the field', () => {
    expect(referralFailureFieldNote({ kind: 'emailNotAllowed' }, 'en', '7KQ4M2XA')).toBeNull();
  });
});

describe('the code a join-screen sign-up sends', () => {
  it('sends the field, normalised, for a talent', () => {
    expect(joinSignupReferralCode({ role: Roles.TALENT, fieldCode: 'onset-7kq4 m2xa' })).toBe('7KQ4M2XA');
  });

  it('sends nothing when the talent cleared the field, even with an invite link kept', () => {
    // The invite is not an input here at all: the field is the only source.
    expect(joinSignupReferralCode({ role: Roles.TALENT, fieldCode: '' })).toBeUndefined();
    expect(joinSignupReferralCode({ role: Roles.TALENT, fieldCode: '  ' })).toBeUndefined();
    expect(joinSignupReferralCode({ role: Roles.TALENT, fieldCode: undefined })).toBeUndefined();
  });

  it('sends nothing for a producer', () => {
    expect(joinSignupReferralCode({ role: Roles.PRODUCER, fieldCode: '7KQ4M2XA' })).toBeUndefined();
  });
});

describe('the code sent with POST /auth/role', () => {
  it('sends the field, normalised, for a talent', () => {
    expect(roleCallReferralCode({ role: Roles.TALENT, fieldCode: 'onset-7kq4 m2xa', pendingInvite: null })).toBe(
      '7KQ4M2XA',
    );
  });

  it('falls back to the invite link code when the field is empty', () => {
    expect(roleCallReferralCode({ role: Roles.TALENT, fieldCode: '', pendingInvite: 'AUCTHEATRE' })).toBe(
      'AUCTHEATRE',
    );
  });

  it('sends nothing for a producer', () => {
    expect(
      roleCallReferralCode({ role: Roles.PRODUCER, fieldCode: '7KQ4M2XA', pendingInvite: '7KQ4M2XA' }),
    ).toBeUndefined();
  });

  it('sends nothing when there is no code', () => {
    expect(roleCallReferralCode({ role: Roles.TALENT, fieldCode: '  ', pendingInvite: null })).toBeUndefined();
  });
});

describe('what the check shows while typing', () => {
  const valid: ReferralCheckState = { kind: 'valid', code: '7KQ4M2XA', inviterFirstName: 'Mona', partnerName: null };

  it('is empty with nothing typed', () => {
    expect(currentCheckState({ code: '', debouncedCode: '', localState: { kind: 'empty' }, answer: null })).toEqual({
      kind: 'empty',
    });
  });

  it('says nothing while the code is still changing', () => {
    expect(
      currentCheckState({ code: '7KQ4M2X', debouncedCode: '7KQ4M2XA', localState: null, answer: { code: '7KQ4M2XA', state: valid } }),
    ).toEqual({ kind: 'unknown', code: '7KQ4M2X' });
  });

  it('is checking until the answer for this code arrives', () => {
    expect(
      currentCheckState({ code: 'AUCTHEATRE', debouncedCode: 'AUCTHEATRE', localState: null, answer: { code: '7KQ4M2XA', state: valid } }),
    ).toEqual({ kind: 'checking', code: 'AUCTHEATRE' });
  });

  it('shows the answer for this code', () => {
    expect(
      currentCheckState({ code: '7KQ4M2XA', debouncedCode: '7KQ4M2XA', localState: null, answer: { code: '7KQ4M2XA', state: valid } }),
    ).toEqual(valid);
  });

  it('shows a malformed code without an answer', () => {
    expect(currentCheckState({ code: 'AB', debouncedCode: 'AB', localState: { kind: 'malformed' }, answer: null })).toEqual({
      kind: 'malformed',
    });
  });
});

describe('a code too short to be one', () => {
  it('stays quiet while typing and asks no server', () => {
    expect(localCheckState('7KQ')).toEqual({ kind: 'unknown', code: '7KQ' });
    expect(checkStateNote({ kind: 'unknown', code: '7KQ' }, 'en')).toBeNull();
  });

  it('is stopped at Create account as a code that does not exist', () => {
    expect(referralSubmitIssue({ visible: true, state: { kind: 'unknown', code: '7KQ' } }, 'en')).toEqual({
      tone: 'error',
      key: 'referral.errors.notFound',
    });
  });

  it('still flags wrong characters straight away', () => {
    expect(localCheckState('7K/')).toEqual({ kind: 'malformed' });
    expect(localCheckState('7KQ4M2XA')).toBeNull();
  });
});
