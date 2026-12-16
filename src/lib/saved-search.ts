import { DISCOVER_QUERY_MIN_LENGTH } from '../shared/constants/discovery';
import {
  SAVED_SEARCH_NAME_MAX,
  SavedSearchFilters,
  type SavedSearchFrequency,
  type SavedSearchView,
} from '../shared/dto/saved-search';

import { governorateLabel } from './location-labels';
import type { ProjectTypeSnapshot } from './project-type-store';
import { projectTypeFilterLabel } from './project-types';

// =============================================================================
// Saved searches (T-04 Searches, T-05 Save this search) — pure logic.
// -----------------------------------------------------------------------------
// The default name for a search ("Actor · Cairo · Paid"), the alert labels,
// the route param that carries filters between screens, and the list edits
// the Searches segment makes optimistically. No React, no native modules.
// =============================================================================

type Translate = (key: string, options?: Record<string, unknown>) => string;
type Lang = 'en' | 'ar';

/** What the feed holds: chip facets plus the free-text box. */
export interface FeedQueryState {
  filters: Omit<SavedSearchFilters, 'q'>;
  q: string;
}

const NAME_SEPARATOR = ' · ';

/** The project-type list a summary names types and groups from (round 4 set 3). */
export type ProjectTypeNames = Pick<ProjectTypeSnapshot, 'taxonomy' | 'index'>;

const NO_PROJECT_TYPES: ProjectTypeNames = { taxonomy: { revision: 0, groups: [] }, index: new Map() };

/**
 * "Actor · Cairo · Paid": the facets in the order a talent reads a role
 * (what, where, pay, kind of project, who), then the search text in quotes.
 * No facets at all reads as "All roles". Never longer than a name may be.
 * A project type is named from the list (`projectTypeKey`, `projectTypeGroup`)
 * or, for an older search, from the old enum (`projectType`).
 */
export function summarizeFilters(
  filters: SavedSearchFilters,
  t: Translate,
  lang: Lang,
  projectTypes: ProjectTypeNames = NO_PROJECT_TYPES,
): string {
  const parts: string[] = [];
  if (filters.category) {
    parts.push(t(`projects.role.categoryOptions.${filters.category}`, { defaultValue: filters.category }));
  }
  if (filters.governorate) parts.push(governorateLabel(filters.governorate, lang));
  if (filters.payStatus) {
    parts.push(t(`projects.role.payStatus.${filters.payStatus}`, { defaultValue: filters.payStatus }));
  }
  const projectTypeText = projectTypeFilterLabel(
    filters,
    projectTypes.taxonomy,
    projectTypes.index,
    lang,
    t,
  );
  if (projectTypeText) parts.push(projectTypeText);
  if (filters.gender) {
    parts.push(t(`projects.role.genderOptions.${filters.gender}`, { defaultValue: filters.gender }));
  }
  if (filters.q) parts.push(lang === 'ar' ? `«${filters.q}»` : `“${filters.q}”`);
  const name = parts.length > 0 ? parts.join(NAME_SEPARATOR) : t('savedSearches.allRoles');
  return truncateName(name);
}

/** Clip to the server's limit on a code-point boundary, with an ellipsis. */
export function truncateName(name: string): string {
  const chars = Array.from(name.trim());
  if (chars.length <= SAVED_SEARCH_NAME_MAX) return chars.join('');
  return `${chars.slice(0, SAVED_SEARCH_NAME_MAX - 1).join('').trimEnd()}…`;
}

const FREQUENCY_KEYS: Record<SavedSearchFrequency, string> = {
  INSTANT: 'savedSearches.frequency.instantRow',
  DAILY: 'savedSearches.frequency.dailyRow',
  OFF: 'savedSearches.frequency.offRow',
};

/** The row subtitle: "Instant alerts" / "Daily summary" / "Alerts off". */
export function frequencyRowKey(frequency: SavedSearchFrequency): string {
  return FREQUENCY_KEYS[frequency];
}

