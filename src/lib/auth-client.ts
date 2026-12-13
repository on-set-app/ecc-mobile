import type {
  EmailStatusInput,
  OtpRequestInput,
  OtpVerifyInput,
  PhoneView,
  RefreshInput,
  SetPhoneInput,
  SetRoleInput,
  TokenPair,
} from '../shared/dto/auth';
import { setPrelaunchRole } from '../store/prelaunchRole';
import { setSession } from '../store/session';
import { apiRequest } from './api';

// Round 4 set 2: does this address have a finished account? Anonymous, sends
// no email. The raw body is returned; `lookUpEmailStatus` (signup-flow.ts)
// parses it and turns every failure into "unknown".
export function fetchEmailStatus(input: EmailStatusInput): Promise<unknown> {
  return apiRequest<unknown>('/auth/email/status', {
    method: 'POST',
    body: input,
    anonymous: true,
  });
}

export function requestOtp(input: OtpRequestInput): Promise<void> {
  return apiRequest<void>('/auth/otp/request', { method: 'POST', body: input, anonymous: true });
}

// Accepts the FULL OtpVerifyInput: login sends {email, code} only; signup
// additionally carries the `signup` block (fullName + versioned consent) so
// the server creates the account and its UserConsent rows in one write.
// An unknown email without the block answers 409 SIGNUP_REQUIRED and the
// code stays valid for the retry.
export function verifyOtp(input: OtpVerifyInput): Promise<TokenPair> {
  return apiRequest<TokenPair>('/auth/otp/verify', {
    method: 'POST',
    body: input,
    anonymous: true,
  });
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
export async function setRole(input: SetRoleInput): Promise<TokenPair> {
  const pair = await apiRequest<TokenPair>('/auth/role', {
    method: 'POST',
    body: input,
  });
  await setSession(pair);
  await setPrelaunchRole(pair.user.role);
  return pair;
}

// Onboarding phone field (2026-11-02). Normalised to E.164 server-side and
// NOT verified; 409 PHONE_IN_USE when another account holds the number.
export function setPhone(input: SetPhoneInput): Promise<PhoneView> {
  return apiRequest<PhoneView>('/me/phone', { method: 'PUT', body: input });
}
