import { TALENT_CATEGORIES_MAX } from '../shared/constants/talent';
import {
  ANY_MODELING_CATEGORY,
  LEGACY_TALENT_CATEGORY_MAP,
  MODELING_TALENT_CATEGORIES,
  PICKABLE_TALENT_CATEGORIES,
  TalentCategoryValues,
  TalentPromptValues,
  type ModelingTalentCategory,
  type TalentCategory,
  type TalentPrompt,
} from '../shared/enums';

// =============================================================================
// Talent types (round 4 set 3, B1; docs/round-4/SET3-CONTRACT.md §1), shown
// as the design's 5.
// -----------------------------------------------------------------------------
// What each category picker offers, how a stored value is shown, how the app
// tells a set-3 server from an older one, and the two one-time prompts'
// answers. Pure, so every rule is testable without a render harness.
// =============================================================================

// ---------------------------------------------------------------------------
// The design's 5 (owner decision, 2026-12): the single source of truth
// ---------------------------------------------------------------------------

/**
 * The design's 5 talent categories, in the design's order: Actor,
 * Commercial Talent, Model, Content Creator, Voice Talent. Model is the
 * server's MODEL ("any modeling type", §1.2); the kind (fashion, beauty,
 * fitness, parts) is a detail asked on the profile, never in sign-up.
 */
export const FIVE_TALENT_CATEGORIES = [
  'ACTOR',
  'COMMERCIAL_TALENT',
  ANY_MODELING_CATEGORY,
  'CONTENT_CREATOR',
  'VOICE_OVER',
] as const satisfies readonly TalentCategory[];

/**
 * THE switch. True: every picker offers the 5 and every screen folds a
 * stored value into them (the four modeling types → Model, EXTRA → Actor).
 * False: back to the set-3 nine, with no fold beyond the four legacy values.
 * Every rule below reads this one constant.
 */
export const SHOW_FIVE_TALENT_CATEGORIES: boolean = true;

/** The picker list either way the switch is set (exported for tests). */
export function talentCategoryChoicesFor(five: boolean): readonly TalentCategory[] {
  return five ? FIVE_TALENT_CATEGORIES : PICKABLE_TALENT_CATEGORIES;
}

/** What every category picker offers (sign-up, profile, role builder, filters). */
export const TALENT_CATEGORY_CHOICES: readonly TalentCategory[] =
  talentCategoryChoicesFor(SHOW_FIVE_TALENT_CATEGORIES);

/** The four legacy inputs, folded as the server folds them. */
const LEGACY_FOLD: ReadonlyMap<string, TalentCategory> = new Map(Object.entries(LEGACY_TALENT_CATEGORY_MAP));

/** The stored values the 5 fold away: the modeling types and EXTRA. */
const FOLDED_INTO_FIVE: ReadonlyMap<string, TalentCategory> = new Map<string, TalentCategory>([
  ['FASHION_MODEL', ANY_MODELING_CATEGORY],
  ['BEAUTY_MODEL', ANY_MODELING_CATEGORY],
  ['FITNESS_MODEL', ANY_MODELING_CATEGORY],
  ['PARTS_MODEL', ANY_MODELING_CATEGORY],
  ['EXTRA', 'ACTOR'],
]);

/**
 * The read-time fold: the category a stored value is shown as. The four
 * legacy values fold as the server folds them (DANCER/SINGER → Commercial
 * Talent, PRESENTER/PROMOTER → Content Creator); with the 5 on, the modeling
 * types fold to Model and EXTRA to Actor. The stored value is never
 * rewritten by showing it. A value this build does not know is kept as sent.
 */
export function displayTalentCategory(value: TalentCategory): TalentCategory;
export function displayTalentCategory(value: string): string;
export function displayTalentCategory(value: string): string {
  return foldTalentCategory(value, SHOW_FIVE_TALENT_CATEGORIES);
}

/** The fold either way the switch is set (exported for tests). */
export function foldTalentCategory(value: string, five: boolean): string {
  const legacy = LEGACY_FOLD.get(value) ?? value;
  return five ? (FOLDED_INTO_FIVE.get(legacy) ?? legacy) : legacy;
}

/** A list of stored values as shown: folded, each once, in first-seen order. */
export function displayTalentCategories(values: readonly TalentCategory[]): TalentCategory[];
export function displayTalentCategories(values: readonly string[]): string[];
export function displayTalentCategories(values: readonly string[]): string[] {
  const out: string[] = [];
  for (const value of values) {
    const shown = displayTalentCategory(value);
    if (!out.includes(shown)) out.push(shown);
  }
  return out;
}

type Translate = (key: string, options?: Record<string, unknown>) => string;

/** A stored category in words ("Actor", "Model"…), after the fold. */
export function talentCategoryLabel(t: Translate, value: string): string {
  const shown = displayTalentCategory(value);
  return t(`projects.role.categoryOptions.${shown}`, { defaultValue: shown });
}

