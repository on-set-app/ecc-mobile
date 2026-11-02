import { TALENT_MIN_AGE_YEARS } from '../shared/dto/talent';

// =============================================================================
// ADULT roles target adults (QA 2026-11-02): an ADULT role could be published
// for ages 12–16. Minors are hard-blocked platform-wide, so an ADULT role's
// age bounds may not go below the adult floor. The backend enforces the same
// rule on AddRoleInput / UpdateRoleInput; this catches it in the form.
// =============================================================================

export function adultRoleAgeBelowFloor(
  ageGroup: 'ADULT' | 'KID' | null,
  ageMin: number | undefined,
  ageMax: number | undefined,
): boolean {
  if (ageGroup !== 'ADULT') return false;
  return (
    (ageMin !== undefined && ageMin < TALENT_MIN_AGE_YEARS) ||
    (ageMax !== undefined && ageMax < TALENT_MIN_AGE_YEARS)
  );
}
