import ar from '../i18n/locales/ar.json';
import en from '../i18n/locales/en.json';

import {
  ACCOUNT_TYPE_UNAVAILABLE_KEY,
  VERIFY_EMAIL_KEYS,
  accountTypeChoices,
  accountTypeOutcome,
  verifyCheckPlacement,
  verifySendOutcome,
} from './code-auth';

const err = (status: number, code?: string, params?: Record<string, unknown>) => ({ status, code, params });

function lookUp(locale: unknown, key: string): unknown {
  return key
    .split('.')
    .reduce<unknown>(
      (node, part) => (typeof node === 'object' && node !== null ? (node as Record<string, unknown>)[part] : undefined),
      locale,
    );
}

describe('copy', () => {
  it.each([...Object.values(VERIFY_EMAIL_KEYS), ACCOUNT_TYPE_UNAVAILABLE_KEY])('%s exists in both languages', (key) => {
    expect(typeof lookUp(en, key)).toBe('string');
    expect(typeof lookUp(ar, key)).toBe('string');
  });
});

describe('sending the verification code', () => {
  it('is sent on 204', () => {
    expect(verifySendOutcome(null)).toEqual({ kind: 'sent' });
  });

  it('goes on when there is nothing to verify (409 EMAIL_ALREADY_VERIFIED)', () => {
    expect(verifySendOutcome(err(409, 'EMAIL_ALREADY_VERIFIED'))).toEqual({ kind: 'alreadyVerified' });
  });

  it("waits the server's cooldown (429 OTP_RESEND_COOLDOWN), 30 s when it gives none", () => {
    expect(verifySendOutcome(err(429, 'OTP_RESEND_COOLDOWN', { retryAfterSeconds: 12 }))).toEqual({
      kind: 'cooldown',
      seconds: 12,
    });
    expect(verifySendOutcome(err(429, 'OTP_RESEND_COOLDOWN'))).toEqual({ kind: 'cooldown', seconds: 30 });
  });

  it("waits out the send limit (429 OTP_TOO_MANY_ATTEMPTS with retryAfterSeconds) for the server's time", () => {
    expect(verifySendOutcome(err(429, 'OTP_TOO_MANY_ATTEMPTS', { retryAfterSeconds: 3600 }))).toEqual({
      kind: 'limited',
      seconds: 3600,
    });
  });

  it('says anything else as the general lines', () => {
    expect(verifySendOutcome(err(429, 'OTP_TOO_MANY_ATTEMPTS'))).toEqual({ kind: 'message', key: 'auth.errors.tooMany' });
    expect(verifySendOutcome(err(0))).toEqual({ kind: 'message', key: 'auth.errors.network' });
    expect(verifySendOutcome(err(502))).toEqual({ kind: 'message', key: 'auth.errors.generic' });
  });
});

describe('checking the verification code', () => {
  it('puts a wrong code under the field', () => {
    expect(verifyCheckPlacement(err(400, 'OTP_INVALID'))).toEqual({
      kind: 'code',
      key: VERIFY_EMAIL_KEYS.invalid,
      offerResend: false,
    });
  });

  it('offers a new code when there is no live one, or five tries used it up', () => {
    expect(verifyCheckPlacement(err(400, 'OTP_EXPIRED'))).toEqual({
      kind: 'code',
      key: VERIFY_EMAIL_KEYS.expired,
      offerResend: true,
    });
    expect(verifyCheckPlacement(err(429, 'OTP_TOO_MANY_ATTEMPTS'))).toEqual({
      kind: 'code',
      key: VERIFY_EMAIL_KEYS.used,
      offerResend: true,
    });
  });

  it('reads OTP_TOO_MANY_ATTEMPTS with retryAfterSeconds as the 429 limit', () => {
    expect(verifyCheckPlacement(err(429, 'OTP_TOO_MANY_ATTEMPTS', { retryAfterSeconds: 60 }))).toEqual({
      kind: 'message',
      key: 'auth.errors.tooMany',
    });
  });
});

describe('Choose your account', () => {
  it('lists Talent, Producer and Parent / guardian, the last not open while the switch is off', () => {
    expect(accountTypeChoices(false)).toEqual([
      { type: 'TALENT', available: true },
      { type: 'PRODUCER', available: true },
      { type: 'GUARDIAN', available: false },
    ]);
  });

  it('opens Parent / guardian while the switch is on', () => {
    expect(accountTypeChoices(true).find((row) => row.type === 'GUARDIAN')).toEqual({
      type: 'GUARDIAN',
      available: true,
    });
  });

  it('reads the account-type refusals', () => {
    expect(accountTypeOutcome(err(409, 'ACCOUNT_TYPE_ALREADY_SET', { type: 'PRODUCER' }), 'TALENT')).toEqual({
      kind: 'alreadySet',
    });
    expect(accountTypeOutcome(err(403, 'ACCOUNT_TYPE_UNAVAILABLE', { type: 'GUARDIAN' }), 'GUARDIAN')).toEqual({
      kind: 'unavailable',
      key: ACCOUNT_TYPE_UNAVAILABLE_KEY,
    });
  });

  it("hands a talent's referral refusals to the field", () => {
    expect(accountTypeOutcome(err(400, 'REFERRAL_CODE_REQUIRED'), 'TALENT')).toEqual({
      kind: 'referral',
      failure: { kind: 'required' },
    });
    expect(
      accountTypeOutcome(
        err(400, 'REFERRAL_CODE_INVALID', { reason: 'PAUSED', pausedMessage: { en: 'Paused', ar: 'واقف' } }),
        'TALENT',
      ),
    ).toEqual({ kind: 'referral', failure: { kind: 'invalid', reason: 'PAUSED', pausedMessage: { en: 'Paused', ar: 'واقف' } } });
    expect(accountTypeOutcome(err(400, 'EMAIL_NOT_ALLOWED'), 'TALENT')).toEqual({
      kind: 'referral',
      failure: { kind: 'emailNotAllowed' },
    });
  });

  it('says the rest as the general lines, a producer never reading a referral refusal', () => {
    expect(accountTypeOutcome(err(400, 'REFERRAL_CODE_REQUIRED'), 'PRODUCER')).toEqual({
      kind: 'message',
      key: 'auth.errors.generic',
    });
    expect(accountTypeOutcome(err(429), 'TALENT')).toEqual({ kind: 'message', key: 'auth.errors.tooMany' });
  });
});