// --- Picking over stored values ----------------------------------------------
// A picker shows the 5 but edits what is stored: a held value it folds away
// (FASHION_MODEL, EXTRA) stays as stored until its shown category is
// unpicked, so a save never loses a modeling kind or rewrites an old row.

/** Whether a shown category is picked, given the stored values. */
export function isCategoryPicked(held: readonly string[], shown: string): boolean {
  return held.some((value) => displayTalentCategory(value) === shown);
}

/** Multi-pick: unpick drops every stored value shown as it; pick adds it. */
export function toggleCategoryPick<T extends string>(held: readonly T[], shown: T): T[] {
  return isCategoryPicked(held, shown)
    ? held.filter((value) => displayTalentCategory(value) !== shown)
    : [...held, shown];
}

/** Single pick (a role): tapping the shown category of the held value keeps it as stored. */
export function pickOneCategory<T extends string>(held: T | null | undefined, shown: T): T {
  return held != null && displayTalentCategory(held) === shown ? held : shown;
}

/** A single-choice filter chip: tapping the applied one clears it. */
export function toggleCategoryFilter<T extends string>(current: T | undefined, shown: T): T | undefined {
  return current !== undefined && displayTalentCategory(current) === shown ? undefined : shown;
}

/**
 * The `category` a search sends (GET /discover/roles, GET /talents: one
 * value each). The shown category, so an old applied filter (FASHION_MODEL,
 * EXTRA) searches what its chip says. Model is sent as MODEL, which the
 * server matches against MODEL and every modeling type (§1.2).
 */
export function talentCategoryFilterValue(value: TalentCategory): TalentCategory;
export function talentCategoryFilterValue(value: string): string;
export function talentCategoryFilterValue(value: string): string {
  return displayTalentCategory(value);
}

/**
 * Which server the app talks to, as far as talent types go:
 *   set3     — GET/PATCH /talents/me carried `pendingPrompts` (§1.3);
 *   pre-set3 — it answered without the key (§1.4): offer only the types it
 *              knows, no prompts;
 *   unknown  — no own-profile read yet.
 *
 * LIMIT: the old-server fallback covers only talent screens after the app
 * has read the talent's own profile (Edit profile, Today, the role filter
 * sheet once Today or Edit profile has loaded). Sign-up (no profile exists
 * yet) and every producer screen (no own talent profile) always offer
 * TALENT_CATEGORY_CHOICES and rely on the backend deploying set 3 before this build ships
 * (SET3-CONTRACT Rules: deploy order); against an older server a new type
 * picked there is refused with a 400.
 */
export type TalentTypesServer = 'set3' | 'pre-set3' | 'unknown';

/** §1.4: a missing `pendingPrompts` on the owner's profile = pre-set-3 server. */
export function talentTypesServerOf(profile: { readonly pendingPrompts?: unknown }): TalentTypesServer {
  return Array.isArray(profile.pendingPrompts) ? 'set3' : 'pre-set3';
}

/** The five types a pre-set-3 server knows, in the nine's picker order. */
export const PRE_SET3_TALENT_CATEGORIES = [
  'ACTOR',
  'COMMERCIAL_TALENT',
  'CONTENT_CREATOR',
  'EXTRA',
  ANY_MODELING_CATEGORY,
] as const satisfies readonly TalentCategory[];

/**
 * The categories a picker shows: TALENT_CATEGORY_CHOICES (on a pre-set-3
 * server, those it knows). A value already held that the picker doesn't
 * show, even after the fold (MODEL with the nine, or a value from a server
 * ahead of this build), is listed after them so it stays visible and can
 * be removed, but it is never offered otherwise (§1.2).
 */
export function offeredCategories(
  server: TalentTypesServer,
  held: readonly string[] = [],
): TalentCategory[] {
  const preSet3: readonly string[] = PRE_SET3_TALENT_CATEGORIES;
  const base: readonly string[] =
    server !== 'pre-set3'
      ? TALENT_CATEGORY_CHOICES
      : SHOW_FIVE_TALENT_CATEGORIES
        ? TALENT_CATEGORY_CHOICES.filter((value) => preSet3.includes(value))
        : PRE_SET3_TALENT_CATEGORIES;
  const shown = displayTalentCategories(held);
  const extra = shown.filter((value) => !base.includes(value));
  // An unknown value is carried as-is and labelled by its wire value.
  return [...base, ...extra] as TalentCategory[];
}

/**
 * The categories the setup's "What do you do?" step lists, in order: the one
 * place that list comes from. It is the design's five (TALENT_CATEGORY_CHOICES
 * while SHOW_FIVE_TALENT_CATEGORIES is on): Actor, Model, Commercial Talent,
 * Content Creator and Voice Talent. The kind of modeling is asked later, on
 * the profile; Extra is never offered and a stored Extra shows as Actor.
 */
