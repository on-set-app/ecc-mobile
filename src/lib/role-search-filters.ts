// Relative imports: jest's logic project resolves no path aliases.
import type { PayStatus, ProjectType, TalentCategory } from '../shared/enums';
import type { EgyptGovernorate } from '../shared/taxonomy/egypt';

import type { RoleSearchCaps } from './search-seams';
import { SUGGESTION_KINDS, type Suggestion } from './search-suggestions';

// =============================================================================
// Roles search filters (the approved search plan): what the Roles filter
// sheet holds, what it sends to GET /v1/discover/roles, and the chips the
// Roles screen shows for it under the search field.
// -----------------------------------------------------------------------------
//   * City and talent type hold lists. Today's server takes one of each, so
//     until RoleSearchCaps.multiValue a pick replaces the one held and the
//     query sends a single value; after, both go as repeated keys.
//   * "Only roles that fit my profile" (fitsMe=true) is sent only when the
//     server takes it (RoleSearchCaps.fitsMe); its switch is hidden before.
//   * Pay and project type are as before (one each).
// =============================================================================

export interface RoleFilterState {
  readonly governorates: readonly EgyptGovernorate[];
  readonly categories: readonly TalentCategory[];
  readonly payStatus?: PayStatus;
  /** An old server's project type (§3.5). */
  readonly projectType?: ProjectType;
  readonly projectTypeKey?: string;
  readonly projectTypeGroup?: string;
  readonly fitsMe?: true;
}

export const EMPTY_ROLE_FILTERS: RoleFilterState = { governorates: [], categories: [] };

/** The query fields the roles feed takes for these filters (project type aside: projectTypeFilterForServer). */
export interface RoleFilterQuery {
  governorate?: EgyptGovernorate | EgyptGovernorate[];
  category?: TalentCategory | TalentCategory[];
  payStatus?: PayStatus;
  projectType?: ProjectType;
  projectTypeKey?: string;
  projectTypeGroup?: string;
  fitsMe?: true;
}

const listOrOne = <T>(list: readonly T[], multi: boolean): T | T[] | undefined =>
  list.length === 0 ? undefined : multi ? [...list] : list[0];

export function toRoleQuery(state: RoleFilterState, caps: RoleSearchCaps): RoleFilterQuery {
  const query: RoleFilterQuery = {};
  const governorate = listOrOne(state.governorates, caps.multiValue);
  const category = listOrOne(state.categories, caps.multiValue);
  if (governorate !== undefined) query.governorate = governorate;
  if (category !== undefined) query.category = category;
  if (state.payStatus) query.payStatus = state.payStatus;
  if (state.projectType) query.projectType = state.projectType;
  if (state.projectTypeKey) query.projectTypeKey = state.projectTypeKey;
  if (state.projectTypeGroup) query.projectTypeGroup = state.projectTypeGroup;
  if (caps.fitsMe && state.fitsMe) query.fitsMe = true;
  return query;
}

// -----------------------------------------------------------------------------
// Chips
// -----------------------------------------------------------------------------

export const ROLE_CHIP_KINDS = {
  FITS_ME: 'fitsMe',
  GOVERNORATE: 'governorate',
  CATEGORY: 'category',
  PAY: 'payStatus',
  PROJECT_TYPE: 'projectType',
} as const;

export type RoleChipKind = (typeof ROLE_CHIP_KINDS)[keyof typeof ROLE_CHIP_KINDS];

export interface RoleFilterChip {
  readonly key: string;
  readonly kind: RoleChipKind;
  /** The one value it removes, for a list. */
  readonly value?: string;
}

/**
 * One chip per filter that is sent, in the sheet's order: the fit switch,
 * each city, each talent type, pay, project type. Before the server takes
 * several, only the city and type it is sent count.
 */
export function roleFilterChips(state: RoleFilterState, caps: RoleSearchCaps): RoleFilterChip[] {
  const chips: RoleFilterChip[] = [];
  if (caps.fitsMe && state.fitsMe) chips.push({ key: 'fitsMe', kind: ROLE_CHIP_KINDS.FITS_ME });
  const governorates = caps.multiValue ? state.governorates : state.governorates.slice(0, 1);
  const categories = caps.multiValue ? state.categories : state.categories.slice(0, 1);
  for (const g of governorates) chips.push({ key: `governorate:${g}`, kind: ROLE_CHIP_KINDS.GOVERNORATE, value: g });
  for (const c of categories) chips.push({ key: `category:${c}`, kind: ROLE_CHIP_KINDS.CATEGORY, value: c });
  if (state.payStatus) chips.push({ key: 'payStatus', kind: ROLE_CHIP_KINDS.PAY, value: state.payStatus });
  if (state.projectType || state.projectTypeKey || state.projectTypeGroup) {
    chips.push({ key: 'projectType', kind: ROLE_CHIP_KINDS.PROJECT_TYPE });
  }
  return chips;
}

/** The count on the Filters button: one per chip. */
export function roleFilterCount(state: RoleFilterState, caps: RoleSearchCaps): number {
  return roleFilterChips(state, caps).length;
}

export function removeRoleFilterChip(state: RoleFilterState, chip: RoleFilterChip): RoleFilterState {
  switch (chip.kind) {
    case ROLE_CHIP_KINDS.FITS_ME: {
      const { fitsMe: _drop, ...rest } = state;
      return rest;
    }
    case ROLE_CHIP_KINDS.GOVERNORATE:
      return { ...state, governorates: state.governorates.filter((g) => g !== chip.value) };
    case ROLE_CHIP_KINDS.CATEGORY:
      return { ...state, categories: state.categories.filter((c) => c !== chip.value) };
    case ROLE_CHIP_KINDS.PAY: {
      const { payStatus: _drop, ...rest } = state;
      return rest;
    }
    case ROLE_CHIP_KINDS.PROJECT_TYPE: {
      const { projectType: _a, projectTypeKey: _b, projectTypeGroup: _c, ...rest } = state;
      return rest;
    }
  }
}

// -----------------------------------------------------------------------------
// The search box's city and talent type suggestions
// -----------------------------------------------------------------------------

const added = <T>(list: readonly T[], value: T, multi: boolean): T[] =>
  list.includes(value) ? [...list] : multi ? [...list, value] : [value];

/** The filters with a tapped city or talent type suggestion applied; other kinds change nothing. */
export function withRoleSuggestion(state: RoleFilterState, suggestion: Suggestion, multi: boolean): RoleFilterState {
  if (suggestion.kind === SUGGESTION_KINDS.CITY) {
    return { ...state, governorates: added(state.governorates, suggestion.value as EgyptGovernorate, multi) };
  }
  if (suggestion.kind === SUGGESTION_KINDS.CATEGORY) {
    return { ...state, categories: added(state.categories, suggestion.value as TalentCategory, multi) };
  }
  return state;
}

/** What the role filters hold, as suggestion keys, so they are not suggested again. */
export function appliedRoleSuggestionKeys(state: RoleFilterState): Set<string> {
  return new Set([
    ...state.governorates.map((v) => `${SUGGESTION_KINDS.CITY}:${v}`),
    ...state.categories.map((v) => `${SUGGESTION_KINDS.CATEGORY}:${v}`),
  ]);
}
