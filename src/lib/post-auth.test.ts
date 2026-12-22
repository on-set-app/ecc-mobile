import ar from '../i18n/locales/ar.json';
import en from '../i18n/locales/en.json';
import type { TokenPair } from '../shared/dto/auth';
import { Roles } from '../shared/enums';

import { AUTH_NOTICES, AUTH_ROUTES, LEGACY_AUTH_ROUTES, SIGNED_OUT_ENTRY_ROUTE } from './auth-routes';
import {
  AUTH_NOTICE_COPY,
  POST_AUTH_DESTINATIONS,
  SIGNED_IN_STEPS,
  accountHasNoName,
  nameStepVariant,
  pairForStorage,
  postAuthCleanup,
  PROVIDER_NOT_CONFIGURED_KEY,
  authNoticeFromParam,
  legacyAuthRedirect,
  nameSaveOutcome,
  postAuthDestination,
  signedInStep,
  failureReference,
  socialAuthOutcome,
  SOCIAL_TOKEN_INVALID_KEY,
  socialFailureLine,
} from './post-auth';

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

function pair(isNewAccount: boolean | undefined, fullName?: string | null) {
  return { isNewAccount, user: fullName === undefined ? {} : { fullName } };
}

const { Name, App } = POST_AUTH_DESTINATIONS;

describe('where a sign-up or sign-in goes', () => {
  it.each([
    // [isNewAccount, fullName, passwordSignUp, destination]
    [true, undefined, false, Name],
    [true, 'Mona Zaki', false, Name],
    [false, 'Mona Zaki', false, App],
    // Quit before the name step: back with isNewAccount false and no name.
    [false, null, false, Name],
    [false, '  ', false, Name],
    // isNewAccount absent (older server): the name check decides.
    [undefined, null, false, Name],
    [undefined, 'Mona Zaki', false, App],
    [undefined, 'Mona Zaki', true, App],
    // Neither sent: only a password sign-up is known to be new.
    [undefined, undefined, true, Name],
    [undefined, undefined, false, App],
    // An Apple / Google sign-up for an existing account signs in.
    [false, undefined, false, App],
  ] as const)('isNewAccount %j, name %j, password sign-up %j → %s', (isNewAccount, fullName, passwordSignUp, expected) => {
    expect(postAuthDestination({ pair: pair(isNewAccount, fullName), passwordSignUp })).toBe(expected);
  });
});

const fullPair = (user: Partial<TokenPair['user']>) =>
  ({
    accessToken: 'a',
    refreshToken: 'r',
    expiresIn: 900,
    user: { id: 'u', role: Roles.TALENT, roleConfirmed: true, locale: 'ar', ...user },
  }) as TokenPair;

describe('a session with no name (the root gate reopens the name step)', () => {
  it('is a null or blank name, never an absent one', () => {
    expect(accountHasNoName({ fullName: null })).toBe(true);
    expect(accountHasNoName({ fullName: '  ' })).toBe(true);
    expect(accountHasNoName({ fullName: 'Mona Zaki' })).toBe(false);
    // A session stored by an earlier build has no such field.
    expect(accountHasNoName({})).toBe(false);
  });

  it('records an unsent name as null when the name step follows, so a restart reopens it', () => {
    const stored = pairForStorage(fullPair({}), Name);
    expect(stored.user.fullName).toBeNull();
    expect(accountHasNoName(stored.user)).toBe(true);
  });

  it('stores the pair as sent otherwise', () => {
    const named = fullPair({ fullName: 'Mona Zaki' });
    expect(pairForStorage(named, Name)).toBe(named);
    const bare = fullPair({});
    expect(pairForStorage(bare, App)).toBe(bare);
  });
});

describe('what a fresh session clears', () => {
  it('clears the invite and the draft once a talent role is confirmed', () => {
    expect(postAuthCleanup({ role: Roles.TALENT, roleConfirmed: true })).toEqual({
      clearPendingInvite: true,
      clearFunnel: true,
    });
  });

  it('keeps both while the role is not confirmed: /role still sends the code', () => {
    expect(postAuthCleanup({ role: Roles.TALENT, roleConfirmed: false })).toEqual({
      clearPendingInvite: false,
      clearFunnel: false,
    });
  });

  it('leaves the invite alone for a producer', () => {
    expect(postAuthCleanup({ role: Roles.PRODUCER, roleConfirmed: true })).toEqual({
      clearPendingInvite: false,
      clearFunnel: true,
    });
  });
});

describe('which name step to draw', () => {
  it('follows a confirmed role', () => {
    expect(nameStepVariant({ role: Roles.TALENT, roleConfirmed: true })).toBe('talent');
    expect(nameStepVariant({ role: Roles.PRODUCER, roleConfirmed: true })).toBe('producer');
  });

  it('is neutral while the role is not confirmed', () => {
    expect(nameStepVariant({ role: Roles.TALENT, roleConfirmed: false })).toBe('neutral');
    expect(nameStepVariant({ role: Roles.PRODUCER, roleConfirmed: false })).toBe('neutral');
  });
});

