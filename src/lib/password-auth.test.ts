import ar from '../i18n/locales/ar.json';
import en from '../i18n/locales/en.json';

import {
  AUTH_FORM_ERROR_KEYS,
  emailIssueKey,
  forgotPasswordResult,
  forgotPasswordStep,
  newPasswordIssueKey,
  parsedEmail,
  resetErrorPlacement,
  signInErrorMessageKey,
  signInFormIssues,
  signUpErrorPlacement,
  signUpFormIssues,
} from './password-auth';

const err = (status: number, code?: string, params?: Record<string, unknown>) => ({ status, code, params });

function lookUp(locale: unknown, key: string): unknown {
  return key
    .split('.')
    .reduce<unknown>(
      (node, part) =>
        typeof node === 'object' && node !== null ? (node as Record<string, unknown>)[part] : undefined,
      locale,
    );
}

describe('copy keys', () => {
  it.each(Object.values(AUTH_FORM_ERROR_KEYS))('%s exists in both languages', (key) => {
    expect(typeof lookUp(en, key)).toBe('string');
    expect(typeof lookUp(ar, key)).toBe('string');
  });
});

describe('email', () => {
  it('keys the address the way the server does', () => {
    expect(parsedEmail('  Mona@Example.COM ')).toBe('mona@example.com');
    expect(parsedEmail('mona@')).toBeNull();
  });

  it('asks for one, then for a valid one', () => {
    expect(emailIssueKey('   ')).toBe(AUTH_FORM_ERROR_KEYS.emailRequired);
    expect(emailIssueKey('mona@')).toBe(AUTH_FORM_ERROR_KEYS.emailInvalid);
    expect(emailIssueKey('mona@example.com')).toBeNull();
  });
});

describe('the password rule: 8 characters or more, nothing else', () => {
  it.each([
    ['', AUTH_FORM_ERROR_KEYS.passwordRequired],
    ['1234567', AUTH_FORM_ERROR_KEYS.passwordShort],
    ['12345678', null],
    ['aaaaaaaa', null],
    ['        ', null],
  ])('%j → %s', (raw, key) => {
    expect(newPasswordIssueKey(raw)).toBe(key);
  });
});

describe('form issues', () => {
  it('sign-up checks both fields', () => {
    expect(signUpFormIssues({ email: '', password: 'short' })).toEqual({
      email: AUTH_FORM_ERROR_KEYS.emailRequired,
      password: AUTH_FORM_ERROR_KEYS.passwordShort,
    });
    expect(signUpFormIssues({ email: 'a@b.co', password: '12345678' })).toEqual({});
  });

  it('sign-in only asks for a password, never applies the new-password rule', () => {
    expect(signInFormIssues({ email: 'a@b.co', password: 'x' })).toEqual({});
    expect(signInFormIssues({ email: 'a@b.co', password: '' })).toEqual({
      password: AUTH_FORM_ERROR_KEYS.passwordRequired,
    });
  });
});

describe('sign-up refusals', () => {
  it('puts EMAIL_IN_USE under the email and WEAK_PASSWORD under the password', () => {
    expect(signUpErrorPlacement(err(409, 'EMAIL_IN_USE'))).toEqual({
      kind: 'form',
      fields: { email: AUTH_FORM_ERROR_KEYS.emailInUse },
      messageKey: null,
    });
    expect(signUpErrorPlacement(err(400, 'WEAK_PASSWORD'))).toEqual({
      kind: 'form',
      fields: { password: AUTH_FORM_ERROR_KEYS.weakPassword },
      messageKey: null,
    });
  });

  it('hands a refused referral code to the referral field', () => {
    expect(signUpErrorPlacement(err(400, 'REFERRAL_CODE_REQUIRED'))).toEqual({
      kind: 'referral',
      failure: { kind: 'required' },
    });
  });

  it('says anything else once, above the button', () => {
    expect(signUpErrorPlacement(err(0))).toEqual({ kind: 'form', fields: {}, messageKey: 'auth.errors.network' });
    expect(signUpErrorPlacement(err(500))).toEqual({ kind: 'form', fields: {}, messageKey: 'auth.errors.generic' });
  });
});

describe('sign-in refusals', () => {
  it('never says which part is wrong', () => {
    expect(signInErrorMessageKey(err(401, 'INVALID_CREDENTIALS'))).toBe(AUTH_FORM_ERROR_KEYS.invalidCredentials);
  });

  it('points an account with no password to Apple, Google or Forgot password', () => {
    expect(signInErrorMessageKey(err(409, 'PASSWORD_NOT_SET'))).toBe(AUTH_FORM_ERROR_KEYS.passwordNotSet);
  });

  it('falls back to the general lines', () => {
    expect(signInErrorMessageKey(err(429))).toBe('auth.errors.tooMany');
    expect(signInErrorMessageKey(err(403, 'ACCOUNT_LOCKED'))).toBe('auth.errors.locked');
  });
});

describe('Forgot password?', () => {
  it('uses the typed address', () => {
    expect(forgotPasswordStep(' Mona@Example.com ')).toEqual({ kind: 'send', email: 'mona@example.com' });
  });

  it('asks for an address when none is typed, and for a valid one', () => {
    expect(forgotPasswordStep('')).toEqual({ kind: 'askEmail', fieldKey: AUTH_FORM_ERROR_KEYS.askEmailForReset });
    expect(forgotPasswordStep('mona@')).toEqual({ kind: 'askEmail', fieldKey: AUTH_FORM_ERROR_KEYS.emailInvalid });
  });

  it('answers neutrally, whether or not the address has an account', () => {
    expect(forgotPasswordResult(null)).toEqual({ tone: 'notice', key: AUTH_FORM_ERROR_KEYS.resetLinkSent });
    expect(forgotPasswordResult(err(404, 'ACCOUNT_NOT_FOUND'))).toEqual({
      tone: 'notice',
      key: AUTH_FORM_ERROR_KEYS.resetLinkSent,
    });
  });

  it('says so when no email can be on its way', () => {
    expect(forgotPasswordResult(err(0))).toEqual({ tone: 'error', key: 'auth.errors.network' });
    expect(forgotPasswordResult(err(429))).toEqual({ tone: 'error', key: 'auth.errors.tooMany' });
    expect(forgotPasswordResult(err(503))).toEqual({ tone: 'error', key: 'auth.errors.generic' });
  });
});

describe('Set a new password refusals (all 400, confirmed)', () => {
  it('puts WEAK_PASSWORD under the field', () => {
    expect(resetErrorPlacement(err(400, 'WEAK_PASSWORD'))).toEqual({
      kind: 'field',
      field: 'password',
      key: AUTH_FORM_ERROR_KEYS.weakPassword,
    });
  });

  it('offers a new link for an expired or used one', () => {
    expect(resetErrorPlacement(err(400, 'RESET_TOKEN_EXPIRED'))).toEqual({
      kind: 'link',
      key: AUTH_FORM_ERROR_KEYS.resetExpired,
    });
    expect(resetErrorPlacement(err(400, 'RESET_TOKEN_INVALID'))).toEqual({
      kind: 'link',
      key: AUTH_FORM_ERROR_KEYS.resetInvalid,
    });
  });

  it('says anything else as a message', () => {
    expect(resetErrorPlacement(err(0))).toEqual({ kind: 'message', key: 'auth.errors.network' });
  });
});
