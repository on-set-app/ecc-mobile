import {
  ANY_MODELING_CATEGORY,
  MODELING_TALENT_CATEGORIES,
  type TalentCategory,
} from '../enums/index';

// =============================================================================
// Category matching (round 4 set 3, SET3-CONTRACT §1.2). Port of the
// backend's shared helper: one rule wherever a role or filter category is
// matched against a talent's categories.
//
//   - A role or filter carrying MODEL ("any modeling type") matches a talent
//     with MODEL or any specific modeling type.
//   - A role or filter carrying a specific modeling type matches a talent
//     with that type, or with MODEL (a talent who hasn't answered the
//     "which kind of modeling?" prompt yet keeps matching).
//   - Everything else matches only itself.
//
// Values are typed as strings as well, so a value from a server ahead of
// this build compares by equality instead of crashing.
// =============================================================================

type CategoryValue = TalentCategory | string;

function isModelingType(value: CategoryValue): boolean {
  return (MODELING_TALENT_CATEGORIES as readonly string[]).includes(value);
}

/** Whether one role/filter category matches one talent category. */
export function categoryMatches(roleCategory: CategoryValue, talentCategory: CategoryValue): boolean {
  if (roleCategory === talentCategory) return true;
  if (roleCategory === ANY_MODELING_CATEGORY) return isModelingType(talentCategory);
  if (isModelingType(roleCategory)) return talentCategory === ANY_MODELING_CATEGORY;
  return false;
}

/**
 * Whether any of a role's (or filter's) categories matches any of the
 * talent's. Either list empty means nothing to match: false.
 */
export function categoriesMatch(
  roleCategories: readonly CategoryValue[],
  talentCategories: readonly CategoryValue[],
): boolean {
  return roleCategories.some((role) =>
    talentCategories.some((talent) => categoryMatches(role, talent)),
  );
}
