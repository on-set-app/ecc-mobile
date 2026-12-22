import ar from '../i18n/locales/ar.json';
import en from '../i18n/locales/en.json';

import {
  AUTH_FORM_ERROR_KEYS,
  emailIssueKey,
  forgotPasswordResult,
  cleanFullName,
  fullNameIssue,
  newPasswordIssueKey,
  parsedEmail,
  resetErrorPlacement,
  resetFormIssues,
  signInErrorMessageKey,
  signInFormIssues,
  signUpErrorPlacement,
  signUpFormIssues,
  signUpTicksIssueKey,
  weakPasswordKey,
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

describe('the password rule: 8 to 128 characters, nothing else', () => {
  it.each([
    ['', AUTH_FORM_ERROR_KEYS.passwordRequired],
    ['1234567', AUTH_FORM_ERROR_KEYS.passwordShort],
    ['12345678', null],
    ['aaaaaaaa', null],
    ['        ', null],
    ['a'.repeat(128), null],
    ['a'.repeat(129), AUTH_FORM_ERROR_KEYS.passwordLong],
    ['🎬'.repeat(128), null],
    ['🎬'.repeat(129), AUTH_FORM_ERROR_KEYS.passwordLong],
    ['🎬'.repeat(4), AUTH_FORM_ERROR_KEYS.passwordShort],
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
      fields: { email: AUTH_FORM_ERROR_KEYS.emailInUse },
      messageKey: null,
      offerSignIn: true,
    });
    expect(signUpErrorPlacement(err(400, 'WEAK_PASSWORD'))).toEqual({
      fields: { password: AUTH_FORM_ERROR_KEYS.weakPassword },
      messageKey: null,
    });
  });

  it('says anything else once, above the button', () => {
    expect(signUpErrorPlacement(err(0))).toEqual({ fields: {}, messageKey: 'auth.errors.network' });
    expect(signUpErrorPlacement(err(500))).toEqual({ fields: {}, messageKey: 'auth.errors.generic' });
  });
});

describe('WEAK_PASSWORD params.reason', () => {
  it.each([
    ['TOO_SHORT', AUTH_FORM_ERROR_KEYS.passwordShort],
    ['TOO_LONG', AUTH_FORM_ERROR_KEYS.passwordLong],
    ['BLANK', AUTH_FORM_ERROR_KEYS.passwordRequired],
    ['SOMETHING_NEW', AUTH_FORM_ERROR_KEYS.weakPassword],
  ])('%s → %s', (reason, key) => {
    expect(weakPasswordKey(err(400, 'WEAK_PASSWORD', { reason }))).toBe(key);
  });

  it('falls back to the general rule without params', () => {
    expect(weakPasswordKey(err(400, 'WEAK_PASSWORD'))).toBe(AUTH_FORM_ERROR_KEYS.weakPassword);
  });
});

describe('the sign-up ticks', () => {
  it('needs both Terms and 18 or older', () => {
    expect(signUpTicksIssueKey({ terms: true, adult: true })).toBeNull();
    expect(signUpTicksIssueKey({ terms: true, adult: false })).toBe(AUTH_FORM_ERROR_KEYS.ticksRequired);
    expect(signUpTicksIssueKey({ terms: false, adult: true })).toBe(AUTH_FORM_ERROR_KEYS.ticksRequired);
  });
});

describe('sign-in refusals', () => {
  it('never says which part is wrong', () => {
    expect(signInErrorMessageKey(err(401, 'INVALID_CREDENTIALS'))).toBe(AUTH_FORM_ERROR_KEYS.invalidCredentials);
  });

  it('says the same for an account with no password (the server answers 401 too)', () => {
    expect(signInErrorMessageKey(err(401, 'INVALID_CREDENTIALS'))).toBe(AUTH_FORM_ERROR_KEYS.invalidCredentials);
    expect(typeof lookUp(en, AUTH_FORM_ERROR_KEYS.invalidCredentials)).toBe('string');
    expect(lookUp(en, AUTH_FORM_ERROR_KEYS.invalidCredentials)).toContain('Forgot password?');
    expect(lookUp(ar, AUTH_FORM_ERROR_KEYS.invalidCredentials)).toContain('نسيت الباسورد؟');
  });

  it('falls back to the general lines', () => {
    expect(signInErrorMessageKey(err(429))).toBe('auth.errors.tooMany');
    expect(signInErrorMessageKey(err(403, 'ACCOUNT_LOCKED'))).toBe('auth.errors.locked');
  });
});