/** The "3 new" badge; null hides it. */
export function newMatchCount(search: Pick<SavedSearchView, 'newMatchCount'>): number {
  const n = search.newMatchCount ?? 0;
  return n > 0 ? n : 0;
}

/** True when the query narrows anything (an empty search is still allowed). */
export function hasAnyFilter(filters: SavedSearchFilters): boolean {
  return Object.values(filters).some((v) => v !== undefined && v !== '');
}

// --- Feed ⇄ saved search ----------------------------------------------------

const SAVED_FILTER_KEYS = new Set<string>(Object.keys(SavedSearchFilters.shape));

/**
 * Only the facets a saved search may store. A feed query object can carry
 * more (`projectId`, `sort`, `cursor`, `limit`); the server answers 400 for
 * `projectId` and the strict schema would reject the whole set, so anything
 * else is left out here rather than sent. Round 4 set 3: `projectTypeKey`
 * and `projectTypeGroup` are kept (they are in the schema); an old server
 * gets them mapped first (projectTypeFilterForServer).
 */
export function savedFiltersOnly(query: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(query).filter(([k, v]) => SAVED_FILTER_KEYS.has(k) && v !== undefined),
  );
}

/** The feed's state → the filters a saved search stores. Short text is dropped, as the feed drops it. */
export function filtersFromFeed(state: FeedQueryState): SavedSearchFilters {
  const q = state.q.trim();
  const merged: Record<string, unknown> = { ...state.filters };
  if (q.length >= DISCOVER_QUERY_MIN_LENGTH) merged.q = q;
  const clean = savedFiltersOnly(merged);
  const parsed = SavedSearchFilters.safeParse(clean);
  return parsed.success ? parsed.data : {};
}

/** A saved search's filters → what the feed applies (chips + text box). */
export function feedFromFilters(filters: SavedSearchFilters): FeedQueryState {
  const { q, ...facets } = filters;
  const chips = Object.fromEntries(
    Object.entries(facets).filter(([, v]) => v !== undefined),
  ) as FeedQueryState['filters'];
  return { filters: chips, q: q ?? '' };
}

/** Filters survive a route as one small JSON param. */
export function encodeFiltersParam(filters: SavedSearchFilters): string {
  return JSON.stringify(filters);
}

/** Null when the param is missing, malformed, or not a query the feed accepts. */
export function decodeFiltersParam(raw: string | string[] | undefined): SavedSearchFilters | null {
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (!value) return null;
  try {
    const parsed = SavedSearchFilters.safeParse(JSON.parse(value));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

// --- List edits (Searches segment) --------------------------------------------

/** A new search goes on top (T-05 AC), replacing any copy of itself. */
export function withSearchOnTop(list: readonly SavedSearchView[], item: SavedSearchView): SavedSearchView[] {
  return [item, ...list.filter((s) => s.id !== item.id)];
}

export function withSearchReplaced(list: readonly SavedSearchView[], item: SavedSearchView): SavedSearchView[] {
  return list.map((s) => (s.id === item.id ? item : s));
}

export function withoutSearch(list: readonly SavedSearchView[], id: string): SavedSearchView[] {
  return list.filter((s) => s.id !== id);
}

/** Undo: put the search back where it was (or at the end if the list moved on). */
export function withSearchRestored(
  list: readonly SavedSearchView[],
  item: SavedSearchView,
  index: number,
): SavedSearchView[] {
  const rest = list.filter((s) => s.id !== item.id);
  const at = Math.max(0, Math.min(index, rest.length));
  return [...rest.slice(0, at), item, ...rest.slice(at)];
}

/** Segment from the route param: `?seg=searches` lands on Searches; anything else on Roles. */
export type SavedSegment = 'roles' | 'searches';

export function segmentFromParam(raw: string | string[] | undefined): SavedSegment {
  const value = Array.isArray(raw) ? raw[0] : raw;
  return value === 'searches' ? 'searches' : 'roles';
}
