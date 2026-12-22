// Relative imports: jest's logic project resolves no path aliases.
import {
  TalentMissingValues,
  TalentSearchCount,
  type TalentMissing,
  type TalentSearchQuery,
  type TalentSearchRow,
  type TalentSearchSort,
} from '../shared/dto/talent';
import type {
  BodyBuild,
  Dialect,
  GenderIdentity,
  HairColor,
  TalentCategory,
} from '../shared/enums';
import type { EgyptGovernorate } from '../shared/taxonomy/egypt';
import { languageLabel } from '../shared/taxonomy/languages';

import { governorateLabel, type LocationLang } from './location-labels';
import type { TalentSearchCaps } from './search-seams';
import { displayTalentCategory, talentCategoryLabel } from './talent-types';

// =============================================================================
// Talent search filters (the approved search plan): the producer's picks as
// one state, and the three things derived from it.
//   * the query the server is sent (toTalentSearchQuery), seams included
//     only when TalentSearchCaps says the server takes them;
//   * the applied-filter chips under the search field, one per filter, each
//     removing itself (talentFilterChips / removeTalentFilterChip);
//   * the seam answers, read only when present: the count route
//     (readTalentSearchCount) and "Might also fit" rows (splitMaybeRows).
// Pure, so every rule is unit tested; the sheet and the screen only draw.
// =============================================================================

export interface TalentFilterState {
  readonly governorates: readonly EgyptGovernorate[];
  readonly categories: readonly TalentCategory[];
  /** Playing age. */
  readonly ageMin?: number;
  readonly ageMax?: number;
  /** One of the design's four answers. */
  readonly gender?: GenderIdentity;
  /** Skill stored values (seam). */
  readonly skills: readonly string[];
  /** Language names, TALENT_LANGUAGES (seam). */
  readonly languages: readonly string[];
  readonly dialects: readonly Dialect[];
  /** Centimetres (seam). */
  readonly heightMin?: number;
  readonly heightMax?: number;
  readonly builds: readonly BodyBuild[];
  readonly hairColors: readonly HairColor[];
  /** "Free on my dates": the first shoot day, YYYY-MM-DD (seam). */
  readonly freeFrom?: string;
  /** "Has a showreel" (seam); only true is a filter. */
  readonly hasReel?: boolean;
  /** The order (seam); not a filter, so never a chip. */
  readonly sort?: TalentSearchSort;
}

export const EMPTY_TALENT_FILTERS: TalentFilterState = {
  governorates: [],
  categories: [],
  skills: [],
  languages: [],
  dialects: [],
  builds: [],
  hairColors: [],
};

/**
 * A pick in a multi-value filter. With `multi` (the server takes lists) it
 * adds or removes the value; without, the filter holds one value: the pick
 * replaces it, and picking the held value clears it.
 */
export function togglePick<T>(list: readonly T[], value: T, multi: boolean): T[] {
  if (list.includes(value)) return list.filter((item) => item !== value);
  return multi ? [...list, value] : [value];
}

/** Partial<TalentSearchQuery> with readonly lists, as searchTalent takes it. */
export type TalentSearchRequest = Partial<TalentSearchQuery>;

/** A list filter as the server takes it: one value, or every value once lists are taken. */
function listParam<T>(list: readonly T[], multi: boolean): T | T[] | undefined {
  if (list.length === 0) return undefined;
  return multi ? [...list] : list[0];
}

/**
 * The filters as the server takes them. Live today: one city, one talent
 * type, playing age, gender, one build and one hair colour. Everything else
 * goes only when `caps` says the server filters by it; until then it is
 * left out, never sent to be ignored. With `caps.includeMaybe` the search
 * also asks for "Might also fit" rows (not the count).
 */
