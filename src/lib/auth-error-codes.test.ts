import {
  AUTH_ERROR_CODES,
  authErrorCopyKey,
  authErrorParams,
  authErrorStatus,
  isAuthError,
  phoneSaveErrorPlacement,
} from './auth-error-codes';

const err = (status: number, code?: string, params?: Record<string, unknown>) => ({
  status,
  code,
  params,
});

describe('authErrorCopyKey', () => {
  it.each([
    [err(403, AUTH_ERROR_CODES.AccountLocked), 'auth.errors.locked'],
    [err(403, AUTH_ERROR_CODES.AdminAuthRequired), 'auth.errors.adminOnly'],
    [err(429), 'auth.errors.tooMany'],
    [err(429, 'RATE_LIMITED'), 'auth.errors.tooMany'],
    [err(0), 'auth.errors.network'],
    [err(500, 'INTERNAL_ERROR'), 'auth.errors.generic'],
  ])('maps %j', (e, key) => {
    expect(authErrorCopyKey(e)).toBe(key);
  });

  it('treats anything that is not an API error as a network failure', () => {
    expect(authErrorCopyKey(new TypeError('Network request failed'))).toBe('auth.errors.network');
  });
});

describe('authErrorStatus', () => {
  it('is the status of an answer, and null when nothing came back', () => {
    expect(authErrorStatus(err(404))).toBe(404);
    expect(authErrorStatus(err(0))).toBeNull();
    expect(authErrorStatus(new TypeError('Network request failed'))).toBeNull();
  });
});

describe('authErrorParams', () => {
  it('reads the params of a refusal, and nothing from anything else', () => {
    expect(authErrorParams(err(409, AUTH_ERROR_CODES.PasswordNotSet, { providers: ['APPLE'] }))).toEqual({
      providers: ['APPLE'],
    });
    expect(authErrorParams(err(409, AUTH_ERROR_CODES.PasswordNotSet))).toBeUndefined();
    expect(authErrorParams(new TypeError('Network request failed'))).toBeUndefined();
  });
});

describe('isAuthError', () => {
  it('matches on the code only', () => {
    expect(isAuthError(err(409, 'EMAIL_IN_USE'), AUTH_ERROR_CODES.EmailInUse)).toBe(true);
    expect(isAuthError(err(409, 'PASSWORD_NOT_SET'), AUTH_ERROR_CODES.EmailInUse)).toBe(false);
    expect(isAuthError(null, AUTH_ERROR_CODES.EmailInUse)).toBe(false);
  });
});

describe('phoneSaveErrorPlacement', () => {
  it('puts what editing the number fixes under the field', () => {
    expect(phoneSaveErrorPlacement(err(409, AUTH_ERROR_CODES.PhoneInUse))).toEqual({
      field: 'auth.phoneInUse',
    });
    expect(phoneSaveErrorPlacement(err(400, 'VALIDATION_FAILED'))).toEqual({
      field: 'validation.phone.invalidFormat',
    });
  });

  it('keeps one-off failures off the field, so a plain retry is allowed', () => {
    expect(phoneSaveErrorPlacement(err(0))).toEqual({ message: 'auth.phoneSaveFailed' });
    expect(phoneSaveErrorPlacement(err(500))).toEqual({ message: 'auth.phoneSaveFailed' });
    expect(phoneSaveErrorPlacement(new Error('offline'))).toEqual({
      message: 'auth.phoneSaveFailed',
    });
  });
});
