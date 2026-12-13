import {
  EmailStatusInput,
  EmailStatusResult,
  LOGIN_EMAIL_MAX_LENGTH,
  LoginEmail,
  OtpRequestInput,
  OtpVerifyInput,
  SetPhoneInput,
} from './auth';

// Mirrors the backend's src/shared/dto/auth.email.spec.ts: the app must send
// exactly what the server accepts, or the user sees a 400 with no copy.

describe('LoginEmail', () => {
  it('trims and lower-cases', () => {
    expect(LoginEmail.parse('  James@Demo.On-Set.app ')).toBe('james@demo.on-set.app');
  });

  it.each(['', 'not-an-email', 'a@b', '@example.com'])('refuses %j', (raw) => {
    expect(LoginEmail.safeParse(raw).success).toBe(false);
  });
});

describe('OtpRequestInput', () => {
  it('takes an email and an optional locale', () => {
    expect(OtpRequestInput.parse({ email: 'A@B.co', locale: 'ar' })).toEqual({
      email: 'a@b.co',
      locale: 'ar',
    });
  });

  it('refuses the retired phone field', () => {
    expect(OtpRequestInput.safeParse({ phone: '01012345678' }).success).toBe(false);
  });
});

// SET2-CONTRACT.md §1.1 — POST /v1/auth/email/status.
describe('EmailStatusInput', () => {
  it('validates the address like OtpRequestInput: trimmed, lower-cased', () => {
    expect(EmailStatusInput.parse({ email: '  Mona@Example.COM ' })).toEqual({
      email: 'mona@example.com',
    });
  });

  it.each(['', 'not-an-email', `${'a'.repeat(LOGIN_EMAIL_MAX_LENGTH)}@b.co`])(
    'refuses %j',
    (email) => {
      expect(EmailStatusInput.safeParse({ email }).success).toBe(false);
    },
  );

  it('carries nothing but the address', () => {
    expect(EmailStatusInput.parse({ email: 'a@b.co', locale: 'ar' })).toEqual({ email: 'a@b.co' });
  });
});

describe('EmailStatusResult', () => {
  it.each([true, false])('reads exists: %s', (exists) => {
    expect(EmailStatusResult.parse({ exists })).toEqual({ exists });
  });

  it('drops anything else the server might send', () => {
    expect(EmailStatusResult.parse({ exists: true, role: 'TALENT' })).toEqual({ exists: true });
  });

  it.each([[{}], [{ exists: 'true' }], [{ exists: 1 }], [null]])('refuses %j', (body) => {
    expect(EmailStatusResult.safeParse(body).success).toBe(false);
  });
});

describe('OtpVerifyInput', () => {
  it('accepts a code in Arabic-Indic digits', () => {
    expect(OtpVerifyInput.parse({ email: 'a@b.co', code: '١٢٣٤٥٦' }).code).toBe('123456');
  });

  it('refuses a five-digit code', () => {
    expect(OtpVerifyInput.safeParse({ email: 'a@b.co', code: '12345' }).success).toBe(false);
  });
});

describe('SetPhoneInput', () => {
  it('normalises to E.164', () => {
    expect(SetPhoneInput.parse({ phone: '00201012345678' }).phone).toBe('+201012345678');
  });
});
