import type { RoleCriterion } from '../shared/dto/role-criteria';
import {
  AvailabilityStatusValues,
  BodyBuildValues,
  ClothingSizeValues,
  EyeColorValues,
  GenderIdentityValues,
  HairColorValues,
  ProfileVisibilityValues,
  TravelReadinessValues,
} from '../shared/enums';

// =============================================================================
// The value lists (UX phase B3a) as the app offers and names them. One place
// for every screen: the profile editors here, and the talent role filters,
// the role criteria and the talent search filters of later steps.
//
//   values.<list>.<VALUE>   the label of each value (en.json / ar.json)
//   values.criteria.<name>  the label of each role criterion / filter
//
// Old values never reach a label: read them through the coercers in
// src/shared/enums/value-mapping.ts first. Level rungs are data, labelled by
// the taxonomy (src/lib/skill-levels.ts, currentSkillLevels).
// =============================================================================

export const VALUE_LISTS = {
  gender: GenderIdentityValues,
  availability: AvailabilityStatusValues,
  travel: TravelReadinessValues,
  visibility: ProfileVisibilityValues,
  eyeColor: EyeColorValues,
  hairColor: HairColorValues,
  build: BodyBuildValues,
  clothingSize: ClothingSizeValues,
} as const;

export type ValueList = keyof typeof VALUE_LISTS;
export type ValueOf<L extends ValueList> = (typeof VALUE_LISTS)[L][number];

/** The i18n key of a value's label. */
export function valueLabelKey<L extends ValueList>(list: L, value: ValueOf<L>): string {
  return `values.${list}.${value}`;
}

/** The i18n key of a role criterion's (and search filter's) label. */
export function criterionLabelKey(criterion: RoleCriterion): string {
  return `values.criteria.${criterion}`;
}

/**
 * The values B3a added. A server before B3a refuses them, so the editors
 * offer them only once the server knows the new lists (knowsValueLists).
 * Build is new as a whole.
 */
const ADDED_BY_B3A: { readonly [L in ValueList]?: readonly ValueOf<L>[] } = {
  gender: ['NON_BINARY'],
  availability: ['LIMITED'],
  travel: ['SELECTED_GOVERNORATES'],
  visibility: ['VERIFIED_PRODUCERS'],
  eyeColor: ['BLACK'],
  hairColor: ['DARK_BROWN', 'BALD'],
  build: BodyBuildValues,
};

/** The values an editor offers: the whole list, or what a server before B3a takes. */
export function offeredValues<L extends ValueList>(list: L, knowsNewLists: boolean): readonly ValueOf<L>[] {
  const all = VALUE_LISTS[list] as readonly ValueOf<L>[];
  if (knowsNewLists) return all;
  const added = (ADDED_BY_B3A[list] ?? []) as readonly ValueOf<L>[];
  return all.filter((value) => !added.includes(value));
}

/**
 * Whether the server knows the B3a lists: it always sends
 * `travelGovernorates` ([] by default) on the profile views.
 */
export function knowsValueLists(view: { readonly travelGovernorates?: readonly string[] }): boolean {
  return Array.isArray(view.travelGovernorates);
}

/**
 * Whether the server knows the B3b measurements: the owner's view carries
 * the keys (null until set).
 */
export function knowsProfileExtras(view: { readonly inseamCm?: number | null }): boolean {
  return view.inseamCm !== undefined;
}
