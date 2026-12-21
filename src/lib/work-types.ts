import { UpdateTalentProfileInput, type TabReadinessView } from '../shared/dto/talent';
import { ProfileTabValues, type ProfileTab, type TalentCategory } from '../shared/enums';
import { CATEGORY_TAB, READINESS_ITEMS, talentTabs, type ReadinessItemKey } from '../shared/taxonomy/profile';
import type { FormCheck, ProfilePatch } from './profile-field-forms';
import { categoriesToValidate } from './talent-types';

// =============================================================================
// The Work types screen (WorkTypes board, brief decision 1): the talent picks
// up to 3 work types — the profile tabs Acting, Commercial and Modeling —
// and the kinds inside each (Actor / Extra; Commercial talent; Fashion,
// Beauty, Fitness, Parts model). Content creator and Voice over have no tab
// yet: they can be picked and show on the profile's type line. What is
// saved is the categories list (PATCH /talents/me). Pure, so it is tested.
// =============================================================================

/** At most this many work types (tabs). */
export const WORK_TYPES_MAX = 3;

export interface WorkTypeGroup {
  readonly tab: ProfileTab;
  /** The kinds the picker offers for this tab, in picker order. */
  readonly kinds: readonly string[];
}

/**
 * The offered categories (offeredCategories: the nine, the old five on an
 * older server, plus whatever the profile holds) grouped by tab, in tab
 * order; the rest (no tab, or unknown to this build) after them.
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

/** Whether another work type can be checked. */
export function canCheckWorkType(draft: WorkTypesDraft): boolean {
  return draft.tabs.length < WORK_TYPES_MAX;
}

/**
 * Check or uncheck a work type. Checking one with a single kind picks it
 * (Commercial → Commercial talent); unchecking drops its kinds.
 */
export function toggleWorkType(draft: WorkTypesDraft, group: WorkTypeGroup): WorkTypesDraft {
  if (draft.tabs.includes(group.tab)) {
    return {
      tabs: draft.tabs.filter((tab) => tab !== group.tab),
      categories: draft.categories.filter((category) => !group.kinds.includes(category)),
    };
  }
  if (!canCheckWorkType(draft)) return draft;
  const only = group.kinds.length === 1 ? group.kinds : [];
  return {
    tabs: inTabOrder([...draft.tabs, group.tab]),
    categories: [...draft.categories, ...only.filter((kind) => !draft.categories.includes(kind))],
  };
}

/** Pick or drop one kind (inside a checked work type, or one with no tab). */
export function toggleWorkTypeKind(draft: WorkTypesDraft, kind: string): WorkTypesDraft {
  const picked = draft.categories.includes(kind);
  return {
    tabs: draft.tabs,
    categories: picked ? draft.categories.filter((category) => category !== kind) : [...draft.categories, kind],
  };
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
 * when the server has none for it yet (a type checked here but not saved,
 * or a server before readiness): the screen says it shows after saving.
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
