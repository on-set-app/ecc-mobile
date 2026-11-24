// Relative imports: jest's logic project resolves no path aliases.
import {
  ROLE_HEIGHT_CM_MAX,
  ROLE_HEIGHT_CM_MIN,
  ROLE_WEIGHT_KG_MAX,
  ROLE_WEIGHT_KG_MIN,
} from '../shared/dto/project';

import { numberRange } from './bidi';

// =============================================================================
// Role look (production round 2, decision 14) — the optional height and
// weight ranges a role may ask for.
// -----------------------------------------------------------------------------
// One rule set for three screens: the role builder reads two boxes per
// measure into a range (and checks it the way the server will), the talent
// role page and the producer's role lists word a range, and the applicant
// compare table marks each applicant in / out of the range.
//
// The marking mirrors the server's role-match facet exactly: no range on the
// role → nothing to say; no value on the talent → "not given", never a miss
// (a blank comp-card field is a gap in our data, not a mismatch); bounds are
// inclusive and either side may be open.
// =============================================================================

export const LOOK_MEASURES = {
  HEIGHT: 'height',
  WEIGHT: 'weight',
} as const satisfies Record<string, string>;

export type LookMeasure = (typeof LOOK_MEASURES)[keyof typeof LOOK_MEASURES];

export interface RangeBounds {
  readonly min: number;
  readonly max: number;
}

/** The server's bounds (the talent profile's own), per measure. */
export const ROLE_LOOK_BOUNDS: Readonly<Record<LookMeasure, RangeBounds>> = {
  [LOOK_MEASURES.HEIGHT]: { min: ROLE_HEIGHT_CM_MIN, max: ROLE_HEIGHT_CM_MAX },
  [LOOK_MEASURES.WEIGHT]: { min: ROLE_WEIGHT_KG_MIN, max: ROLE_WEIGHT_KG_MAX },
};

export const RANGE_INPUT_ERRORS = {
  /** Not a whole number inside the measure's bounds. */
  BOUNDS: 'bounds',
  /** The max box is below the min box. */
  ORDER: 'order',
} as const satisfies Record<string, string>;

export type RangeInputError = (typeof RANGE_INPUT_ERRORS)[keyof typeof RANGE_INPUT_ERRORS];

export interface ParsedRange {
  /** Null = that side is open (the box is empty or invalid). */
  readonly min: number | null;
  readonly max: number | null;
  readonly minError: RangeInputError | null;
  readonly maxError: RangeInputError | null;
}

const WHOLE_NUMBER = /^\d+$/;

function parseSide(
  text: string,
  bounds: RangeBounds,
): { value: number | null; error: RangeInputError | null } {
  const trimmed = text.trim();
  if (trimmed === '') return { value: null, error: null };
  if (!WHOLE_NUMBER.test(trimmed)) return { value: null, error: RANGE_INPUT_ERRORS.BOUNDS };
  const value = Number.parseInt(trimmed, 10);
  if (value < bounds.min || value > bounds.max) {
    return { value: null, error: RANGE_INPUT_ERRORS.BOUNDS };
  }
  return { value, error: null };
}

/**
 * Two form boxes → a role range, checked the way AddRoleInput /
 * UpdateRoleInput will: whole numbers inside the bounds, min <= max when both
 * are set. An inverted pair is reported on the max side (the server's path).
 */
export function parseRangeInput(minText: string, maxText: string, bounds: RangeBounds): ParsedRange {
  const min = parseSide(minText, bounds);
  const max = parseSide(maxText, bounds);
  const inverted = min.value !== null && max.value !== null && min.value > max.value;
  return {
    min: min.value,
    max: max.value,
    minError: min.error,
    maxError: max.error ?? (inverted ? RANGE_INPUT_ERRORS.ORDER : null),
  };
}

/** The subset of i18next's `t` these helpers call. */
export type Translate = (key: string, options?: Record<string, unknown>) => string;

/**
 * A role's range in words: "170–185 cm", "170 cm at least", "up to 85 kg",
 * or null when the role sets neither side. The span sits in an LTR isolate
 * so it reads low-to-high inside an Arabic sentence.
 */
export function formatLookRange(
  measure: LookMeasure,
  min: number | null,
  max: number | null,
  t: Translate,
): string | null {
  const prefix = `roles.look.${measure}`;
  if (min !== null && max !== null) {
    if (min === max) return t(`${prefix}.exact`, { value: min });
    return t(`${prefix}.range`, { range: numberRange(min, max) });
  }
  if (min !== null) return t(`${prefix}.min`, { value: min });
  if (max !== null) return t(`${prefix}.max`, { value: max });
  return null;
}

export interface RoleLook {
  readonly heightMinCm: number | null;
  readonly heightMaxCm: number | null;
  readonly weightMinKg: number | null;
  readonly weightMaxKg: number | null;
}

/** The look ranges a role sets, worded, height first. Empty when it sets none. */
export function lookSummaryParts(role: RoleLook, t: Translate): string[] {
  return [
    formatLookRange(LOOK_MEASURES.HEIGHT, role.heightMinCm, role.heightMaxCm, t),
    formatLookRange(LOOK_MEASURES.WEIGHT, role.weightMinKg, role.weightMaxKg, t),
  ].filter((part): part is string => part !== null);
}

/** Where a talent's value sits against a role range. */
export type RangeFit = 'in' | 'below' | 'above' | 'missing';

/**
 * Null when the role sets no range (nothing to mark). Otherwise `missing`
 * when the talent gave no value, else in / below / above with inclusive
 * bounds and open sides — the server's scoreRange, as a label.
 */
export function rangeFit(
  value: number | null,
  min: number | null,
  max: number | null,
): RangeFit | null {
  if (min === null && max === null) return null;
  if (value === null) return 'missing';
  if (min !== null && value < min) return 'below';
  if (max !== null && value > max) return 'above';
  return 'in';
}

export function isOutsideRange(fit: RangeFit | null): boolean {
  return fit === 'below' || fit === 'above';
}

/** Every range side a role carries (age and, decision 14, the look). */
export const ROLE_RANGE_FIELDS = [
  'ageMin',
  'ageMax',
  'heightMinCm',
  'heightMaxCm',
  'weightMinKg',
  'weightMaxKg',
] as const;

export type RoleRangeField = (typeof ROLE_RANGE_FIELDS)[number];

/**
 * For a PATCH: an emptied box must clear the stored side, and only an
 * explicit null does that — an absent key leaves the column as it was.
 */
export function clearEmptyRangeSides<T extends Partial<Record<RoleRangeField, number | null>>>(
  patch: T,
): Omit<T, RoleRangeField> & Record<RoleRangeField, number | null> {
  const cleared = { ...patch } as Record<string, unknown>;
  for (const field of ROLE_RANGE_FIELDS) {
    cleared[field] = patch[field] ?? null;
  }
  return cleared as Omit<T, RoleRangeField> & Record<RoleRangeField, number | null>;
}
