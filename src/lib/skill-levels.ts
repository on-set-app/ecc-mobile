// Relative imports: jest's logic project resolves no path aliases.
import {
  BUNDLED_SKILL_LEVEL_SCALES,
  SkillLevelScaleValues,
  type SkillLevelEntry,
  type SkillLevelScaleEntry,
} from '../shared/taxonomy/skill-taxonomy';
import type { SkillLevelScale } from '../shared/taxonomy/skills';

// =============================================================================
// Skill level ladders (round 4 set 3, B2 — SET3-CONTRACT §2.2).
// -----------------------------------------------------------------------------
// Level labels are data: a set-3 server sends every scale (LANG, PRO,
// BACKGROUND, LICENCE) in the taxonomy's `levelScales`, lowest → highest.
// A pick stores the level's `value` (permanent; Arabic). The ladder a screen
// shows for a scale is:
//   1. the server's levels for that scale, when it sends at least one;
//   2. else the bundled ladder (SKILL_LEVELS) — a pre-set-3 server sends no
//      `levelScales`, and BACKGROUND/LICENCE fall back to the wording agreed
//      with the backend (على دراية · اشتغلت فيه · مؤهل; بتعلم · معايا رخصة · محترف).
// A level the ladder does not hold renders as stored.
//
// UX phase B3a: a level that left its ladder stays in the server's `levels`
// (so a save keeps it and it keeps its label) and is named in the optional
// `legacyLevels`. It is flagged `legacy` here: pickers and role or search
// criteria offer only the current rungs (pickerSkillLevels, currentSkillLevels).
// =============================================================================

export type SkillLevelOption = SkillLevelEntry & {
  /** B3a: a legacy level — valid when stored, never offered. */
  readonly legacy?: true;
};
export type SkillLevelLadders = Readonly<Record<SkillLevelScale, readonly SkillLevelOption[]>>;

type Lang = 'ar' | 'en';

/**
 * Sections on these scales keep a stored level when a save leaves `level`
 * out, so "no level" must be sent as null to clear one (§2.2).
 */
export const SKILL_SCALES_KEEPING_ABSENT_LEVEL: readonly SkillLevelScale[] = [
  'BACKGROUND',
  'LICENCE',
  'STUNT',
  'ACCENT',
];

function laddersFrom(scales: readonly SkillLevelScaleEntry[]): Partial<Record<SkillLevelScale, SkillLevelOption[]>> {
  const ladders: Partial<Record<SkillLevelScale, SkillLevelOption[]>> = {};
  for (const scale of scales) {
    // The first entry for a scale wins; a repeated value is listed once.
    if (ladders[scale.key] || scale.levels.length === 0) continue;
    const seen = new Set<string>();
    const legacy = new Set((scale.legacyLevels ?? []).map((level) => level.value));
    ladders[scale.key] = scale.levels
      .filter((level) => {
        if (seen.has(level.value)) return false;
        seen.add(level.value);
        return true;
      })
      .map((level) => (legacy.has(level.value) ? { ...level, legacy: true } : level));
  }
  return ladders;
}

const BUNDLED = laddersFrom(BUNDLED_SKILL_LEVEL_SCALES);

function complete(ladders: Partial<Record<SkillLevelScale, SkillLevelOption[]>>): SkillLevelLadders {
  const result = {} as Record<SkillLevelScale, readonly SkillLevelOption[]>;
  for (const key of SkillLevelScaleValues) result[key] = ladders[key] ?? BUNDLED[key] ?? [];
  return result;
}

/** The bundled ladders (SKILL_LEVELS), for every scale. */
export const BUNDLED_SKILL_LEVEL_LADDERS: SkillLevelLadders = complete(BUNDLED);

/** Every scale's ladder: the server's where it sends one, else the bundled one. */
export function skillLevelLadders(levelScales: readonly SkillLevelScaleEntry[] | undefined): SkillLevelLadders {
  if (!levelScales || levelScales.length === 0) return BUNDLED_SKILL_LEVEL_LADDERS;
  return complete(laddersFrom(levelScales));
}

/** The stored values a scale accepts, lowest first. */
export function skillLevelValues(ladders: SkillLevelLadders, scale: SkillLevelScale): string[] {
  return ladders[scale].map((level) => level.value);
}

/** A stored level's label on `scale`; a level the ladder does not hold renders as stored. */
export function skillLevelOptionLabel(
  ladders: SkillLevelLadders,
  scale: SkillLevelScale | null,
  level: string,
  lang: Lang,
): string {
  if (!scale) return level;
  return ladders[scale].find((option) => option.value === level)?.label[lang] ?? level;
}

/** The current rungs of a scale, lowest first: what a role or a search may ask for. */
export function currentSkillLevels(ladders: SkillLevelLadders, scale: SkillLevelScale): SkillLevelOption[] {
  return ladders[scale].filter((level) => level.legacy !== true);
}

/**
 * The levels a talent's picker offers on `scale`: the current rungs, plus the
 * pick's own legacy level (in its place) so the stored answer still shows as
 * chosen until the talent changes it.
 */
export function pickerSkillLevels(
  ladders: SkillLevelLadders,
  scale: SkillLevelScale,
  selected?: string,
): SkillLevelOption[] {
  return ladders[scale].filter((level) => level.legacy !== true || level.value === selected);
}
