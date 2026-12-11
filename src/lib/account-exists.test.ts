import {
  ACCOUNT_EXISTS_CHOICES,
  accountExistsCopy,
  accountExistsFromError,
  draftPlanAfterAccountExists,
  signInRetryFailure,
  signInRetryInput,
} from './account-exists';
import { AUTH_ERROR_CODES, authErrorCopyKey } from './auth-error-codes';

const err = (status: number, code?: string, params?: Record<string, unknown>) => ({
  status,
  code,
  params,
});

describe('AUTH_ERROR_CODES.AccountExists', () => {
  it('matches the contract byte for byte', () => {
    expect(AUTH_ERROR_CODES.AccountExists).toBe('ACCOUNT_EXISTS');
  });

  it('has readable copy if it ever reaches the generic error path', () => {
    expect(authErrorCopyKey(err(409, 'ACCOUNT_EXISTS'))).toBe('auth.accountExists.title');
  });
});

describe('accountExistsFromError', () => {
  it.each([
    ['TALENT', 'TALENT'],
    ['PRODUCER', 'PRODUCER'],
  ])('reads the existing account role %s', (sent, role) => {
    expect(accountExistsFromError(err(409, 'ACCOUNT_EXISTS', { role: sent }))).toEqual({ role });
  });

  it.each([
    ['no params', undefined],
    ['no role', {}],
    ['an unknown role', { role: 'CREW' }],
    ['a role the app never shows', { role: 'ADMIN' }],
    ['a non-string role', { role: 7 }],
  ])('still opens the sheet, without a role, on %s', (_label, params) => {
    expect(accountExistsFromError(err(409, 'ACCOUNT_EXISTS', params))).toEqual({ role: null });
  });

  it('is null for every other failure', () => {
    expect(accountExistsFromError(err(409, AUTH_ERROR_CODES.SignupRequired))).toBeNull();
    expect(accountExistsFromError(err(400, AUTH_ERROR_CODES.OtpInvalid, { role: 'TALENT' }))).toBeNull();
    expect(accountExistsFromError(err(409))).toBeNull();
    expect(accountExistsFromError(new TypeError('Network request failed'))).toBeNull();
    expect(accountExistsFromError(null)).toBeNull();
  });
});

describe('accountExistsCopy', () => {
  it('names the kind of account when the server said', () => {
    expect(accountExistsCopy({ role: 'TALENT' })).toEqual({
      titleKey: 'auth.accountExists.title',
      messageKey: 'auth.accountExists.talent',
    });
    expect(accountExistsCopy({ role: 'PRODUCER' })).toEqual({
      titleKey: 'auth.accountExists.title',
      messageKey: 'auth.accountExists.producer',
    });
  });

  it('shows the title alone when the role is unknown', () => {
    expect(accountExistsCopy({ role: null })).toEqual({
      titleKey: 'auth.accountExists.title',
      messageKey: null,
    });
  });
});

describe('signInRetryInput', () => {
  it('sends the same email and code with no signup block', () => {
    const input = signInRetryInput('a@b.co', '123456');
    expect(input).toEqual({ email: 'a@b.co', code: '123456' });
    expect('signup' in input).toBe(false);
  });
});

describe('draftPlanAfterAccountExists', () => {
  it('discards the whole sign-up draft when signing in to the existing account', () => {
    expect(draftPlanAfterAccountExists(ACCOUNT_EXISTS_CHOICES.SignIn)).toEqual({
      clearFunnel: true,
      clearPrelaunchRole: true,
      applyPrelaunchRole: false,
    });
  });

  it('keeps the draft for another try with a different email', () => {
    expect(draftPlanAfterAccountExists(ACCOUNT_EXISTS_CHOICES.UseAnotherEmail)).toEqual({
      clearFunnel: false,
      clearPrelaunchRole: false,
      applyPrelaunchRole: true,
    });
  });
});

describe('signInRetryFailure', () => {
  it.each([
    [err(400, AUTH_ERROR_CODES.OtpExpired), 'auth.verify.expired'],
    [err(400, AUTH_ERROR_CODES.OtpInvalid), 'auth.verify.invalid'],
    [err(429, AUTH_ERROR_CODES.OtpTooManyAttempts), 'auth.errors.tooMany'],
  ])('drops a code the server no longer accepts: %j', (e, errorKey) => {
    expect(signInRetryFailure(e)).toEqual({ errorKey, clearCode: true });
  });

  it.each([
    [err(0), 'auth.errors.network'],
    [new TypeError('Network request failed'), 'auth.errors.network'],
    [err(500, 'INTERNAL_ERROR'), 'auth.errors.generic'],
    [err(403, AUTH_ERROR_CODES.AccountLocked), 'auth.verify.locked'],
  ])('keeps the still-valid code for another try: %j', (e, errorKey) => {
    expect(signInRetryFailure(e)).toEqual({ errorKey, clearCode: false });
  });
});