export function toTalentSearchQuery(
  state: TalentFilterState,
  caps: TalentSearchCaps,
  options: { forCount?: boolean } = {},
): TalentSearchRequest {
  const query: TalentSearchRequest = {};
  const multi = caps.multiValue;

  const governorate = listParam(state.governorates, multi);
  if (governorate !== undefined) query.governorate = governorate;
  const category = listParam(state.categories, multi);
  if (category !== undefined) query.category = category;
  if (state.ageMin !== undefined) query.ageMin = state.ageMin;
  if (state.ageMax !== undefined) query.ageMax = state.ageMax;
  if (state.gender) query.gender = state.gender;
  const build = listParam(state.builds, multi);
  if (build !== undefined) query.build = build;
  const hairColor = listParam(state.hairColors, multi);
  if (hairColor !== undefined) query.hairColor = hairColor;

  if (caps.skillsLanguages) {
    if (state.skills.length > 0) query.skills = [...state.skills];
    if (state.languages.length > 0) query.languages = [...state.languages];
    if (state.dialects.length > 0) query.dialects = [...state.dialects];
  }
  if (caps.heightRange) {
    if (state.heightMin !== undefined) query.heightMin = state.heightMin;
    if (state.heightMax !== undefined) query.heightMax = state.heightMax;
  }
  if (caps.freeFrom && state.freeFrom) query.freeFrom = state.freeFrom;
  if (caps.hasReel && state.hasReel) query.hasReel = true;
  if (caps.sort && state.sort) query.sort = state.sort;
  if (caps.includeMaybe && !options.forCount) query.includeMaybe = true;
  return query;
}

// -----------------------------------------------------------------------------
// Chips
// -----------------------------------------------------------------------------

export const TALENT_CHIP_KINDS = {
  GOVERNORATE: 'governorate',
  CATEGORY: 'category',
  AGE: 'age',
  GENDER: 'gender',
  SKILL: 'skill',
  LANGUAGE: 'language',
  DIALECT: 'dialect',
  HEIGHT: 'height',
  BUILD: 'build',
  HAIR_COLOR: 'hairColor',
  FREE_FROM: 'freeFrom',
  HAS_REEL: 'hasReel',
} as const;

export type TalentChipKind = (typeof TALENT_CHIP_KINDS)[keyof typeof TALENT_CHIP_KINDS];

/** One applied filter: a kind and, for a list, which value. */
export interface TalentFilterChip {
  readonly key: string;
  readonly kind: TalentChipKind;
  readonly value?: string;
}

const chipOf = (kind: TalentChipKind, value?: string): TalentFilterChip => ({
  key: value === undefined ? kind : `${kind}:${value}`,
  kind,
  ...(value === undefined ? {} : { value }),
});

/**
 * The applied filters, one chip each, in the sheet's order. Only what the
 * query carries: a seam filter the server does not take yet has no chip.
 */
export function talentFilterChips(
  state: TalentFilterState,
  caps: TalentSearchCaps,
): TalentFilterChip[] {
  const K = TALENT_CHIP_KINDS;
  const chips: TalentFilterChip[] = [];
  for (const g of state.governorates) chips.push(chipOf(K.GOVERNORATE, g));
  for (const c of state.categories) chips.push(chipOf(K.CATEGORY, c));
  if (state.ageMin !== undefined || state.ageMax !== undefined) chips.push(chipOf(K.AGE));
  if (state.gender) chips.push(chipOf(K.GENDER, state.gender));
  if (caps.skillsLanguages) {
    for (const s of state.skills) chips.push(chipOf(K.SKILL, s));
    for (const l of state.languages) chips.push(chipOf(K.LANGUAGE, l));
    for (const d of state.dialects) chips.push(chipOf(K.DIALECT, d));
  }
  if (caps.heightRange && (state.heightMin !== undefined || state.heightMax !== undefined)) {
    chips.push(chipOf(K.HEIGHT));
  }
  for (const b of state.builds) chips.push(chipOf(K.BUILD, b));
  for (const h of state.hairColors) chips.push(chipOf(K.HAIR_COLOR, h));
  if (caps.freeFrom && state.freeFrom) chips.push(chipOf(K.FREE_FROM, state.freeFrom));
  if (caps.hasReel && state.hasReel) chips.push(chipOf(K.HAS_REEL));
  return chips;
}

/** How many filters are applied (the Filters button's count). */
export function talentFilterCount(state: TalentFilterState, caps: TalentSearchCaps): number {
  return talentFilterChips(state, caps).length;
}

const without = <T>(list: readonly T[], value: string | undefined): T[] =>
  list.filter((item) => String(item) !== value);

