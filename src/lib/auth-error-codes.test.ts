import {
  AUTH_ERROR_CODES,
  authErrorCopyKey,
  phoneSaveErrorPlacement,
  retryAfterSeconds,
} from './auth-error-codes';

const err = (status: number, code?: string, params?: Record<string, unknown>) => ({
  status,
  code,
  params,
});

describe('authErrorCopyKey', () => {
  it.each([
    [err(400, AUTH_ERROR_CODES.OtpInvalid), 'auth.verify.invalid'],
    [err(400, AUTH_ERROR_CODES.OtpExpired), 'auth.verify.expired'],
    [err(403, AUTH_ERROR_CODES.AccountLocked), 'auth.verify.locked'],
    [err(403, AUTH_ERROR_CODES.AdminAuthRequired), 'auth.verify.adminOnly'],
    [err(429, AUTH_ERROR_CODES.OtpTooManyAttempts), 'auth.errors.tooMany'],
    [err(429, AUTH_ERROR_CODES.OtpResendCooldown), 'auth.errors.cooldown'],
    [err(429), 'auth.errors.tooMany'],
    [err(0), 'auth.errors.network'],
    [err(500, 'INTERNAL_ERROR'), 'auth.errors.generic'],
  ])('maps %j', (e, key) => {
    expect(authErrorCopyKey(e)).toBe(key);
  });

  it('treats anything that is not an API error as a network failure', () => {
    expect(authErrorCopyKey(new TypeError('Network request failed'))).toBe('auth.errors.network');
  });
});

describe('retryAfterSeconds', () => {
  it('reads the cooldown the server sent', () => {
    expect(retryAfterSeconds(err(429, AUTH_ERROR_CODES.OtpResendCooldown, { retryAfterSeconds: 17 }))).toBe(17);
  });

  it('is null when the server sent none or nonsense', () => {
    expect(retryAfterSeconds(err(429, AUTH_ERROR_CODES.OtpResendCooldown))).toBeNull();
    expect(retryAfterSeconds(err(429, undefined, { retryAfterSeconds: 'soon' }))).toBeNull();
    expect(retryAfterSeconds(null)).toBeNull();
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
