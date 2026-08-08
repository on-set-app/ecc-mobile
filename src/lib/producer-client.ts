import type {
  CreateProducerLogoUrlInput,
  CreateProducerProfileInput,
  ProducerLifetimeStats,
  ProducerLogoUrlView,
  ProducerOwnView,
  ProducerPlanView,
  UpdateProducerProfileInput,
} from '../shared/dto/producer';
import { apiRequest } from './api';

export function createProducerProfile(
  input: CreateProducerProfileInput,
): Promise<ProducerOwnView> {
  return apiRequest<ProducerOwnView>('/producers/me', { method: 'POST', body: input });
}

export function getOwnProducerProfile(): Promise<ProducerOwnView> {
  return apiRequest<ProducerOwnView>('/producers/me', { method: 'GET' });
}

export function updateProducerProfile(
  input: UpdateProducerProfileInput,
): Promise<ProducerOwnView> {
  return apiRequest<ProducerOwnView>('/producers/me', { method: 'PATCH', body: input });
}

/** ON-SET Phase 9 — lifetime numbers for the producer's own account. */
export function getProducerLifetimeStats(): Promise<ProducerLifetimeStats> {
  return apiRequest<ProducerLifetimeStats>('/producers/me/stats', { method: 'GET' });
}

/** ON-SET Phase 9 — plan preview. Read-only; nothing starts a payment. */
export function getProducerPlan(): Promise<ProducerPlanView> {
  return apiRequest<ProducerPlanView>('/producers/me/plan', { method: 'GET' });
}

/**
 * ON-SET Phase 9 — one-shot upload URL for the company logo. Returns no
 * public URL by design: upload, then send `key` back through
 * updateProducerProfile({ logoKey }).
 */
export function createProducerLogoUrl(
  input: CreateProducerLogoUrlInput,
): Promise<ProducerLogoUrlView> {
  return apiRequest<ProducerLogoUrlView>('/producers/me/logo-url', {
    method: 'POST',
    body: input,
  });
}
