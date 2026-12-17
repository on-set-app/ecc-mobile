// Relative, not '@/src/...' — jest's logic project resolves no path aliases,
// and this module must stay inside its tested surface.
import type { SkillIndexEntry } from '../shared/taxonomy/skill-taxonomy';

// =============================================================================
// Role skill lists (ON-SET Phase 9) — the selection rules behind the req
// composer's Required / Preferred pickers.
// -----------------------------------------------------------------------------
// Neither list blocks an application. Both rank, and a skill sitting in both
// lists would double-count in that ranking, so the two lists are kept
// disjoint here as well as at both API boundaries.
//
// Roles written before the composer hold FREE TEXT a producer typed. Those
// values are not in the taxonomy and so never appear as a pickable row — but
// they are still in `value`, and dropping them silently on the first edit
// would quietly rewrite a brief its author never touched. They survive
// every operation in this module and are removable only by hand.
// =============================================================================

/** Matches the .max(20) on requiredSkills / preferredSkills in both DTO trees. */
export const ROLE_SKILLS_MAX = 20;

export type RoleSkillBlock = 'inOtherList' | 'atCap';

/**
 * Why this skill cannot be picked right now, or null when it can.
 * Already-picked skills are never blocked — un-picking must always work,
 * including from a list that is sitting at the cap.
 */
export function roleSkillBlock(
  skill: string,
  list: readonly string[],
  otherList: readonly string[],
): RoleSkillBlock | null {
  if (list.includes(skill)) return null;
  if (otherList.includes(skill)) return 'inOtherList';
  if (list.length >= ROLE_SKILLS_MAX) return 'atCap';
  return null;
}

/**
 * Add or remove a skill. Returns the SAME array reference when the change is
 * refused, so a caller can treat identity as "nothing happened".
 */
export function toggleRoleSkill(
  skill: string,
  list: readonly string[],
  otherList: readonly string[],
): readonly string[] {
  if (list.includes(skill)) return list.filter((s) => s !== skill);
  if (roleSkillBlock(skill, list, otherList) !== null) return list;
  return [...list, skill];
}

/**
 * Split a stored list into the values the picker can show and the ones it
 * cannot: free text, and skills an admin has since archived (still labelled
 * by the taxonomy index, no longer offered). Order is preserved within each
 * side.
 */
export function partitionRoleSkills(
  list: readonly string[],
  index: ReadonlyMap<string, SkillIndexEntry>,
): {
  known: readonly string[];
  legacy: readonly string[];
} {
  const offered = (skill: string) => index.get(skill)?.archived === false;
  return {
    known: list.filter((s) => offered(s)),
    legacy: list.filter((s) => !offered(s)),
  };
}

/**
 * Does this pair violate the disjointness both DTOs refine on? Used to keep
 * the submit button honest rather than letting the server say no.
 */
export function hasSkillOverlap(
  required: readonly string[],
  preferred: readonly string[],
): boolean {
  // Trimmed, as the schemas compare them (each skill is `.trim()`ed).
  const preferredSet = new Set(preferred.map((skill) => skill.trim()));
  return required.some((skill) => preferredSet.has(skill.trim()));
}
