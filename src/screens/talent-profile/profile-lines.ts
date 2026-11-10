import type { TFunction } from 'i18next';

import { locationLabel } from '@/src/lib/location-labels';
import { TRUST_LADDER_MAX } from '@/src/shared/constants/trust';
import type { TalentPublicView } from '@/src/shared/dto/talent';
import { isKnownSkill, SKILL_GROUPS, SKILL_LEVELS, skillLabel, skillMeta } from '@/src/shared/taxonomy/skills';

// =============================================================================
// Text lines of the comp card. DESIGN.md: "Lead with the answer" — the
// deciding facts go in ONE line under the name ("Actor · Model · Cairo · 32"),
// and counts go into a sentence ("3 of 4 checks done · rated 4.8 by 3")
// instead of hero-metric blocks or a spec grid of uppercase labels.
// =============================================================================

type Lang = 'en' | 'ar';

/** "Actor · Model · Cairo · 32" — categories, place, age. */
export function leadLine(profile: TalentPublicView, t: TFunction, lang: Lang): string {
  const categories = profile.categories.map((category) =>
    t(`projects.role.categoryOptions.${category}`, { defaultValue: category }),
  );
  const age = profile.age !== null ? String(profile.age) : profile.ageBucket;
  return [...categories, locationLabel(profile.city, profile.governorate, lang), age]
    .filter(Boolean)
    .join(' · ');
}

/** "3 of 4 checks done · rated 4.8 by 3 · 90% recommended". */
export function trustLine(profile: TalentPublicView, t: TFunction): string {
  const parts: string[] = [
    t('profile.checksDone', { n: profile.verifiedCount, max: TRUST_LADDER_MAX }),
  ];
  // Reputation stays hidden until the first rating lands (avg is null at 0).
  if (profile.ratingCount > 0 && profile.ratingAvg !== null) {
    parts.push(
      t('profile.ratedBy', {
        avg: profile.ratingAvg.toFixed(1),
        count: profile.ratingCount,
      }),
    );
  }
  if (profile.recommendPct !== null) {
    parts.push(t('profile.header.recommended', { n: profile.recommendPct }));
  }
  return parts.join(' · ');
}

/**
 * Localized proficiency level. Levels are STORED as the canonical Arabic
 * string; English maps by index on the skill's scale. Unknown values pass
 * through as stored.
 */
export function skillLevelLabel(skill: string, level: string | undefined, lang: Lang): string | undefined {
  if (!level) return undefined;
  if (lang === 'ar') return level;
  const scale = skillMeta(skill)?.levels;
  if (!scale) return level;
  const index = SKILL_LEVELS[scale].ar.indexOf(level);
  return index >= 0 ? SKILL_LEVELS[scale].en[index] : level;
}

/** English label → canonical stored (Arabic) value, for legacy free text. */
const SKILL_VALUE_BY_EN: ReadonlyMap<string, { value: string; en: string }> = (() => {
  const map = new Map<string, { value: string; en: string }>();
  for (const group of SKILL_GROUPS) {
    // A legacy row may name a whole group ("driving" → القيادة).
    map.set(group.name.en.toLowerCase(), { value: group.name.ar, en: group.name.en });
    for (const sub of group.subs) {
      for (const item of sub.items) map.set(item.en.toLowerCase(), { value: item.value, en: item.en });
    }
  }
  return map;
})();

/**
 * Skill label in the UI language. Known values map through the taxonomy;
 * legacy rows stored in English ("horseback riding") are matched to their
 * taxonomy entry so an Arabic screen shows "ركوب خيل", not English.
 * Anything unmatched passes through as stored.
 */
export function displaySkill(value: string, lang: Lang): string {
  if (isKnownSkill(value)) return skillLabel(value, lang);
  const match = SKILL_VALUE_BY_EN.get(value.trim().toLowerCase());
  if (!match) return value;
  return lang === 'ar' ? match.value : match.en;
}
