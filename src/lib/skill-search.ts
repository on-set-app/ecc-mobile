// Relative imports: jest's logic project resolves no path aliases.
import {
  SKILL_GROUPS,
  type SkillGroup,
  type SkillLevelScale,
} from '../shared/taxonomy/skills';

import { normalizeSearchText } from './location-search';

// =============================================================================
// Skill search (production round 2, decision 13) — the pure half of the
// skill pickers (talent sign-up and profile, the role brief).
// -----------------------------------------------------------------------------
// The taxonomy is ~110 items in eight groups; scrolling collapsed groups to
// find "Kickboxing" is the slow path. A search field above the groups finds
// any item by its Arabic value or English label whatever the UI language
// (people type either), folded the same way the location sheet folds place
// names, and lists the matches flat with their group as context.
//
// Also here: which groups an audience sees, and which stored picks a picker
// has no row for (legacy free text, values the taxonomy review retired) —
// those must still render and stay removable.
// =============================================================================

export const SKILL_AUDIENCES = {
  ADULT: 'adult',
  KID: 'kid',
} as const satisfies Record<string, string>;

export type SkillAudience = (typeof SKILL_AUDIENCES)[keyof typeof SKILL_AUDIENCES];

/**
 * The groups an audience picks from, in taxonomy order.
 *   adult — kidOnly groups (School) drop; kidHide items stay (they hide from
 *           kids, not adults)
 *   kid   — kidHide groups and items drop, kidOnly stays; emptied subgroups
 *           and groups are pruned
 */
export function skillGroupsFor(audience: SkillAudience): SkillGroup[] {
  if (audience === SKILL_AUDIENCES.ADULT) {
    return SKILL_GROUPS.filter((group) => group.kidOnly !== true);
  }
  return SKILL_GROUPS.filter((group) => group.kidHide !== true)
    .map((group) => ({
      ...group,
      subs: group.subs
        .map((sub) => ({ ...sub, items: sub.items.filter((item) => item.kidHide !== true) }))
        .filter((sub) => sub.items.length > 0),
    }))
    .filter((group) => group.subs.length > 0);
}

export interface SkillSearchHit {
  /** Canonical stored (Arabic) value. */
  readonly value: string;
  readonly groupId: string;
  readonly groupName: SkillGroup['name'];
  /** The subgroup's title, when it has one ("Combat", "Foreign languages"). */
  readonly subTitle?: { readonly ar: string; readonly en: string };
  /** Present when the item takes a proficiency level. */
  readonly levels?: SkillLevelScale;
  readonly warn: boolean;
}

const ARABIC_ARTICLE = 'ال';

const withoutArticle = (word: string): string =>
  word.startsWith(ARABIC_ARTICLE) && word.length > ARABIC_ARTICLE.length + 1
    ? word.slice(ARABIC_ARTICLE.length)
    : word;

/** Exact name, then a name or word starting with the query, then inside a word. */
const TIER = { EXACT: 0, WORD_START: 1, INSIDE: 2 } as const;
type Tier = (typeof TIER)[keyof typeof TIER];

interface FoldedName {
  readonly full: string;
  readonly words: readonly string[];
}

function foldName(name: string): FoldedName {
  const full = normalizeSearchText(name);
  const words = full.split(' ').filter(Boolean);
  return { full, words: [...new Set([...words, ...words.map(withoutArticle)])] };
}

function tierOf(name: FoldedName, query: string): Tier | null {
  if (name.full === query) return TIER.EXACT;
  if (name.full.startsWith(query) || name.words.some((w) => w.startsWith(query))) {
    return TIER.WORD_START;
  }
  return name.full.includes(query) ? TIER.INSIDE : null;
}

/** The query forms to try: as typed, and without a leading Arabic article. */
function queryForms(rawQuery: string): string[] {
  const full = normalizeSearchText(rawQuery);
  if (!full) return [];
  const bare = full.split(' ').map(withoutArticle).join(' ');
  return bare === full ? [full] : [full, bare];
}

/**
 * Items in `groups` matching `rawQuery` by Arabic value or English label,
 * best tier first and taxonomy order within a tier.
 */
export function searchSkills(rawQuery: string, groups: readonly SkillGroup[]): SkillSearchHit[] {
  const forms = queryForms(rawQuery);
  if (forms.length === 0) return [];

  const scored: { hit: SkillSearchHit; tier: Tier; order: number }[] = [];
  let order = 0;
  for (const group of groups) {
    for (const sub of group.subs) {
      for (const item of sub.items) {
        order += 1;
        const names = [foldName(item.value), foldName(item.en)];
        let best: Tier | null = null;
        for (const name of names) {
          for (const form of forms) {
            const tier = tierOf(name, form);
            if (tier !== null && (best === null || tier < best)) best = tier;
          }
        }
        if (best === null) continue;
        scored.push({
          tier: best,
          order,
          hit: {
            value: item.value,
            groupId: group.id,
            groupName: group.name,
            ...(sub.title ? { subTitle: sub.title } : {}),
            ...(sub.levels ? { levels: sub.levels } : {}),
            warn: item.warn === true,
          },
        });
      }
    }
  }
  return scored.sort((a, b) => a.tier - b.tier || a.order - b.order).map((entry) => entry.hit);
}

/**
 * Stored skill values these groups offer no row for, in stored order, once
 * each: free text written before the taxonomy, values a review retired, or a
 * skill hidden for this audience. A picker lists them separately so they
 * stay visible and removable instead of riding along unseen.
 */
export function unlistedSkills(values: readonly string[], groups: readonly SkillGroup[]): string[] {
  const offered = new Set(
    groups.flatMap((group) => group.subs.flatMap((sub) => sub.items.map((item) => item.value))),
  );
  return [...new Set(values.filter((value) => !offered.has(value)))];
}

/**
 * `seen` plus anything new in `current`, in first-seen order. Keeps an
 * unlisted pick's row on screen after it is unticked, so a slip is undoable.
 */
export function keepSeenInOrder(seen: readonly string[], current: readonly string[]): string[] {
  return [...new Set([...seen, ...current])];
}
