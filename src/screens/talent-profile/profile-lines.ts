import type { TFunction } from 'i18next';

import { locationLabel } from '@/src/lib/location-labels';
import { TRUST_LADDER_MAX } from '@/src/shared/constants/trust';
import type { TalentPublicView } from '@/src/shared/dto/talent';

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

// Skill and level labels moved to src/lib/skill-labels.ts (production round
// 3): they read the live, admin-managed taxonomy.
