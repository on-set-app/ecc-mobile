import type {
  CreateProducerLogoUrlInput,
  CreateProducerProfileInput,
  ProducerLifetimeStats,
  ProducerLogoUrlView,
  ProducerOwnView,
  ProducerPlanView,
  UpdateProducerProfileInput,
} from '../shared/dto/producer';
import {
  SAVED_TALENT_PAGE_DEFAULT,
  type SavedTalentResult,
  type SavedTalentQuery,
} from '../shared/dto/talent';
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

/**
 * Talent profile phase (B5): the producer's saved talent, newest save first
 * (limit 1–50, default 20). Talent who blocked the producer, hidden or
 * deleted profiles and ones the producer can no longer open are left out.
 */
export function listSavedTalent(query: Partial<SavedTalentQuery> = {}): Promise<SavedTalentResult> {
  const search = new URLSearchParams();
  if (query.cursor) search.set('cursor', query.cursor);
  search.set('limit', String(query.limit ?? SAVED_TALENT_PAGE_DEFAULT));
  return apiRequest<SavedTalentResult>(`/producers/me/saved-talent?${search.toString()}`, { method: 'GET' });
}
