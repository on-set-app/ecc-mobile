import type {
  AppleAuthBody,
  ForgotPasswordBody,
  GoogleAuthBody,
  PasswordLoginBody,
  PasswordSignupBody,
  PhoneView,
  RefreshInput,
  ResetPasswordBody,
  SetPhoneInput,
  SetRoleInput,
  TokenPair,
  UpdateMyNameBody,
} from '../shared/dto/auth';
import { Roles } from '../shared/enums';
import { getDeviceId } from '../store/device-id';
import { setPrelaunchRole } from '../store/prelaunchRole';
import { clearPendingInvite } from '../store/referral';
import { setSession } from '../store/session';
import { apiRequest } from './api';

// =============================================================================
// Every auth call the app makes. The password, Apple and Google calls are the
// app's proposal (2026-12-17), "proposed, pending backend contract" unless
// marked confirmed; their shapes are in src/shared/dto/auth.ts, so a change
// the backend's contract doc makes lands in these two files only. The email
// code (OTP) calls are gone: the endpoints stay on the server for old builds.
// =============================================================================

/**
 * After any call that returns a TokenPair: the session, the role the app
 * remembers for /role, and — for a talent — the end of the invite link's job
 * (referral contract §1), as POST /auth/role has always done.
 */
export async function storeAuthSession(pair: TokenPair): Promise<void> {
  await setSession(pair);
  await setPrelaunchRole(pair.user.role);
  if (pair.user.role === Roles.TALENT) await clearPendingInvite();
}

/** This install's id, sent with a talent's sign-up (self-referral flag, referral contract §4). */
export async function talentDeviceId(role: string | undefined): Promise<string | undefined> {
  if (role !== Roles.TALENT) return undefined;
  return (await getDeviceId()) ?? undefined;
}

// proposed, pending backend contract
export function passwordSignUp(input: PasswordSignupBody): Promise<TokenPair> {
  return apiRequest<TokenPair>('/auth/password/signup', {
    method: 'POST',
    body: input,
    anonymous: true,
  });
}

// proposed, pending backend contract
export function passwordSignIn(input: PasswordLoginBody): Promise<TokenPair> {
  return apiRequest<TokenPair>('/auth/password/login', {
    method: 'POST',
    body: input,
    anonymous: true,
  });
}

// proposed, pending backend contract
export function appleSignIn(input: AppleAuthBody): Promise<TokenPair> {
  return apiRequest<TokenPair>('/auth/apple', { method: 'POST', body: input, anonymous: true });
}

// proposed, pending backend contract
export function googleSignIn(input: GoogleAuthBody): Promise<TokenPair> {
  return apiRequest<TokenPair>('/auth/google', { method: 'POST', body: input, anonymous: true });
}

// proposed, pending backend contract — 204 whether or not the address has an account.
export function forgotPassword(input: ForgotPasswordBody): Promise<void> {
  return apiRequest<void>('/auth/password/forgot', {
    method: 'POST',
    body: input,
    anonymous: true,
  });
}

// CONFIRMED by the backend (2026-12-17) — returns a TokenPair and signs in.
// A bodyless answer (undefined) is treated as "saved, sign in with it".
export function resetPassword(input: ResetPasswordBody): Promise<TokenPair | undefined> {
  return apiRequest<TokenPair | undefined>('/auth/password/reset', {
    method: 'POST',
    body: input,
    anonymous: true,
  });
}

// proposed, pending backend contract — the name step's save (it used to ride
// the email-code sign-up's `signup` block; nothing else sets User.fullName).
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

// SetRoleInput.accountType (TALENT ⇔ ADULT_TALENT, PRODUCER ⇔ AGENT_CLIENT)
// passes through in the body; the server's superRefine rejects mismatches
// and KID_TALENT is deliberately not confirmable until Phase 10.
// A talent's call also carries this install's id as `deviceId` (referral
// contract §4, self-referral flag); a producer's call is unchanged. Used by
// /role and the profile wizard's referral safety net; a sign-up now carries
// its role itself.
export async function setRole(input: SetRoleInput): Promise<TokenPair> {
  const deviceId = input.role === Roles.TALENT ? await getDeviceId() : null;
  const pair = await apiRequest<TokenPair>('/auth/role', {
    method: 'POST',
    body: deviceId ? { ...input, deviceId } : input,
  });
  await setSession(pair);
  await setPrelaunchRole(pair.user.role);
  // A confirmed role, talent (with or without a code) or producer, ends the
  // invite link's job (referral contract §1): the field never reads it again.
  await clearPendingInvite();
  return pair;
}

// Onboarding phone field (2026-11-02). Normalised to E.164 server-side and
// NOT verified; 409 PHONE_IN_USE when another account holds the number.
export function setPhone(input: SetPhoneInput): Promise<PhoneView> {
  return apiRequest<PhoneView>('/me/phone', { method: 'PUT', body: input });
}
