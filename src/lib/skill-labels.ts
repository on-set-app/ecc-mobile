// Relative imports: jest's logic project resolves no path aliases.
import {
  skillLabelFromIndex,
  type LocalizedLabelView,
  type SkillIndexEntry,
  type SkillTaxonomyView,
} from '../shared/taxonomy/skill-taxonomy';
import { SKILL_LEVELS } from '../shared/taxonomy/skills';

import type { SkillTaxonomySnapshot } from './skill-taxonomy-store';

// =============================================================================
// Skill display labels from the live taxonomy (production round 3).
// -----------------------------------------------------------------------------
// Stored values never change; their labels are admin-managed. Every label a
// screen shows goes through the taxonomy snapshot (useSkillTaxonomy), so an
// admin relabel reaches every screen on the next refresh. A value the
// taxonomy does not know renders as stored — never throw on old data.
// Archived skills stay in the index, so a stored archived pick keeps its
// label.
// =============================================================================

type Lang = 'ar' | 'en';
type SkillIndex = ReadonlyMap<string, SkillIndexEntry>;

/** Stored values → labels in the UI language, in order. */
export function skillLabels(index: SkillIndex, values: readonly string[], lang: Lang): string[] {
  return values.map((value) => skillLabelFromIndex(index, value, lang));
}

/**
 * Localized proficiency level. Levels are STORED as the canonical Arabic
 * string; English maps by index on the skill's current scale. Unknown values
 * pass through as stored.
 */
export function skillLevelLabel(
  index: SkillIndex,
  skill: string,
  level: string | undefined,
  lang: Lang,
): string | undefined {
  if (!level) return undefined;
  if (lang === 'ar') return level;
  const scale = index.get(skill)?.levels;
  if (!scale) return level;
  const position = SKILL_LEVELS[scale].ar.indexOf(level);
  return position >= 0 ? SKILL_LEVELS[scale].en[position] : level;
}

/** Lower-cased English label → its labels, built once per taxonomy copy. */
const englishLookups = new WeakMap<SkillTaxonomyView, ReadonlyMap<string, LocalizedLabelView>>();

function englishLookup(taxonomy: SkillTaxonomyView): ReadonlyMap<string, LocalizedLabelView> {
  const cached = englishLookups.get(taxonomy);
  if (cached) return cached;
  const map = new Map<string, LocalizedLabelView>();
  for (const group of taxonomy.groups) {
    // A legacy row may name a whole group ("driving" → السواقة).
    map.set(group.name.en.toLowerCase(), group.name);
    for (const section of group.sections) {
      for (const skill of section.skills) map.set(skill.label.en.toLowerCase(), skill.label);
    }
  }
  englishLookups.set(taxonomy, map);
  return map;
}

/**
 * Skill label in the UI language. Known values (archived included) map
 * through the taxonomy; legacy rows stored in English ("horseback riding")
 * are matched to their taxonomy entry so an Arabic screen shows "ركوب خيل",
 * not English. Anything unmatched passes through as stored.
 */
export function displaySkill(snapshot: SkillTaxonomySnapshot, value: string, lang: Lang): string {
  const entry = snapshot.index.get(value);
  if (entry) return entry.label[lang];
  const match = englishLookup(snapshot.taxonomy).get(value.trim().toLowerCase());
  return match ? match[lang] : value;
}