/** The state with one chip's filter removed. The sort stays. */
export function removeTalentFilterChip(
  state: TalentFilterState,
  chip: TalentFilterChip,
): TalentFilterState {
  const K = TALENT_CHIP_KINDS;
  switch (chip.kind) {
    case K.GOVERNORATE:
      return { ...state, governorates: without(state.governorates, chip.value) };
    case K.CATEGORY:
      return { ...state, categories: without(state.categories, chip.value) };
    case K.AGE:
      return { ...state, ageMin: undefined, ageMax: undefined };
    case K.GENDER:
      return { ...state, gender: undefined };
    case K.SKILL:
      return { ...state, skills: without(state.skills, chip.value) };
    case K.LANGUAGE:
      return { ...state, languages: without(state.languages, chip.value) };
    case K.DIALECT:
      return { ...state, dialects: without(state.dialects, chip.value) };
    case K.HEIGHT:
      return { ...state, heightMin: undefined, heightMax: undefined };
    case K.BUILD:
      return { ...state, builds: without(state.builds, chip.value) };
    case K.HAIR_COLOR:
      return { ...state, hairColors: without(state.hairColors, chip.value) };
    case K.FREE_FROM:
      return { ...state, freeFrom: undefined };
    case K.HAS_REEL:
      return { ...state, hasReel: undefined };
  }
}

/** Every filter cleared; the order stays. */
export function clearTalentFilters(state: TalentFilterState): TalentFilterState {
  return state.sort ? { ...EMPTY_TALENT_FILTERS, sort: state.sort } : EMPTY_TALENT_FILTERS;
}

/** The subset of i18next's `t` the labels call. */
export type Translate = (key: string, options?: Record<string, unknown>) => string;

export interface ChipLabelContext {
  readonly t: Translate;
  readonly lang: LocationLang;
  /** A skill's label in the reader's language (the live taxonomy). */
  readonly skillLabel: (value: string) => string;
  /** A calendar day as the app writes dates. */
  readonly dayLabel: (day: string) => string;
}

function rangeLabel(
  t: Translate,
  prefix: string,
  min: number | undefined,
  max: number | undefined,
): string {
  if (min !== undefined && max !== undefined) return t(`${prefix}Range`, { min, max });
  if (min !== undefined) return t(`${prefix}From`, { min });
  return t(`${prefix}To`, { max });
}

/** A chip's words, in the reader's language (the city included). */
export function talentChipLabel(
  chip: TalentFilterChip,
  state: TalentFilterState,
  ctx: ChipLabelContext,
): string {
  const K = TALENT_CHIP_KINDS;
  const { t } = ctx;
  const value = chip.value ?? '';
  switch (chip.kind) {
    case K.GOVERNORATE:
      return governorateLabel(value, ctx.lang);
    case K.CATEGORY:
      return talentCategoryLabel(t, displayTalentCategory(value));
    case K.AGE:
      return rangeLabel(t, 'discover.chips.age', state.ageMin, state.ageMax);
    case K.GENDER:
      return t(`values.gender.${value}`, { defaultValue: value });
    case K.SKILL:
      return ctx.skillLabel(value);
    case K.LANGUAGE:
      return languageLabel(value, ctx.lang);
    case K.DIALECT:
      return t(`wizard.skills.dialects.${value}`, { defaultValue: value });
    case K.HEIGHT:
      return rangeLabel(t, 'discover.chips.height', state.heightMin, state.heightMax);
    case K.BUILD:
      return t(`values.build.${value}`, { defaultValue: value });
    case K.HAIR_COLOR:
      return t('discover.chips.hair', { value: t(`values.hairColor.${value}`, { defaultValue: value }) });
    case K.FREE_FROM:
      return t('discover.chips.freeFrom', { day: ctx.dayLabel(value) });
    case K.HAS_REEL:
      return t('discover.filters.hasReel');
  }
}

// -----------------------------------------------------------------------------
// Seam answers
// -----------------------------------------------------------------------------

/** The count route caps each count at 100; 100 shows as "99+". */
export const RESULT_COUNT_CAP = 100;

export function formatResultCount(total: number): string {
  return total >= RESULT_COUNT_CAP ? '99+' : String(total);
}

