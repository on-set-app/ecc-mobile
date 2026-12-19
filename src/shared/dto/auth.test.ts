import {
  AppleAuthInput,
  ForgotPasswordInput,
  GoogleAuthInput,
  LoginEmail,
  FULL_NAME_MAX_LENGTH,
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
  PasswordLoginInput,
  PasswordSignupInput,
  ResetPasswordInput,
  SetPhoneInput,
  TokenPair,
  UpdateMyNameInput,
} from './auth';

// The app must send exactly what the server accepts, or the user sees a 400
// with no copy. Every shape here is confirmed by the backend's AUTH-CONTRACT.md
// (under /v1).

const CONSENT = { termsVersion: '2026-07-27-placeholder', privacyVersion: '2026-07-27-placeholder', locale: 'ar' };

describe('LoginEmail', () => {
  it('trims and lower-cases', () => {
    expect(LoginEmail.parse('  James@Demo.On-Set.app ')).toBe('james@demo.on-set.app');
  });

  it.each(['', 'not-an-email', 'a@b', '@example.com'])('refuses %j', (raw) => {
    expect(LoginEmail.safeParse(raw).success).toBe(false);
  });
});

describe('PasswordSignupInput', () => {
  const base = { email: 'Mona@Example.com', password: '12345678', role: 'TALENT', consent: CONSENT };

  it('takes email, an 8+ character password, the role and the consent', () => {
    expect(PasswordSignupInput.parse(base)).toEqual({ ...base, email: 'mona@example.com' });
  });

  it('carries an optional referral code and device id', () => {
    const parsed = PasswordSignupInput.parse({ ...base, referralCode: '7KQ4M2XA', deviceId: 'abc' });
    expect(parsed.referralCode).toBe('7KQ4M2XA');
    expect(parsed.deviceId).toBe('abc');
  });

  it('refuses a short password, an admin role and a missing consent', () => {
    expect(PasswordSignupInput.safeParse({ ...base, password: '1234567' }).success).toBe(false);
    expect(PasswordSignupInput.safeParse({ ...base, role: 'ADMIN' }).success).toBe(false);
    expect(PasswordSignupInput.safeParse({ ...base, consent: undefined }).success).toBe(false);
  });

  it('has no rule but the length (owner, 2026-12-17)', () => {
    expect(PASSWORD_MIN_LENGTH).toBe(8);
    expect(PasswordSignupInput.safeParse({ ...base, password: 'aaaaaaaa' }).success).toBe(true);
  });

  it('takes up to 128 characters, counted as characters, not UTF-16 units', () => {
    expect(PASSWORD_MAX_LENGTH).toBe(128);
    expect(PasswordSignupInput.safeParse({ ...base, password: 'a'.repeat(128) }).success).toBe(true);
    expect(PasswordSignupInput.safeParse({ ...base, password: 'a'.repeat(129) }).success).toBe(false);
    // 128 emoji are 256 UTF-16 units but 128 characters.
    expect(PasswordSignupInput.safeParse({ ...base, password: '🎬'.repeat(128) }).success).toBe(true);
    expect(PasswordSignupInput.safeParse({ ...base, password: '🎬'.repeat(129) }).success).toBe(false);
    // 4 emoji are 8 UTF-16 units but only 4 characters.
    expect(PasswordSignupInput.safeParse({ ...base, password: '🎬'.repeat(4) }).success).toBe(false);
  });
});

describe('PasswordLoginInput', () => {
  it('takes any non-empty password (old rules are the server’s call)', () => {
    expect(PasswordLoginInput.safeParse({ email: 'a@b.co', password: 'x' }).success).toBe(true);
    expect(PasswordLoginInput.safeParse({ email: 'a@b.co', password: '' }).success).toBe(false);
  });
});

describe('Apple and Google inputs', () => {
  it('need the token, and the nonce for Apple', () => {
    expect(AppleAuthInput.safeParse({ identityToken: 't', rawNonce: 'n', intent: 'signin' }).success).toBe(true);
    expect(AppleAuthInput.safeParse({ identityToken: 't', intent: 'signin' }).success).toBe(false);
    expect(GoogleAuthInput.safeParse({ idToken: 't', intent: 'signup', role: 'PRODUCER', consent: CONSENT }).success).toBe(true);
    expect(GoogleAuthInput.safeParse({ idToken: 't', intent: 'join' }).success).toBe(false);
  });
});

describe('forgot and reset', () => {
  it('forgot takes the email and the language of the email', () => {
    expect(ForgotPasswordInput.parse({ email: 'A@B.co', locale: 'en' })).toEqual({ email: 'a@b.co', locale: 'en' });
  });

  it('reset takes the token and an 8+ character password', () => {
    expect(ResetPasswordInput.safeParse({ token: 'tok', password: '12345678' }).success).toBe(true);
    expect(ResetPasswordInput.safeParse({ token: 'tok', password: '1234' }).success).toBe(false);
  });
});

describe('UpdateMyNameInput', () => {
  it('takes a name of 2 to 120 characters', () => {
    expect(UpdateMyNameInput.safeParse({ fullName: 'Mona Zaki' }).success).toBe(true);
    expect(UpdateMyNameInput.safeParse({ fullName: 'M' }).success).toBe(false);
    expect(FULL_NAME_MAX_LENGTH).toBe(120);
    expect(UpdateMyNameInput.safeParse({ fullName: 'a'.repeat(120) }).success).toBe(true);
    expect(UpdateMyNameInput.safeParse({ fullName: 'a'.repeat(121) }).success).toBe(false);
  });
});

describe('TokenPair', () => {
  const pair = {
    accessToken: 'a',
    refreshToken: 'r',
    expiresIn: 900,
    user: { id: 'u', role: 'TALENT', roleConfirmed: true, locale: 'ar' },
  };

  it('reads isNewAccount and a null name when sent, and works without them', () => {
    expect(TokenPair.parse({ ...pair, isNewAccount: true }).isNewAccount).toBe(true);
    expect(TokenPair.parse({ ...pair, user: { ...pair.user, fullName: null } }).user.fullName).toBeNull();
    // A session stored by an earlier build has neither.
    const bare = TokenPair.parse(pair);
    expect(bare.isNewAccount).toBeUndefined();
    expect(bare.user.fullName).toBeUndefined();
  });
});

describe('SetPhoneInput', () => {
  it('normalises to E.164', () => {
    expect(SetPhoneInput.parse({ phone: '00201012345678' }).phone).toBe('+201012345678');
  });
});
