import type { CreateVerificationInput, VerificationView } from '../shared/dto/verification';
import { apiRequest } from './api';

// Producer-side verification SDK. Admin endpoints aren't exposed in the
// mobile client — those are reached via the (eventual) admin web console.

export function submitVerification(
  input: CreateVerificationInput,
): Promise<VerificationView> {
  return apiRequest<VerificationView>('/verifications', { method: 'POST', body: input });
}

export function listOwnVerifications(): Promise<VerificationView[]> {
  return apiRequest<VerificationView[]>('/verifications/me', { method: 'GET' });
}
