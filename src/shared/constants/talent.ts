import { TalentCategoryValues } from '../enums';

// =============================================================================
// Talent profile limits.
// -----------------------------------------------------------------------------
// Q1 (T-10): the categories cap was written down three times and agreed
// twice. The funnel said "2 of 6 selected", the API accepted 6, and Edit
// profile said "Max 4 selected" and refused the fifth — so a talent who
// picked six in the funnel opened Edit, was told the limit was four, and
// saved six anyway. One constant, named, used by every screen that mentions
// a number.
//
// The DTO (`src/shared/dto/talent.ts`) is a byte-for-byte mirror of the
// backend's and keeps its literal `.max(12)` on the RAW list (round 4 set 3;
// it was 6), which may still carry legacy values. `talent-limits.test.ts`
// asserts the DTO accepts every canonical category and refuses past 12.
// =============================================================================

/**
 * Categories a talent may claim: every canonical one (the nine types plus
 * the transitional MODEL since round 4 set 3), so a talent still holding
 * MODEL can pick all nine. Pickers never offer more than this, and the
 * DTO's raw-input cap (12) sits above it.
 */
export const TALENT_CATEGORIES_MAX = TalentCategoryValues.length;

/** At least one — a profile with no category cannot be searched for. */
export const TALENT_CATEGORIES_MIN = 1;

/**
 * Bio length. Q1 (T-12): Edit profile capped at 500 with a 0/500 counter
 * while Complete profile counted the same text against 150 — so a 379-
 * character bio rendered as "379 / 150" in red, showed no error, and saved.
 * A soft guidance number that nothing enforces is just a screen calling the
 * user wrong. One limit, and it is the one the server keeps.
 */
export const TALENT_BIO_MAX = 500;