describe('the steps after sign-up', () => {
  const user = (over: Record<string, unknown> = {}) => ({
    fullName: 'Mona Zaki',
    roleConfirmed: true,
    emailVerified: true,
    ...over,
  });

  it('asks for the name first, then the account type', () => {
    expect(signedInStep({ user: user({ fullName: null, roleConfirmed: false }), verifyOffered: true })).toBe(
      SIGNED_IN_STEPS.Name,
    );
    expect(signedInStep({ user: user({ roleConfirmed: false, emailVerified: false }), verifyOffered: true })).toBe(
      SIGNED_IN_STEPS.AccountType,
    );
  });

  it('offers Verify email after the type, only after a password sign-up that is still unverified', () => {
    expect(signedInStep({ user: user({ emailVerified: false }), verifyOffered: true })).toBe(
      SIGNED_IN_STEPS.VerifyEmail,
    );
    expect(signedInStep({ user: user({ emailVerified: false }), verifyOffered: false })).toBe(
      SIGNED_IN_STEPS.Profile,
    );
    expect(signedInStep({ user: user({ emailVerified: true }), verifyOffered: true })).toBe(SIGNED_IN_STEPS.Profile);
  });

  it('reads an absent emailVerified (a stored session, an older server) as verified', () => {
    expect(signedInStep({ user: user({ emailVerified: undefined }), verifyOffered: true })).toBe(
      SIGNED_IN_STEPS.Profile,
    );
  });
});

describe('notices', () => {
  it('only reads the ones the screen shows', () => {
    expect(authNoticeFromParam('noAccount', [AUTH_NOTICES.NoAccount])).toBe(AUTH_NOTICES.NoAccount);
    expect(authNoticeFromParam('resetLinkRetired', [AUTH_NOTICES.NoAccount])).toBeNull();
    expect(authNoticeFromParam(undefined, [AUTH_NOTICES.NoAccount])).toBeNull();
  });

  it.each(Object.values(AUTH_NOTICES))('%s has copy in both languages', (notice) => {
    const { key } = AUTH_NOTICE_COPY[notice];
    expect(typeof lookUp(en, key)).toBe('string');
    expect(typeof lookUp(ar, key)).toBe('string');
  });
});

describe('Apple / Google refusals', () => {
  it('sends a sign-in with no account to Create account', () => {
    expect(socialAuthOutcome(err(404, 'ACCOUNT_NOT_FOUND'))).toEqual({ kind: 'noAccount' });
  });

  it('sends an email the provider has not verified to Sign in, with its notice', () => {
    expect(socialAuthOutcome(err(409, 'SOCIAL_EMAIL_UNVERIFIED'))).toEqual({ kind: 'emailUnverified' });
    const { key, tone } = AUTH_NOTICE_COPY[AUTH_NOTICES.SocialEmailUnverified];
    expect(tone).toBe('notice');
    expect(typeof lookUp(en, key)).toBe('string');
    expect(typeof lookUp(ar, key)).toBe('string');
  });

  it('reads the notice param on Sign in', () => {
    expect(
      authNoticeFromParam(AUTH_NOTICES.SocialEmailUnverified, [AUTH_NOTICES.SocialEmailUnverified]),
    ).toBe(AUTH_NOTICES.SocialEmailUnverified);
  });

  it('says a provider the server has not set up yet plainly, pointing to email', () => {
    expect(socialAuthOutcome(err(503, 'AUTH_PROVIDER_NOT_CONFIGURED'))).toEqual({
      kind: 'message',
      key: PROVIDER_NOT_CONFIGURED_KEY,
    });
    expect(typeof lookUp(en, PROVIDER_NOT_CONFIGURED_KEY)).toBe('string');
    expect(typeof lookUp(ar, PROVIDER_NOT_CONFIGURED_KEY)).toBe('string');
  });

  it('says anything else as a message', () => {
    expect(socialAuthOutcome(err(500))).toEqual({ kind: 'message', key: 'auth.errors.generic', reference: '500' });
    expect(socialAuthOutcome(new TypeError('Network request failed'))).toEqual({
      kind: 'message',
      key: 'auth.errors.network',
    });
  });
});

describe('the name step save (PATCH /me)', () => {
  it('lets the user on when an older server has no such endpoint', () => {
    for (const status of [404, 405, 501]) expect(nameSaveOutcome(err(status))).toBe('continue');
  });

  it('retries anything else', () => {
    expect(nameSaveOutcome(err(0))).toBe('retry');
    expect(nameSaveOutcome(err(500))).toBe('retry');
  });

  it('says a refused name under the field', () => {
    expect(nameSaveOutcome(err(400, 'VALIDATION_FAILED'))).toBe('invalid');
  });
});

