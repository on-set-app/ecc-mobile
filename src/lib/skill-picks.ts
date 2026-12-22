// Relative imports: jest's logic project resolves no path aliases.
import type { SkillPick } from '../shared/dto/talent';
import type { SkillIndexEntry } from '../shared/taxonomy/skill-taxonomy';
import type { SkillLevelScale } from '../shared/taxonomy/skills';

import {
  SKILL_SCALES_KEEPING_ABSENT_LEVEL,
  skillLevelValues,
  type SkillLevelLadders,
} from './skill-levels';

// =============================================================================
// Talent skill picks against the live taxonomy (production round 3).
// -----------------------------------------------------------------------------
// A section's level scale is admin-managed, so a stored pick can carry a
// level its section no longer offers (the admin changed or removed the
// scale, or this device holds an older copy). Such a pick showed no
// selected level chip, was sent back unchanged, and the server rejected the
// whole save with nothing to tell the talent why. Picks are normalized
// before they are shown or saved, so a save is always valid.
//
// Round 4 set 3 (B2): ladders come from the taxonomy's `levelScales`
// (skill-levels.ts) and cover BACKGROUND/LICENCE too. A pick may have no
// level on any scale; a server's `level: null` reads as no level. On save,
// skillPicksForSave sends that "no level" as null on the scales in
// SKILL_SCALES_KEEPING_ABSENT_LEVEL (absent would keep the stored level
// there) and as absent elsewhere.
// =============================================================================

type SkillIndex = ReadonlyMap<string, SkillIndexEntry>;

/**
 * A level that is valid for `scale`: the level itself when it is on the
 * scale, else the scale's first (lowest) level; nothing when the section has
 * no scale. No level stays no level — the level is optional.
 */
export function normalizeSkillLevel(
  level: string | null | undefined,
  scale: SkillLevelScale | null,
  ladders: SkillLevelLadders,
): string | undefined {
  if (level === undefined || level === null) return undefined;
  if (scale === null) return undefined;
  const ladder = skillLevelValues(ladders, scale);
  if (ladder.length === 0) return undefined;
  return ladder.includes(level) ? level : ladder[0];
}

/** The level a fresh pick on `scale` starts at: the lowest, or none. */
export function defaultSkillLevel(
  scale: SkillLevelScale | null | undefined,
  ladders: SkillLevelLadders,
): string | undefined {
  return scale ? skillLevelValues(ladders, scale)[0] : undefined;
}

/**
 * Picks with every level made valid for its skill's current scale. Values
 * the taxonomy does not know (legacy free text) are left as they are.
 * Returns `picks` itself when nothing needed fixing, so it is memo-stable.
 */
export function normalizeSkillPicks(
  picks: readonly SkillPick[],
  index: SkillIndex,
  ladders: SkillLevelLadders,
): SkillPick[] {
  let changed = false;
  const next = picks.map((pick) => {
    if (pick.level === undefined) return pick;
    // A server's null is "no level": held in state as an absent level.
    if (pick.level === null) {
      changed = true;
      return { skill: pick.skill };
    }
    const entry = index.get(pick.skill);
    if (!entry) return pick;
    const level = normalizeSkillLevel(pick.level, entry.levels, ladders);
    if (level === pick.level) return pick;
    changed = true;
    return level === undefined ? { skill: pick.skill } : { ...pick, level };
  });
  return changed ? next : (picks as SkillPick[]);
}

/**
 * Picks as a save sends them (SET3-CONTRACT §2.2): normalized, and a pick
 * with no level on a BACKGROUND/LICENCE section sends `level: null`, since
 * an absent level keeps the stored one there. Every other pick with no
 * level leaves it out — a pre-set-3 server rejects null, and it has no
 * BACKGROUND/LICENCE sections, so it never gets one. A skill this copy of
 * the taxonomy does not know (or knows on no scale) also leaves it out, so
 * a level the server holds on a scale this copy has not seen yet survives.
 * Likewise a BACKGROUND/LICENCE level that is not on this device's ladder
 * is left out (the display still shows it normalized).
 */
export function skillPicksForSave(
  picks: readonly SkillPick[],
  index: SkillIndex,
  ladders: SkillLevelLadders,
): SkillPick[] {
  const normalized = normalizeSkillPicks(picks, index, ladders);
  return normalized.map((pick, position) => {
    const scale = index.get(pick.skill)?.levels ?? null;
    const keepsAbsent = scale !== null && SKILL_SCALES_KEEPING_ABSENT_LEVEL.includes(scale);
    const stored = picks[position]?.level;
    // BACKGROUND/LICENCE: a level this device's ladder does not hold is left
    // out, not coerced to the lowest, so the server keeps what it stored.
    if (keepsAbsent && typeof stored === 'string' && !skillLevelValues(ladders, scale).includes(stored)) {
      return { skill: pick.skill };
    }
    if (typeof pick.level === 'string') return pick;
    return keepsAbsent ? { skill: pick.skill, level: null } : { skill: pick.skill };
  });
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
