import type {
  OtpRequestInput,
  OtpVerifyInput,
  RefreshInput,
  SetRoleInput,
  TokenPair,
} from '../shared/dto/auth';
import { setPrelaunchRole } from '../store/prelaunchRole';
import { setSession } from '../store/session';
import { apiRequest } from './api';

export function requestOtp(input: OtpRequestInput): Promise<void> {
  return apiRequest<void>('/auth/otp/request', { method: 'POST', body: input, anonymous: true });
}

// Accepts the FULL OtpVerifyInput: login sends {phone, code} only; signup
// additionally carries the optional `signup` block (fullName + versioned
// consent) so the server records UserConsent rows atomically with the user
// upsert (ON-SET Phase 3, plan §2.2).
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