/** A filter to drop and the exact matches it would give. */
export interface DropSuggestion {
  readonly chip: TalentFilterChip;
  readonly count: number;
}

export interface TalentCountAnswer {
  readonly exact: number;
  readonly maybe: number;
  /** Up to 3, largest first; only when nothing matches and asked for. */
  readonly without: readonly DropSuggestion[];
}

const PARAM_KINDS: Readonly<Record<string, TalentChipKind>> = {
  governorate: TALENT_CHIP_KINDS.GOVERNORATE,
  category: TALENT_CHIP_KINDS.CATEGORY,
  ageMin: TALENT_CHIP_KINDS.AGE,
  ageMax: TALENT_CHIP_KINDS.AGE,
  gender: TALENT_CHIP_KINDS.GENDER,
  skills: TALENT_CHIP_KINDS.SKILL,
  languages: TALENT_CHIP_KINDS.LANGUAGE,
  dialects: TALENT_CHIP_KINDS.DIALECT,
  heightMin: TALENT_CHIP_KINDS.HEIGHT,
  heightMax: TALENT_CHIP_KINDS.HEIGHT,
  build: TALENT_CHIP_KINDS.BUILD,
  hairColor: TALENT_CHIP_KINDS.HAIR_COLOR,
  freeFrom: TALENT_CHIP_KINDS.FREE_FROM,
  hasReel: TALENT_CHIP_KINDS.HAS_REEL,
};

/** Kinds whose chip carries no value: a range or a switch. */
const VALUELESS: ReadonlySet<TalentChipKind> = new Set([
  TALENT_CHIP_KINDS.AGE,
  TALENT_CHIP_KINDS.HEIGHT,
  TALENT_CHIP_KINDS.HAS_REEL,
]);

/**
 * The applied chip a server reference names (a query key and, for a list,
 * a value), or null when it names nothing applied.
 */
export function chipForParam(
  ref: { readonly filter: string; readonly value?: string },
  applied: readonly TalentFilterChip[],
): TalentFilterChip | null {
  const kind = PARAM_KINDS[ref.filter];
  if (!kind) return null;
  return (
    applied.find(
      (chip) => chip.kind === kind && (VALUELESS.has(kind) || ref.value === undefined || chip.value === ref.value),
    ) ?? null
  );
}

/**
 * GET /v1/talents/count's answer (seam), or null when it is missing or
 * malformed (the Apply button then reads plain "Apply filters"). A `without`
 * entry naming no applied filter is dropped; at most 3 are kept.
 */
export function readTalentSearchCount(
  raw: unknown,
  applied: readonly TalentFilterChip[],
): TalentCountAnswer | null {
  const parsed = TalentSearchCount.safeParse(raw);
  if (!parsed.success) {
    // A malformed `without` alone must not cost the counts.
    const counts = TalentSearchCount.omit({ without: true }).safeParse(raw);
    return counts.success ? { exact: counts.data.exact, maybe: counts.data.maybe, without: [] } : null;
  }
  const without = (parsed.data.without ?? []).flatMap((entry) => {
    const chip = chipForParam(entry, applied);
    return chip ? [{ chip, count: entry.count }] : [];
  });
  return { exact: parsed.data.exact, maybe: parsed.data.maybe, without: without.slice(0, 3) };
}

const MISSING_SET: ReadonlySet<string> = new Set(TalentMissingValues);

/** What a "Might also fit" row misses, known values only, in a fixed order. */
export function rowMissing(row: TalentSearchRow): TalentMissing[] {
  const missing = row.missing ?? [];
  return TalentMissingValues.filter((value) => MISSING_SET.has(value) && missing.includes(value));
}

/**
 * The exact matches, then the "Might also fit" rows: a row with a `missing`
 * key is a maybe row (exact rows have none). One cursor runs across both,
 * so a page may hold either or both.
 */
export function splitMaybeRows(items: readonly TalentSearchRow[]): {
  exact: TalentSearchRow[];
  maybe: TalentSearchRow[];
} {
  const exact: TalentSearchRow[] = [];
  const maybe: TalentSearchRow[] = [];
  for (const item of items) (item.missing === undefined ? exact : maybe).push(item);
  return { exact, maybe };
}
