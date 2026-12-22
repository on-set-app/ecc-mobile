import { UpdateTalentProfileInput, type TabReadinessView } from '../shared/dto/talent';
import { ProfileTabValues, type ModelingTalentCategory, type ProfileTab, type TalentCategory } from '../shared/enums';
import { CATEGORY_TAB, READINESS_ITEMS, talentTabs, type ReadinessItemKey } from '../shared/taxonomy/profile';
import type { FormCheck, ProfilePatch } from './profile-field-forms';
import {
  categoriesToValidate,
  displayTalentCategory,
  isCategoryPicked,
  toggleCategoryPick,
  toggleModelingKind,
} from './talent-types';

// =============================================================================
// The Work types screen (WorkTypes board, brief decision 1): the talent picks
// work types — the profile tabs Acting, Commercial and Modeling, so at most
// the board's 3 — from the offered categories (the design's 5: Actor;
// Commercial Talent; Model, with the kind of modeling as an optional detail).
// Content Creator and Voice Talent have no tab yet: they can be picked and
// show on the profile's type line. What is saved is the categories list
// (PATCH /talents/me), with every stored value the picker folds away
// (EXTRA, a modeling type) kept as stored until its category is unpicked.
// Pure, so it is tested.
// =============================================================================

export interface WorkTypeGroup {
  readonly tab: ProfileTab;
  /** The kinds the picker offers for this tab, in picker order. */
  readonly kinds: readonly string[];
}

/**
 * The offered categories (offeredCategories: the design's 5, fewer on an
 * older server, plus whatever the profile holds that they don't show)
 * grouped by tab, in tab order; the rest (no tab, or unknown to this build)
 * after them.
 */
export function workTypeGroups(offered: readonly string[]): {
  readonly tabs: WorkTypeGroup[];
  readonly untabbed: string[];
} {
  const tabOf = (category: string): ProfileTab | null => CATEGORY_TAB[category as TalentCategory] ?? null;
  return {
    tabs: ProfileTabValues.map((tab) => ({ tab, kinds: offered.filter((category) => tabOf(category) === tab) })).filter(
      (group) => group.kinds.length > 0,
    ),
    untabbed: offered.filter((category) => tabOf(category) === null),
  };
}

export interface WorkTypesDraft {
  /** The checked work types, in tab order. */
  readonly tabs: readonly ProfileTab[];
  /** The picked categories (any order; unknown values kept as sent). */
  readonly categories: readonly string[];
}

export function workTypesDraft(categories: readonly string[]): WorkTypesDraft {
  return { tabs: talentTabs(categories), categories: [...categories] };
}

function inTabOrder(tabs: readonly ProfileTab[]): ProfileTab[] {
  return ProfileTabValues.filter((tab) => tabs.includes(tab));
}

/**
 * Check or uncheck a work type. Checking one with a single kind picks it
 * (Commercial → Commercial talent); unchecking drops its kinds.
 */
export function toggleWorkType(draft: WorkTypesDraft, group: WorkTypeGroup): WorkTypesDraft {
  if (draft.tabs.includes(group.tab)) {
    return {
      tabs: draft.tabs.filter((tab) => tab !== group.tab),
      categories: draft.categories.filter((category) => !group.kinds.includes(displayTalentCategory(category))),
    };
  }
  const only = group.kinds.length === 1 ? group.kinds : [];
  return {
    tabs: inTabOrder([...draft.tabs, group.tab]),
    categories: [...draft.categories, ...only.filter((kind) => !isCategoryPicked(draft.categories, kind))],
  };
}

/** Pick or drop one kind (inside a checked work type, or one with no tab). */
export function toggleWorkTypeKind(draft: WorkTypesDraft, kind: string): WorkTypesDraft {
  return { tabs: draft.tabs, categories: toggleCategoryPick(draft.categories, kind) };
}

/**
 * Pick or drop the kind of modeling, the detail under Model (offered by
 * modelingKindsOffered): the first kind takes MODEL's place, dropping the
 * last puts MODEL back, as the server's MODELING_KIND answer does.
 */
export function toggleWorkTypeModelingKind(draft: WorkTypesDraft, kind: ModelingTalentCategory): WorkTypesDraft {
  return { tabs: draft.tabs, categories: toggleModelingKind(draft.categories, kind) };
}

export interface WorkTypesErrors {
  /** Nothing picked at all (a profile needs one type). */
  readonly empty: boolean;
  /** Checked work types with no kind picked. */
  readonly tabsWithoutKind: readonly ProfileTab[];
}

/** The categories write, checked by the shared update schema. */
export function checkWorkTypes(draft: WorkTypesDraft): FormCheck<ProfilePatch, WorkTypesErrors> {
  const tabsWithoutKind = draft.tabs.filter((tab) => !talentTabs(draft.categories).includes(tab));
  const empty = draft.categories.length === 0;
  if (empty || tabsWithoutKind.length > 0) return { ok: false, errors: { empty, tabsWithoutKind } };
  // A value from a server ahead of this build isn't in this build's enum,
  // but that server accepts it: validate the known ones, send them all.
  const parsed = UpdateTalentProfileInput.safeParse({ categories: categoriesToValidate(draft.categories) });
  if (!parsed.success) return { ok: false, errors: { empty: true, tabsWithoutKind: [] } };
  return { ok: true, patch: { ...parsed.data, categories: [...draft.categories] as TalentCategory[] } };
}

export interface WorkTypeChecklist {
  readonly done: number;
  readonly total: number;
  readonly ready: boolean;
  readonly items: readonly { readonly key: ReadinessItemKey; readonly done: boolean }[];
}

/**
 * A checked work type's "ready" checklist, from the owner's readiness. Null
 * when the server has none for it yet: a type checked here but not saved
 * (the screen says it shows after saving), or a server before readiness
 * (the screen shows nothing).
 */
export function workTypeChecklist(
  tab: ProfileTab,
  savedCategories: readonly string[],
  readiness: readonly TabReadinessView[] | undefined,
): WorkTypeChecklist | null {
  if (!talentTabs(savedCategories).includes(tab)) return null;
  const entry = readiness?.find((r) => r.tab === tab);
  if (entry === undefined || entry.total <= 0) return null;
  const items = READINESS_ITEMS[tab].map((key) => ({
    key,
    done: entry.items.find((item) => item.key === key)?.done ?? false,
  }));
  return { done: Math.min(entry.done, entry.total), total: entry.total, ready: entry.ready, items };
}
