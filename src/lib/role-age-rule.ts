import { TALENT_MIN_AGE_YEARS } from '../shared/dto/talent';

// =============================================================================
// Every role is 18+ (decision 2026-11-02: ON-SET has no minor roles). A
// role's age bounds may not go below the adult floor, whatever its legacy
// ageGroup says. The backend enforces the same rule on AddRoleInput /
// UpdateRoleInput (ROLE_AGE_BELOW_ADULT); this catches it in the form.
// =============================================================================

export const ROLE_MIN_AGE_YEARS = TALENT_MIN_AGE_YEARS;

export function roleAgeBelowFloor(ageMin: number | undefined, ageMax: number | undefined): boolean {
  return (
    (ageMin !== undefined && ageMin < ROLE_MIN_AGE_YEARS) ||
    (ageMax !== undefined && ageMax < ROLE_MIN_AGE_YEARS)
  );
}
