// Relative imports: jest's logic project resolves no path aliases.
import type { SkillPick } from '../shared/dto/talent';
import type { SkillIndexEntry } from '../shared/taxonomy/skill-taxonomy';
import { SKILL_LEVELS, type SkillLevelScale } from '../shared/taxonomy/skills';

// =============================================================================
// Talent skill picks against the live taxonomy (production round 3).
// -----------------------------------------------------------------------------
// A section's level scale is admin-managed, so a stored pick can carry a
// level its section no longer offers (the admin changed or removed the
// scale, or this device holds an older copy). Such a pick showed no
// selected level chip, was sent back unchanged, and the server rejected the
// whole save with nothing to tell the talent why. Picks are normalized
// before they are shown or saved, so a save is always valid.
// =============================================================================

type SkillIndex = ReadonlyMap<string, SkillIndexEntry>;

/**
 * A level that is valid for `scale`: the level itself when it is on the
 * scale, else the scale's first (lowest) level; nothing when the section has
 * no scale. No level stays no level — the level is optional.
 */
export function normalizeSkillLevel(
  level: string | undefined,
  scale: SkillLevelScale | null,
): string | undefined {
  if (level === undefined) return undefined;
  if (scale === null) return undefined;
  const ladder = SKILL_LEVELS[scale].ar;
  return ladder.includes(level) ? level : ladder[0];
}

/**
 * Picks with every level made valid for its skill's current scale. Values
 * the taxonomy does not know (legacy free text) are left as they are.
 * Returns `picks` itself when nothing needed fixing, so it is memo-stable.
 */
export function normalizeSkillPicks(picks: readonly SkillPick[], index: SkillIndex): SkillPick[] {
  let changed = false;
  const next = picks.map((pick) => {
    const entry = index.get(pick.skill);
    if (!entry || pick.level === undefined) return pick;
    const level = normalizeSkillLevel(pick.level, entry.levels);
    if (level === pick.level) return pick;
    changed = true;
    return level === undefined ? { skill: pick.skill } : { ...pick, level };
  });
  return changed ? next : (picks as SkillPick[]);
}

/**
 * The unlisted picks a picker has shown, in first-seen order. New unlisted
 * values join at the end; a seen entry follows the pick's latest level while
 * it is still picked, so unticking and re-ticking restores the level the
 * talent last chose, not the one first seen. Returns `seen` itself when
 * nothing changed (safe to compare before a render-time state update).
 */
export function rememberUnlistedPicks(
  seen: readonly SkillPick[],
  unlisted: readonly string[],
  picks: readonly SkillPick[],
): readonly SkillPick[] {
  const bySkill = new Map(picks.map((pick) => [pick.skill, pick]));
  let changed = false;
  const updated = seen.map((entry) => {
    const current = bySkill.get(entry.skill);
    if (!current || current.level === entry.level) return entry;
    changed = true;
    return current;
  });
  const known = new Set(seen.map((entry) => entry.skill));
  const added = [...new Set(unlisted)].flatMap((skill) => {
    const pick = bySkill.get(skill);
    return !known.has(skill) && pick ? [pick] : [];
  });
  if (added.length > 0) changed = true;
  return changed ? [...updated, ...added] : seen;
}
