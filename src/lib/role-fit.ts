import { TALENT_MIN_AGE_YEARS } from '../shared/dto/talent';

import { LOOK_MEASURES, rangeFit, type LookMeasure } from './role-look';

// =============================================================================
// Role fit — what a role asked for versus who is looking at it.
// -----------------------------------------------------------------------------
// Two jobs that share one rule set (production round 2 adds the optional
// height / weight look to the talent-side warning):
//
//   P-27  a producer's applicant list must mark minors, because kid accounts
//         are not live and a 16-year-old sitting unremarked in an 18–54 role's
//         inbox is a safeguarding problem, not a filtering one.
//   T-20  a talent should be told before they apply that the role asked for
//         something they are not — a warning, never a block. The scorer knows
//         six facts about a person; a director's eye is not one of them, and
//         "Female, 31" has been cast in a role written "Male, 20–50" before.
//
// Pure, so both rules are testable without a render harness.
// =============================================================================

/** A talent is a minor below the platform's adult floor. */
export function isMinorApplicant(talent: {
  isMinor?: boolean;
  ageYears?: number | null;
}): boolean {
  // `isMinor` is computed server-side from the date of birth and is the
  // authority. The age is the fallback for rows that predate the flag — QA
  // found a talent shown as "Female · 16" with no badge, so trusting the
  // flag alone is how a minor goes unmarked.
  if (talent.isMinor === true) return true;
  const age = talent.ageYears;
  return typeof age === 'number' && age < TALENT_MIN_AGE_YEARS;
}

/** A look value outside the role's range (production round 2, decision 14). */
export interface LookMismatch {
  kind: LookMeasure;
  fit: 'below' | 'above';
  /** The role's range as written; one side may be open. */
  min: number | null;
  max: number | null;
  value: number;
}

export type RoleFitMismatch =
  | { kind: 'gender'; required: string }
  | { kind: 'ageBelow'; bound: number; age: number }
  | { kind: 'ageAbove'; bound: number; age: number }
  | LookMismatch;

export interface RoleRequirements {
  gender: string | null;
  ageMin: number | null;
  ageMax: number | null;
  // Decision 14 — optional so callers that only check gender / age (the
  // producer's applicant hint) need not pass them; absent means "no range".
  heightMinCm?: number | null;
  heightMaxCm?: number | null;
  weightMinKg?: number | null;
  weightMaxKg?: number | null;
}

export interface TalentFacts {
  /** Null when the client cannot see its own gender — see the note below. */
  gender: string | null;
  age: number | null;
  /** The talent's own comp-card values; null (or absent) when left blank. */
  heightCm?: number | null;
  weightKg?: number | null;
}

/**
 * The facts a talent's own profile read gives the fit check. `gender` is
 * owner-only on `GET /talents/me`; an older server omits it, which degrades
 * to "unknown" (no gender warning) rather than a false one.
 */
export function talentFactsOf(profile: {
  gender?: string | null;
  age: number | null;
  heightCm?: number | null;
  weightKg?: number | null;
}): TalentFacts {
  return {
    gender: profile.gender ?? null,
    age: profile.age,
    heightCm: profile.heightCm ?? null,
    weightKg: profile.weightKg ?? null,
  };
}

/**
 * One look measure against the role's range. Same rule as the compare
 * table (rangeFit): a talent who left the value blank is never warned.
 */
function lookMismatch(
  kind: LookMeasure,
  value: number | null | undefined,
  min: number | null | undefined,
  max: number | null | undefined,
): LookMismatch | null {
  const lo = min ?? null;
  const hi = max ?? null;
  const fit = rangeFit(value ?? null, lo, hi);
  if ((fit !== 'below' && fit !== 'above') || value === null || value === undefined) return null;
  return { kind, fit, min: lo, max: hi, value };
}

/**
 * Everything this role asked for that this talent is not.
 *
 * Only ever compares facts both sides actually stated. A role with no gender
 * is open to everyone; a talent whose age we do not know cannot fail an age
 * range. Silence is the default, because a warning the talent cannot act on
 * is just friction in front of the Apply button.
 */
export function roleFitMismatches(
  talent: TalentFacts,
  role: RoleRequirements,
): RoleFitMismatch[] {
  const out: RoleFitMismatch[] = [];

  if (role.gender && talent.gender && role.gender !== talent.gender) {
    out.push({ kind: 'gender', required: role.gender });
  }

  const age = talent.age;
  if (typeof age === 'number') {
    if (role.ageMin !== null && age < role.ageMin) {
      out.push({ kind: 'ageBelow', bound: role.ageMin, age });
    } else if (role.ageMax !== null && age > role.ageMax) {
      out.push({ kind: 'ageAbove', bound: role.ageMax, age });
    }
  }

  const height = lookMismatch(
    LOOK_MEASURES.HEIGHT,
    talent.heightCm,
    role.heightMinCm,
    role.heightMaxCm,
  );
  if (height) out.push(height);
  const weight = lookMismatch(
    LOOK_MEASURES.WEIGHT,
    talent.weightKg,
    role.weightMinKg,
    role.weightMaxKg,
  );
  if (weight) out.push(weight);

  return out;
}
