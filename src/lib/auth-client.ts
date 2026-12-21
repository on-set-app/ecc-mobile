import type {
  AccountTypeBody,
  AppleAuthBody,
  ForgotPasswordBody,
  GoogleAuthBody,
  MeView,
  PasswordLoginBody,
  PasswordSignupBody,
  PhoneView,
  RefreshInput,
  ResetPasswordBody,
  SetPhoneInput,
  TokenPair,
  UpdateMyNameBody,
  VerifyEmailBody,
  VerifyEmailResult,
} from '../shared/dto/auth';
import { getDeviceId } from '../store/device-id';
import { clearPendingInvite } from '../store/referral';
import { setSession, setSessionUser } from '../store/session';
import { apiRequest } from './api';
import { postAuthCleanup } from './post-auth';

// =============================================================================
// Every auth call the app makes, as AUTH-CONTRACT.md confirms them (all under
// /v1, 2026-12-17) and the B1 contract changes them (2026-12-21: reset and
// email verification by a 6-digit code, the account type after sign-up,
// GET /me). Their shapes are in src/shared/dto/auth.ts, so a contract change
// lands in these two files only. The email-code (OTP) sign-in and
// POST /auth/role stay on the server for old builds; this app calls neither.
// =============================================================================

/**
 * After any call that returns a TokenPair: the session and — for a talent
 * whose type is confirmed — the end of the invite link's job (referral
 * contract §1). A typeless account keeps the code for Choose your account
 * (postAuthCleanup).
 */
export async function storeAuthSession(pair: TokenPair): Promise<void> {
  await setSession(pair);
  if (postAuthCleanup(pair.user).clearPendingInvite) await clearPendingInvite();
}

export function passwordSignUp(input: PasswordSignupBody): Promise<TokenPair> {
  return apiRequest<TokenPair>('/auth/password/signup', {
    method: 'POST',
    body: input,
    anonymous: true,
  });
}

export function passwordSignIn(input: PasswordLoginBody): Promise<TokenPair> {
  return apiRequest<TokenPair>('/auth/password/login', {
    method: 'POST',
    body: input,
    anonymous: true,
  });
}

export function appleSignIn(input: AppleAuthBody): Promise<TokenPair> {
  return apiRequest<TokenPair>('/auth/apple', { method: 'POST', body: input, anonymous: true });
}

export function googleSignIn(input: GoogleAuthBody): Promise<TokenPair> {
  return apiRequest<TokenPair>('/auth/google', { method: 'POST', body: input, anonymous: true });
}

// 204 whether or not the address has an account.
export function forgotPassword(input: ForgotPasswordBody): Promise<void> {
  return apiRequest<void>('/auth/password/forgot', {
    method: 'POST',
    body: input,
    anonymous: true,
  });
}

// B1: the email, the 6-digit code from the forgot email and the new
// password. Returns a TokenPair and signs in (every other session ended).
export function resetPassword(input: ResetPasswordBody): Promise<TokenPair> {
  return apiRequest<TokenPair>('/auth/password/reset', {
    method: 'POST',
    body: input,
    anonymous: true,
  });
}

// The name step's save, 2-120 characters. On a first Apple sign-up the server
// already filled the name Apple gave, when it was empty.
export function updateMyName(input: UpdateMyNameBody): Promise<void> {
  return apiRequest<void>('/me', { method: 'PATCH', body: input });
}

export function refreshSession(input: RefreshInput): Promise<TokenPair> {
  return apiRequest<TokenPair>('/auth/refresh', {
    method: 'POST',
    body: input,
    anonymous: true,
  });
}

// GET /me (B1): the account as every token answer describes it, read when
// the app needs it fresh without a new session (Verify email, after the
// server said there is nothing left to verify).
export function getMe(): Promise<MeView> {
  return apiRequest<MeView>('/me');
}

// B1: email a 6-digit code to the signed-in account's address (its saved
// language). 204; 409 EMAIL_ALREADY_VERIFIED; 429 OTP_RESEND_COOLDOWN
// within 30 s of the last send.
export function sendEmailVerification(): Promise<void> {
  return apiRequest<void>('/auth/email/verify/send', { method: 'POST' });
}

/**
 * B1: check the emailed code. When the answer carries a `session` (an Apple
 * or Google identity the provider had not vouched for was unlinked, which
 * ended every session, this one included), it replaces the stored tokens at
 * once; either way the stored account reads verified.
 */
export async function verifyEmail(input: VerifyEmailBody): Promise<VerifyEmailResult> {
  const result = await apiRequest<VerifyEmailResult>('/auth/email/verify', { method: 'POST', body: input });
  if (result.session) await storeAuthSession(result.session);
  await setSessionUser({ emailVerified: true });
  return result;
}

/**
 * B1: the account type, once, after sign-up. A talent's call carries the
 * referral code (typed on Create account, or kept from an invite link) and
 * this install's id (self-referral flag, referral contract §4); a
 * producer's is the type alone. The answer is a fresh session (every other
 * refresh token revoked): stored at once, since the old access token still
 * says "no type". A confirmed type ends the invite link's job.
 */
export async function chooseAccountType(input: AccountTypeBody): Promise<TokenPair> {
  const deviceId = input.type === 'TALENT' ? await getDeviceId() : null;
  const pair = await apiRequest<TokenPair>('/auth/account-type', {
    method: 'POST',
    body: deviceId ? { ...input, deviceId } : input,
  });
  await setSession(pair);
  await clearPendingInvite();
  return pair;
}

// Onboarding phone field (2026-11-02). Normalised to E.164 server-side and
// NOT verified; 409 PHONE_IN_USE when another account holds the number.
export function setPhone(input: SetPhoneInput): Promise<PhoneView> {
  return apiRequest<PhoneView>('/me/phone', { method: 'PUT', body: input });
}