describe('Forgot password (a 6-digit code by email)', () => {
  it('goes on to the code screen whether or not the address has an account', () => {
    expect(forgotPasswordResult(null)).toEqual({ kind: 'sent' });
    expect(forgotPasswordResult(err(404, 'ACCOUNT_NOT_FOUND'))).toEqual({ kind: 'sent' });
  });

  it('stays when no email can be on its way', () => {
    expect(forgotPasswordResult(err(0))).toEqual({ kind: 'error', key: 'auth.errors.network' });
    expect(forgotPasswordResult(err(429))).toEqual({ kind: 'error', key: 'auth.errors.tooMany' });
    expect(forgotPasswordResult(err(429, undefined, { retryAfterSeconds: 600 }))).toEqual({ kind: 'wait', seconds: 600 });
    expect(forgotPasswordResult(err(503))).toEqual({ kind: 'error', key: 'auth.errors.generic' });
  });

  it('never takes a busy server (503 AUTH_BUSY) for a sent code', () => {
    expect(forgotPasswordResult(err(503, 'AUTH_BUSY'))).toEqual({ kind: 'error', key: 'auth.errors.busy' });
  });
});

describe('503 AUTH_BUSY on the password endpoints', () => {
  const busy = err(503, 'AUTH_BUSY');

  it('is a form message to retry on sign-up, sign-in and reset', () => {
    expect(signUpErrorPlacement(busy)).toEqual({ fields: {}, messageKey: 'auth.errors.busy' });
    expect(signInErrorMessageKey(busy)).toBe('auth.errors.busy');
    expect(resetErrorPlacement(busy)).toEqual({ kind: 'message', key: 'auth.errors.busy' });
  });

  it('has copy in both languages', () => {
    expect(typeof lookUp(en, 'auth.errors.busy')).toBe('string');
    expect(typeof lookUp(ar, 'auth.errors.busy')).toBe('string');
  });
});

describe('Reset password', () => {
  it('checks the code and the new password before sending', () => {
    expect(resetFormIssues({ code: '', password: '' })).toEqual({
      code: 'auth.code.errors.required',
      password: AUTH_FORM_ERROR_KEYS.passwordRequired,
    });
    expect(resetFormIssues({ code: '12 34', password: '12345678' })).toEqual({ code: 'auth.code.errors.incomplete' });
    expect(resetFormIssues({ code: '١٢٣ ٤٥٦', password: '12345678' })).toEqual({});
  });

  it('puts WEAK_PASSWORD under the password, by its reason', () => {
    expect(resetErrorPlacement(err(400, 'WEAK_PASSWORD'))).toEqual({
      kind: 'field',
      field: 'password',
      key: AUTH_FORM_ERROR_KEYS.weakPassword,
    });
    expect(resetErrorPlacement(err(400, 'WEAK_PASSWORD', { reason: 'TOO_SHORT' }))).toEqual({
      kind: 'field',
      field: 'password',
      key: AUTH_FORM_ERROR_KEYS.passwordShort,
    });
  });

  it('puts RESET_CODE_INVALID under the code (with Send a new code)', () => {
    expect(resetErrorPlacement(err(400, 'RESET_CODE_INVALID'))).toEqual({
      kind: 'code',
      key: AUTH_FORM_ERROR_KEYS.resetCodeInvalid,
    });
  });

  it('says ACCOUNT_LOCKED, the 429 limit and anything else as a message', () => {
    expect(resetErrorPlacement(err(403, 'ACCOUNT_LOCKED'))).toEqual({ kind: 'message', key: 'auth.errors.locked' });
    expect(resetErrorPlacement(err(429))).toEqual({ kind: 'message', key: 'auth.errors.tooMany' });
    expect(resetErrorPlacement(err(0))).toEqual({ kind: 'message', key: 'auth.errors.network' });
  });
});

describe('the name: 2 to 120 characters', () => {
  it.each([
    ['', { key: 'validation.generic.tooShort', params: { min: 2 } }],
    [' M ', { key: 'validation.generic.tooShort', params: { min: 2 } }],
    ['Mo', null],
    ['a'.repeat(120), null],
    ['a'.repeat(121), { key: 'validation.generic.tooLong', params: { max: 120 } }],
    // Invisible and control characters do not count.
    ['M\u200B\u202E', { key: 'validation.generic.tooShort', params: { min: 2 } }],
    [`${'a'.repeat(120)}\u200B`, null],
  ])('%j → %j', (raw, issue) => {
    expect(fullNameIssue(raw)).toEqual(issue);
  });

  it('sends the name without invisible characters, trimmed', () => {
    expect(cleanFullName(' Mona\u200B Zaki\u202E ')).toBe('Mona Zaki');
  });

  it('has copy for both issues in both languages', () => {
    for (const key of ['validation.generic.tooShort', 'validation.generic.tooLong']) {
      expect(typeof lookUp(en, key)).toBe('string');
      expect(typeof lookUp(ar, key)).toBe('string');
    }
  });
});
