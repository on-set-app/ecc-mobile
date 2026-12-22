import { TALENT_CATEGORIES_MAX } from '../shared/constants/talent';
import {
  ANY_MODELING_CATEGORY,
  MODELING_TALENT_CATEGORIES,
  PICKABLE_TALENT_CATEGORIES,
  TalentCategoryValues,
  TalentPromptValues,
  type ModelingTalentCategory,
  type TalentCategory,
  type TalentPrompt,
} from '../shared/enums';

// =============================================================================
// Talent types → 9 (round 4 set 3, B1; docs/round-4/SET3-CONTRACT.md §1).
// -----------------------------------------------------------------------------
// What each category picker offers, how the app tells a set-3 server from an
// older one, and the two one-time prompts' answers. Pure, so every rule is
// testable without a render harness.
// =============================================================================

/**
 * Which server the app talks to, as far as talent types go:
 *   set3     — GET/PATCH /talents/me carried `pendingPrompts` (§1.3);
 *   pre-set3 — it answered without the key (§1.4): offer the old five, no
 *              prompts;
 *   unknown  — no own-profile read yet.
 *
 * LIMIT: the old-server fallback covers only talent screens after the app
 * has read the talent's own profile (Edit profile, Today, the role filter
 * sheet once Today or Edit profile has loaded). Sign-up (no profile exists
 * yet) and every producer screen (no own talent profile) always offer the
 * nine and rely on the backend deploying set 3 before this build ships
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
 * The categories a picker shows. New picks come from the nine (the old five
 * on a pre-set-3 server); a value already held that isn't among them — MODEL
 * on a stored role, profile or saved search, or a value from a server ahead
 * of this build — is listed after them so it stays visible and can be
 * removed, but it is never offered otherwise (§1.2).
 */
export function offeredCategories(
  server: TalentTypesServer,
  held: readonly string[] = [],
): TalentCategory[] {
  const base: readonly string[] =
    server === 'pre-set3' ? PRE_SET3_TALENT_CATEGORIES : PICKABLE_TALENT_CATEGORIES;
  const extra = held.filter((value, index) => !base.includes(value) && held.indexOf(value) === index);
  // An unknown value is carried as-is and labelled by its wire value.
  return [...base, ...extra] as TalentCategory[];
}

/**
 * The categories the setup's "What do you do?" step lists, in order: the one
 * place that list comes from.
 *
 * The design draws five: Actor, Commercial Talent, Model, Content Creator /
 * UGC and Voice Talent. They are not expressible with today's values yet:
 * its "Model" would be the transitional MODEL, which the set-3 contract
 * keeps out of new pickers and which the server answers with the
 * MODELING_KIND prompt, and Extra and the four modeling types would stop
 * being pickable for new accounts while existing profiles keep them. So
 * until the owner approves the 9→5 mapping (and the taxonomy moves), this
 * stays today's nine; switching to the five is a change to this constant.
 */
export const SETUP_TALENT_CATEGORIES: readonly TalentCategory[] = PICKABLE_TALENT_CATEGORIES;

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
