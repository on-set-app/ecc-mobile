import {
  ANY_MODELING_CATEGORY,
  MODELING_TALENT_CATEGORIES,
  type ProfileTab as WorkTypeTab,
  type TalentCategory,
} from '../shared/enums';
import { talentTabs } from '../shared/taxonomy/profile';

// =============================================================================
// Profile tabs on screen (talent profile phase, decision 1).
// -----------------------------------------------------------------------------
// One profile per talent: Overview always, then one tab per WORK TYPE the
// talent picked, never one per category. Which categories open which tab is
// the shared vocabulary's (CATEGORY_TAB / talentTabs in
// src/shared/taxonomy/profile.ts, the same mapping the server ranks on);
// this file only adds Overview in front. Pure: no React.
// =============================================================================

export type { WorkTypeTab };

export const ProfileTabs = {
  Overview: 'OVERVIEW',
  Acting: 'ACTING',
  Commercial: 'COMMERCIAL',
  Modeling: 'MODELING',
} as const satisfies Record<string, WorkTypeTab | 'OVERVIEW'>;

/** A tab on the profile screen: Overview or one of the work-type tabs. */
export type ProfileScreenTab = (typeof ProfileTabs)[keyof typeof ProfileTabs];

/** Overview first, then the talent's own work-type tabs, in tab order. */
export function profileTabs(categories: readonly TalentCategory[]): ProfileScreenTab[] {
  return [ProfileTabs.Overview, ...talentTabs(categories)];
}

/** i18n key of a tab's label. */
export const PROFILE_TAB_LABEL_KEYS: Readonly<Record<ProfileScreenTab, string>> = {
  OVERVIEW: 'profile.tabs.overview',
  ACTING: 'profile.tabs.acting',
  COMMERCIAL: 'profile.tabs.commercial',
  MODELING: 'profile.tabs.modeling',
};

/**
 * The selected tab, kept when the talent still has it; Overview otherwise
 * (a category removed in the editor takes its tab with it).
 */
export function resolveProfileTab(
  selected: ProfileScreenTab,
  tabs: readonly ProfileScreenTab[],
): ProfileScreenTab {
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