describe('retired routes', () => {
  it('sends a sign-in to Sign in, keeping the address', () => {
    expect(legacyAuthRedirect({ route: LEGACY_AUTH_ROUTES.Login })).toEqual({ pathname: AUTH_ROUTES.SignIn });
    expect(legacyAuthRedirect({ route: LEGACY_AUTH_ROUTES.Login, email: ' a@b.co ' })).toEqual({
      pathname: AUTH_ROUTES.SignIn,
      params: { email: 'a@b.co' },
    });
    expect(legacyAuthRedirect({ route: LEGACY_AUTH_ROUTES.Email, intent: 'signin' })).toEqual({
      pathname: AUTH_ROUTES.SignIn,
    });
    expect(legacyAuthRedirect({ route: LEGACY_AUTH_ROUTES.Verify, intent: 'signin', email: 'a@b.co' })).toEqual({
      pathname: AUTH_ROUTES.SignIn,
      params: { email: 'a@b.co' },
    });
  });

  it('sends the retired join and email sign-up screens to Create account', () => {
    expect(legacyAuthRedirect({ route: LEGACY_AUTH_ROUTES.Join })).toEqual({ pathname: AUTH_ROUTES.SignUp });
    expect(legacyAuthRedirect({ route: LEGACY_AUTH_ROUTES.EmailSignup })).toEqual({ pathname: AUTH_ROUTES.SignUp });
  });

  it('sends everything else to Welcome', () => {
    expect(legacyAuthRedirect({ route: LEGACY_AUTH_ROUTES.Intro })).toEqual({ pathname: SIGNED_OUT_ENTRY_ROUTE });
    expect(legacyAuthRedirect({ route: LEGACY_AUTH_ROUTES.Email })).toEqual({ pathname: SIGNED_OUT_ENTRY_ROUTE });
    expect(legacyAuthRedirect({ route: LEGACY_AUTH_ROUTES.Verify, intent: 'signup' })).toEqual({
      pathname: SIGNED_OUT_ENTRY_ROUTE,
    });
    expect(legacyAuthRedirect({ route: LEGACY_AUTH_ROUTES.AccountType, intent: 'signin' })).toEqual({
      pathname: SIGNED_OUT_ENTRY_ROUTE,
    });
  });
});

describe('social sign-in failure reference', () => {
  it('tags an unexpected refusal with its status and code', () => {
    expect(socialAuthOutcome(err(401, 'INVALID_ID_TOKEN'))).toEqual({
      kind: 'message',
      key: 'auth.errors.generic',
      reference: '401 · INVALID_ID_TOKEN',
    });
  });

  it('leaves the known messages untagged', () => {
    expect(socialAuthOutcome(err(503, 'AUTH_PROVIDER_NOT_CONFIGURED'))).not.toHaveProperty('reference');
    expect(socialAuthOutcome(err(429))).not.toHaveProperty('reference');
    expect(socialAuthOutcome(err(0))).not.toHaveProperty('reference');
  });

  it('tags a native sheet failure with the SDK code', () => {
    expect(failureReference({ code: 'ERR_REQUEST_UNKNOWN' })).toBe('SDK · ERR_REQUEST_UNKNOWN');
    expect(failureReference({ code: 10 })).toBe('SDK · 10');
  });

  it('never shows anything that is not a plain code', () => {
    expect(failureReference({ status: 400, code: 'someone@example.com is bad' })).toBe('400');
    expect(failureReference({ code: 'a'.repeat(60) })).toBeNull();
    expect(failureReference(new Error('token abc'))).toBeNull();
    expect(failureReference(null)).toBeNull();
  });

  it('puts the reference after the message', () => {
    expect(socialFailureLine('Something went wrong. Try again.', '401 · X')).toBe(
      'Something went wrong. Try again. (401 · X)',
    );
    expect(socialFailureLine('Message', undefined)).toBe('Message');
  });
});

describe('Apple / Google: email in use and a refused token', () => {
  it('sends a sign-up whose email another account uses to Sign in, with its notice', () => {
    expect(socialAuthOutcome(err(409, 'EMAIL_IN_USE'))).toEqual({ kind: 'emailInUse' });
    const { key, tone } = AUTH_NOTICE_COPY[AUTH_NOTICES.SocialEmailInUse];
    expect(tone).toBe('notice');
    expect(typeof lookUp(en, key)).toBe('string');
    expect(typeof lookUp(ar, key)).toBe('string');
  });

  it('does not promise a password sign-in in the email-in-use notice', () => {
    const { key } = AUTH_NOTICE_COPY[AUTH_NOTICES.SocialEmailInUse];
    expect(String(lookUp(en, key)).toLowerCase()).not.toContain('password');
  });

  it('reads the email-in-use notice param on Sign in', () => {
    expect(authNoticeFromParam(AUTH_NOTICES.SocialEmailInUse, [AUTH_NOTICES.SocialEmailInUse])).toBe(
      AUTH_NOTICES.SocialEmailInUse,
    );
  });

  it('gives a refused provider token its own message, with its reference', () => {
    expect(socialAuthOutcome(err(401, 'SOCIAL_TOKEN_INVALID'))).toEqual({
      kind: 'message',
      key: SOCIAL_TOKEN_INVALID_KEY,
      reference: '401 · SOCIAL_TOKEN_INVALID',
    });
    expect(typeof lookUp(en, SOCIAL_TOKEN_INVALID_KEY)).toBe('string');
    expect(typeof lookUp(ar, SOCIAL_TOKEN_INVALID_KEY)).toBe('string');
  });
});
