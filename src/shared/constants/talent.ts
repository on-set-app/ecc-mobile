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
