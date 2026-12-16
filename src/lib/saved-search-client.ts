import type {
  CreateSavedSearchInput,
  SavedSearchListResult,
  SavedSearchView,
  UpdateSavedSearchInput,
} from '../shared/dto/saved-search';
import { apiRequest } from './api';
import { savedFiltersOnly } from './saved-search';

// =============================================================================
// Saved-search client SDK (ON-SET 2, T-04 / T-05). Talent-only; the backend
// scopes every route to the caller and answers 404 for anyone else's search.
// =============================================================================

const BASE = '/talents/me/saved-searches';

const path = (id: string) => `${BASE}/${encodeURIComponent(id)}`;

/** Newest first, whole (the server caps a talent at 20). */
export function listSavedSearches(): Promise<SavedSearchListResult> {
  return apiRequest<SavedSearchListResult>(BASE, { method: 'GET' });
}

/**
 * 409 SAVED_SEARCH_LIMIT at the cap. Frequency defaults to DAILY server-side.
 * Filters are cut to the saved-search facets: a feed-only key such as
 * `projectId` is never sent (the server would answer 400).
 */
export function createSavedSearch(input: CreateSavedSearchInput): Promise<SavedSearchView> {
  const filters = savedFiltersOnly(input.filters) as CreateSavedSearchInput['filters'];
  return apiRequest<SavedSearchView>(BASE, { method: 'POST', body: { ...input, filters } });
}

/** Name and frequency only: a different query is a new search. */
export function updateSavedSearch(
  id: string,
  input: UpdateSavedSearchInput,
): Promise<SavedSearchView> {
  return apiRequest<SavedSearchView>(path(id), { method: 'PATCH', body: input });
}

export function deleteSavedSearch(id: string): Promise<void> {
  return apiRequest<void>(path(id), { method: 'DELETE' });
}

/** The talent opened the search: its "3 new" badge clears. */
export function markSavedSearchSeen(id: string): Promise<SavedSearchView> {
  return apiRequest<SavedSearchView>(`${path(id)}/seen`, { method: 'POST', body: {} });
}