export const SETUP_TALENT_CATEGORIES: readonly TalentCategory[] = TALENT_CATEGORY_CHOICES;

/** The "Max N" a picker states: never more than it offers. */
export function categoryPickCap(offered: readonly string[]): number {
  return Math.min(TALENT_CATEGORIES_MAX, offered.length);
}

/** Whether a value is one this build knows (else it is shown by its wire value). */
export function isKnownTalentCategory(value: string): value is TalentCategory {
  return (TalentCategoryValues as readonly string[]).includes(value);
}

/**
 * The categories the input schema can check: the known ones. A value from a
 * server ahead of this build isn't in this build's enum, but that server
 * accepts it, so Edit profile sends it back untouched and validates only
 * the rest. Undefined when nothing is left to check (the "at least one"
 * rule is the screen's own check).
 */
export function categoriesToValidate(
  categories: readonly string[],
): TalentCategory[] | undefined {
  const known = categories.filter(isKnownTalentCategory);
  return known.length > 0 ? known : undefined;
}

// ---------------------------------------------------------------------------
// One-time prompts (§1.3)
// ---------------------------------------------------------------------------

/**
 * The prompts to show, in a fixed order. None on a pre-set-3 server (no
 * key). Unknown prompt names are skipped. Each is also checked against the
 * categories, so a card goes the moment its answer is saved even if a stale
 * list still names it.
 */
export function visibleTalentPrompts(profile: {
  readonly pendingPrompts?: readonly string[];
  readonly categories: readonly string[];
}): TalentPrompt[] {
  const pending = profile.pendingPrompts;
  if (!Array.isArray(pending)) return [];
  return TalentPromptValues.filter((prompt) => {
    if (!pending.includes(prompt)) return false;
    if (prompt === 'MODELING_KIND') return profile.categories.includes(ANY_MODELING_CATEGORY);
    return !profile.categories.includes('VOICE_OVER');
  });
}

/** The modeling types the "which kind?" card offers, in picker order. */
export const MODELING_KIND_OPTIONS: readonly ModelingTalentCategory[] = MODELING_TALENT_CATEGORIES;

/**
 * The kind of modeling as a detail on the profile (Work types, under
 * Model): offered with the 5 on a set-3 server, the only one that takes the
 * four types. None otherwise: with the nine they are categories of their own.
 */
export function modelingKindsOffered(server: TalentTypesServer): readonly ModelingTalentCategory[] {
  return SHOW_FIVE_TALENT_CATEGORIES && server === 'set3' ? MODELING_KIND_OPTIONS : [];
}

/** The i18n key of a modeling kind's words; MODEL alone reads "Any kind". */
export function modelingKindLabelKey(kind: string): string {
  return `profile.modelingKind.${kind}`;
}

/**
 * Pick or drop one modeling kind, the way MODELING_KIND is answered: the
 * first kind replaces MODEL in place; dropping the last kind puts MODEL
 * back in its place, so the talent stays a Model.
 */
export function toggleModelingKind<T extends string>(categories: readonly T[], kind: ModelingTalentCategory): T[] {
  const isKind = (value: string) => (MODELING_TALENT_CATEGORIES as readonly string[]).includes(value);
  const out: string[] = [];
  const push = (value: string) => {
    if (!out.includes(value)) out.push(value);
  };
  if (!categories.includes(kind as T)) {
    for (const value of categories) push(value === ANY_MODELING_CATEGORY ? kind : value);
    push(kind);
    return out as T[];
  }
  const othersLeft = categories.some((value) => value !== kind && isKind(value));
  for (const value of categories) {
    if (value === kind) {
      if (!othersLeft) push(ANY_MODELING_CATEGORY);
    } else push(value);
  }
  return out as T[];
}

/**
 * MODELING_KIND's answer: the categories with MODEL replaced, in its place,
 * by the chosen modeling types (already-held ones aren't repeated). Null
 * when nothing was chosen: the card asks for at least one.
 */
export function answerModelingKind(
  categories: readonly TalentCategory[],
  chosen: readonly ModelingTalentCategory[],
): TalentCategory[] | null {
  const picks = MODELING_KIND_OPTIONS.filter((type) => chosen.includes(type));
  if (picks.length === 0) return null;
  const out: TalentCategory[] = [];
  const push = (value: TalentCategory) => {
    if (!out.includes(value)) out.push(value);
  };
  for (const value of categories) {
    if (value === ANY_MODELING_CATEGORY) picks.forEach(push);
    else push(value);
  }
  // MODEL already gone (answered on another device): still add the picks.
  picks.forEach(push);
  return out;
}

/** VOICE_ACTING_BACK's answer: the categories plus VOICE_OVER. */
export function addVoiceActing(categories: readonly TalentCategory[]): TalentCategory[] {
  return categories.includes('VOICE_OVER') ? [...categories] : [...categories, 'VOICE_OVER'];
}
