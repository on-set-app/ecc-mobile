import {
  ANY_MODELING_CATEGORY,
  MODELING_TALENT_CATEGORIES,
  type TalentCategory,
} from '../shared/enums';

// =============================================================================
// Profile tabs (talent profile phase, decision 1).
// -----------------------------------------------------------------------------
// One profile per talent: Overview always, then one tab per WORK TYPE the
// talent picked, never one per category. The mapping from the existing
// TalentCategory values:
//   Acting      ACTOR, EXTRA
//   Commercial  COMMERCIAL_TALENT
//   Modeling    MODEL, FASHION_MODEL, BEAUTY_MODEL, FITNESS_MODEL, PARTS_MODEL
// CONTENT_CREATOR and VOICE_OVER show on the type line only (no tab yet).
// The Modeling tab can hold several model kinds. Pure: no React.
// =============================================================================

export const ProfileTabs = {
  Overview: 'overview',
  Acting: 'acting',
  Commercial: 'commercial',
  Modeling: 'modeling',
} as const;

export type ProfileTab = (typeof ProfileTabs)[keyof typeof ProfileTabs];

/** A tab that comes from a work type (everything except Overview). */
export type WorkTypeTab = Exclude<ProfileTab, typeof ProfileTabs.Overview>;

/** Tab order on screen, whatever order the categories were picked in. */
export const WORK_TYPE_TAB_ORDER: readonly WorkTypeTab[] = [
  ProfileTabs.Acting,
  ProfileTabs.Commercial,
  ProfileTabs.Modeling,
];

/** Each category's tab; null for the types that have no tab yet. */
export const CATEGORY_TAB: Readonly<Record<TalentCategory, WorkTypeTab | null>> = {
  ACTOR: ProfileTabs.Acting,
  EXTRA: ProfileTabs.Acting,
  COMMERCIAL_TALENT: ProfileTabs.Commercial,
  MODEL: ProfileTabs.Modeling,
  FASHION_MODEL: ProfileTabs.Modeling,
  BEAUTY_MODEL: ProfileTabs.Modeling,
  FITNESS_MODEL: ProfileTabs.Modeling,
  PARTS_MODEL: ProfileTabs.Modeling,
  CONTENT_CREATOR: null,
  VOICE_OVER: null,
};

/** The work-type tabs a talent's categories open, in screen order. */
export function workTypeTabs(categories: readonly TalentCategory[]): WorkTypeTab[] {
  const picked = new Set(categories.map((category) => CATEGORY_TAB[category]));
  return WORK_TYPE_TAB_ORDER.filter((tab) => picked.has(tab));
}

/** Overview first, then the talent's own work-type tabs. */
export function profileTabs(categories: readonly TalentCategory[]): ProfileTab[] {
  return [ProfileTabs.Overview, ...workTypeTabs(categories)];
}

/**
 * The selected tab, kept when the talent still has it; Overview otherwise
 * (a category removed in the editor takes its tab with it).
 */
export function resolveProfileTab(
  selected: ProfileTab,
  tabs: readonly ProfileTab[],
): ProfileTab {
  return tabs.includes(selected) ? selected : ProfileTabs.Overview;
}

/**
 * "What you model": the specific model kinds, in picker order. MODEL ("any
 * modeling type", not chosen yet) shows only when no specific kind is set.
 */
export function modelKinds(categories: readonly TalentCategory[]): TalentCategory[] {
  const kinds = MODELING_TALENT_CATEGORIES.filter((kind) => categories.includes(kind));
  if (kinds.length > 0) return kinds;
  return categories.includes(ANY_MODELING_CATEGORY) ? [ANY_MODELING_CATEGORY] : [];
}
