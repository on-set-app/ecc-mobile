import {
  ProfileTabValues,
  type BrandCategory,
  type ProfileTab,
  type TalentCategory,
} from '../enums';

// =============================================================================
// Talent profile phase — shared vocabulary (backend contract draft 1,
// "Shared vocabulary"). Mirror of ecc-backend src/shared/taxonomy/profile.ts:
// the work-type tabs, brand categories, the "Not open to" chips and the
// readiness checklist per tab. Display strings for the brand categories live
// here (both languages, as the contract sends them); the chips store
// canonical Arabic values with English display labels, like fears and
// lookChanges in ./attributes.ts.
// =============================================================================

/**
 * Each category's tab; null for the types with no tab yet (CONTENT_CREATOR,
 * VOICE_OVER). Retired categories (DANCER, SINGER, PRESENTER, PROMOTER) are
 * not TalentCategory values, so talentTabs() gives them no tab either.
 */
export const CATEGORY_TAB: Readonly<Record<TalentCategory, ProfileTab | null>> = {
  ACTOR: 'ACTING',
  EXTRA: 'ACTING',
  COMMERCIAL_TALENT: 'COMMERCIAL',
  MODEL: 'MODELING',
  FASHION_MODEL: 'MODELING',
  BEAUTY_MODEL: 'MODELING',
  FITNESS_MODEL: 'MODELING',
  PARTS_MODEL: 'MODELING',
  CONTENT_CREATOR: null,
  VOICE_OVER: null,
};

/** The distinct tabs a talent's categories open, in tab order. */
export function talentTabs(categories: readonly string[]): ProfileTab[] {
  const picked = new Set<ProfileTab | null | undefined>(
    categories.map((category) => CATEGORY_TAB[category as TalentCategory]),
  );
  return ProfileTabValues.filter((tab) => picked.has(tab));
}

/** Brand category labels, as the contract fixes them. */
export const BRAND_CATEGORY_LABELS: Readonly<
  Record<BrandCategory, { readonly en: string; readonly ar: string }>
> = {
  FOOD_DRINKS: { en: 'Food & drinks', ar: 'الأغذية والمشروبات' },
  TELECOM: { en: 'Telecom', ar: 'الاتصالات' },
  BANKING: { en: 'Banking', ar: 'الخدمات المصرفية' },
  CARS: { en: 'Cars', ar: 'السيارات' },
  BEAUTY: { en: 'Beauty', ar: 'التجميل' },
  FASHION: { en: 'Fashion', ar: 'الأزياء' },
  TECH: { en: 'Tech', ar: 'التكنولوجيا' },
  OTHER: { en: 'Other', ar: 'أخرى' },
};

/**
 * A brand category's label. Responses aren't parsed at runtime, so a
 * category a newer server adds reads as OTHER instead of crashing.
 */
export function brandCategoryLabelFor(category: string, lang: 'en' | 'ar'): string {
  const labels = Object.prototype.hasOwnProperty.call(BRAND_CATEGORY_LABELS, category)
    ? BRAND_CATEGORY_LABELS[category as BrandCategory]
    : BRAND_CATEGORY_LABELS.OTHER;
  return labels[lang];
}

/** "Not open to" chips: canonical Arabic values (stored as sent). */
export const NOT_OPEN_TO_CHIPS = [
  'إعلانات كحوليات',
  'مايوه',
  'مشاهد تدخين',
  'مشاهد قبلات',
  'محتوى ديني',
  'محتوى سياسي',
] as const;
export type NotOpenToChip = (typeof NOT_OPEN_TO_CHIPS)[number];

export const NOT_OPEN_TO_CHIP_LABELS_EN: Readonly<Record<NotOpenToChip, string>> = {
  'إعلانات كحوليات': 'Alcohol ads',
  مايوه: 'Swimwear',
  'مشاهد تدخين': 'Smoking scenes',
  'مشاهد قبلات': 'Kissing scenes',
  'محتوى ديني': 'Religious content',
  'محتوى سياسي': 'Political content',
};

export function isNotOpenToChip(value: string): value is NotOpenToChip {
  return (NOT_OPEN_TO_CHIPS as readonly string[]).includes(value);
}

/**
 * The readiness checklist of each tab, in checklist order (contract B4). The
 * server computes `done` per item; the app only words them.
 */
export const READINESS_ITEMS = {
  ACTING: ['playing_age', 'showreel', 'credit', 'training'],
  COMMERCIAL: ['natural_photos', 'look_changes', 'recent_brands', 'not_open_to'],
  MODELING: ['model_kind', 'sizes', 'digitals', 'measurements'],
} as const satisfies Readonly<Record<ProfileTab, readonly string[]>>;

export type ReadinessItemKey = (typeof READINESS_ITEMS)[ProfileTab][number];

export const READINESS_ITEM_KEYS: readonly ReadinessItemKey[] = ProfileTabValues.flatMap(
  (tab) => READINESS_ITEMS[tab],
);

export function isReadinessItemKey(value: string): value is ReadinessItemKey {
  return (READINESS_ITEM_KEYS as readonly string[]).includes(value);
}
