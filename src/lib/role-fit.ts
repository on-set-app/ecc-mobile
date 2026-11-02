import { TALENT_MIN_AGE_YEARS } from '../shared/dto/talent';

// =============================================================================
// Role fit — what a role asked for versus who is looking at it.
// -----------------------------------------------------------------------------
// Two jobs that share one rule set:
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

export type RoleFitMismatch =
  | { kind: 'gender'; required: string }
  | { kind: 'ageBelow'; bound: number; age: number }
  | { kind: 'ageAbove'; bound: number; age: number };

export interface RoleRequirements {
  gender: string | null;
  ageMin: number | null;
  ageMax: number | null;
}

export interface TalentFacts {
  /** Null when the client cannot see its own gender — see the note below. */
  gender: string | null;
  age: number | null;
}

/**
 * The facts a talent's own profile read gives the fit check. `gender` is
 * owner-only on `GET /talents/me`; an older server omits it, which degrades
 * to "unknown" (no gender warning) rather than a false one.
 */
export function talentFactsOf(profile: {
  gender?: string | null;
  age: number | null;
}): TalentFacts {
  return { gender: profile.gender ?? null, age: profile.age };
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

  return out;
}
