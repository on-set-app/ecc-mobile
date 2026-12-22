import { TALENT_MIN_AGE_YEARS } from '../shared/dto/talent';

// =============================================================================
// Every role is 18+ (decision 2026-11-02), except — while the server's
// guardian switch is on (B7) — a role for guardian-managed minors (KID). An
// adult role's bounds may not go below the adult floor (backend:
// ROLE_AGE_BELOW_ADULT); a KID role needs an upper age and both bounds at
// most 17 (backend: ROLE_KID_AGE_RANGE). The form catches both first.
// =============================================================================

export const ROLE_MIN_AGE_YEARS = TALENT_MIN_AGE_YEARS;

export function roleAgeBelowFloor(ageMin: number | undefined, ageMax: number | undefined): boolean {
  return (
    (ageMin !== undefined && ageMin < ROLE_MIN_AGE_YEARS) ||
    (ageMax !== undefined && ageMax < ROLE_MIN_AGE_YEARS)
  );
}

/** The oldest age a role for guardian-managed minors may ask for. */
export const ROLE_KID_MAX_AGE_YEARS = ROLE_MIN_AGE_YEARS - 1;

/**
 * Which bound of a KID role breaks its rule: the upper age is required, and
 * neither may be above 17.
 */
export function kidRoleAgeOutOfRange(
  ageMin: number | undefined,
  ageMax: number | undefined,
): { ageMin: boolean; ageMax: boolean } {
  return {
    ageMin: ageMin !== undefined && ageMin > ROLE_KID_MAX_AGE_YEARS,
    ageMax: ageMax === undefined || ageMax > ROLE_KID_MAX_AGE_YEARS,
  };
}
