import type {
  CreditList,
  CreditListQuery,
  ProducerPublicProfile,
  TalentPublicProfile,
} from '../shared/dto/credits';

import { apiRequest } from './api';

// =============================================================================
// Public profile client SDK — Phase 2 of the Credits/Productions refactor.
// -----------------------------------------------------------------------------
// Reads from the public, unauthenticated endpoints under /v1/public/*.
// Returns the rich profile shape with embedded credits[] / productions[].
//
// Talent calls these to view producer profiles before applying.
// Producer calls these to view talent profiles before shortlisting.
// =============================================================================

export function getTalentPublicProfile(id: string): Promise<TalentPublicProfile> {
  return apiRequest<TalentPublicProfile>(
    `/public/talents/${encodeURIComponent(id)}`,
    { method: 'GET' },
  );
}

export function getProducerPublicProfile(id: string): Promise<ProducerPublicProfile> {
  return apiRequest<ProducerPublicProfile>(
    `/public/producers/${encodeURIComponent(id)}`,
    { method: 'GET' },
  );
}

export function listTalentCredits(
  id: string,
  query: Partial<CreditListQuery> = {},
): Promise<CreditList> {
  const search = new URLSearchParams();
  if (query.cursor) search.set('cursor', query.cursor);
  search.set('limit', String(query.limit ?? 20));
  return apiRequest<CreditList>(
    `/public/talents/${encodeURIComponent(id)}/credits?${search.toString()}`,
    { method: 'GET' },
  );
}
