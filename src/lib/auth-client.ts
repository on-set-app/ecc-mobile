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

export async function setRole(input: SetRoleInput): Promise<TokenPair> {
  const pair = await apiRequest<TokenPair>('/auth/role', {
    method: 'POST',
    body: input,
  });
  await setSession(pair);
  await setPrelaunchRole(pair.user.role);
  return pair;
}
