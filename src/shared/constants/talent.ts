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
// backend's and keeps its literal `.max(6)`. `talent-limits.test.ts` asserts
// the two agree, so the constant cannot drift from the rule it describes.
// =============================================================================

/** Categories a talent may claim. 6 = the full ON-SET taxonomy. */
export const TALENT_CATEGORIES_MAX = 6;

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
