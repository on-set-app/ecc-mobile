import { z } from 'zod';

import { DiscoverRolesQuery } from './discovery';

// =============================================================================
// Saved searches — ON-SET 2 (T-04 Searches, T-05 Save this search).
// Mirror of the backend's src/shared/dto/saved-search.ts (zod 4 here).
// -----------------------------------------------------------------------------
//   GET    /v1/talents/me/saved-searches            newest first
//   POST   /v1/talents/me/saved-searches            { name, filters, frequency? }
//   PATCH  /v1/talents/me/saved-searches/:id        { name?, frequency? }
//   DELETE /v1/talents/me/saved-searches/:id        204
//   POST   /v1/talents/me/saved-searches/:id/seen   newMatchCount = 0
// =============================================================================

/** Longest search name, after trimming. */
export const SAVED_SEARCH_NAME_MAX = 60;

/** Searches one talent may keep (409 SAVED_SEARCH_LIMIT). */
export const SAVED_SEARCHES_MAX_PER_TALENT = 20;

export const SavedSearchFrequencyValues = ['INSTANT', 'DAILY', 'OFF'] as const;
export type SavedSearchFrequency = (typeof SavedSearchFrequencyValues)[number];

export const SavedSearchFrequencies = {
  Instant: 'INSTANT',
  Daily: 'DAILY',
  Off: 'OFF',
} as const satisfies Record<string, SavedSearchFrequency>;

/** The feed's facets, picked from the feed query's own schema. */
export const SavedSearchFilters = DiscoverRolesQuery.pick({
  category: true,
  gender: true,
  governorate: true,
  q: true,
  payStatus: true,
  projectType: true,
  // Round 4 set 3 (§3.5). A server before it refuses them (strict), so the
  // app sends them only to a server with the project-type list.
  projectTypeKey: true,
  projectTypeGroup: true,
}).strict();
export type SavedSearchFilters = z.infer<typeof SavedSearchFilters>;

export const CreateSavedSearchInput = z.object({
  name: z.string().trim().min(1).max(SAVED_SEARCH_NAME_MAX),
  filters: SavedSearchFilters,
  frequency: z.enum(SavedSearchFrequencyValues).optional(),
});
export type CreateSavedSearchInput = z.infer<typeof CreateSavedSearchInput>;

export const UpdateSavedSearchInput = z
  .object({
    name: z.string().trim().min(1).max(SAVED_SEARCH_NAME_MAX).optional(),
    frequency: z.enum(SavedSearchFrequencyValues).optional(),
  })
  .strict();
export type UpdateSavedSearchInput = z.infer<typeof UpdateSavedSearchInput>;

// Read side: everything past the core fields is nullish, so an older or
// newer server that omits one does not break the screen.
export const SavedSearchView = z.object({
  id: z.string(),
  name: z.string(),
  filters: SavedSearchFilters,
  frequency: z.enum(SavedSearchFrequencyValues),
  newMatchCount: z.number().int().nonnegative().nullish(),
  lastAlertedAt: z.string().nullish(),
  createdAt: z.string().nullish(),
  updatedAt: z.string().nullish(),
});
export type SavedSearchView = z.infer<typeof SavedSearchView>;

export const SavedSearchListResult = z.object({
  items: z.array(SavedSearchView),
});
export type SavedSearchListResult = z.infer<typeof SavedSearchListResult>;
