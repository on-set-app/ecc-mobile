import type { ModelingTalentCategory, TalentCategory, TalentPrompt } from '../shared/enums';

import { addVoiceActing, answerModelingKind, visibleTalentPrompts } from './talent-types';

// =============================================================================
// Keeping Today's one-time prompt cards honest while requests overlap (round 4
// set 3, SET3-CONTRACT §1.3).
// -----------------------------------------------------------------------------
// Three races, one rule each:
//   - Two answers at once would both PATCH the full categories array, the
//     second built from a stale copy and undoing the first. The cards share
//     one busy flag, and every answer is built from the newest profile
//     (`promptAnswer` takes the categories the caller holds right now).
//   - A card answered or dismissed this session stays hidden even if an
//     older snapshot still lists it, until a later read confirms the server
//     no longer does (`resolved` set, `reconcileResolved`).
//   - A profile read that started before the last successful write may
//     carry the pre-write state; it is dropped (`createReadGuard`).
// Pure, so each rule is tested without a render harness.
// =============================================================================

/** The prompts to draw: the server's list, minus what was settled locally. */
export function promptsToShow(
  profile: { readonly pendingPrompts?: readonly string[]; readonly categories: readonly string[] },
  resolved: ReadonlySet<TalentPrompt>,
): TalentPrompt[] {
  return visibleTalentPrompts(profile).filter((prompt) => !resolved.has(prompt));
}

/**
 * Forget a locally settled prompt once a fresh read shows the server agrees
 * (it no longer lists it). One it still lists stays hidden for the session.
 * Returns the same set when nothing changed.
 */
export function reconcileResolved(
  resolved: ReadonlySet<TalentPrompt>,
  profile: { readonly pendingPrompts?: readonly string[] },
): ReadonlySet<TalentPrompt> {
  const pending = profile.pendingPrompts ?? [];
  const next = new Set([...resolved].filter((prompt) => pending.includes(prompt)));
  return next.size === resolved.size ? resolved : next;
}

/** A prompt's PATCH body: built from the newest categories, never a render copy. */
export function promptAnswer(
  prompt: TalentPrompt,
  latestCategories: readonly TalentCategory[],
  chosen: readonly ModelingTalentCategory[],
): TalentCategory[] | null {
  return prompt === 'MODELING_KIND'
    ? answerModelingKind(latestCategories, chosen)
    : addVoiceActing(latestCategories);
}

export interface ReadGuard {
  /** Call as a profile read starts; pass the token to `isFresh` when it lands. */
  beginRead(): number;
  /** Call when a prompt PATCH or dismiss succeeds. */
  noteWrite(): void;
  /** False for a read that started before the last successful write. */
  isFresh(readToken: number): boolean;
}

/** One sequence counter shared by reads and writes. */
export function createReadGuard(): ReadGuard {
  let sequence = 0;
  let lastWrite = 0;
  return {
    beginRead: () => ++sequence,
    noteWrite: () => {
      lastWrite = ++sequence;
    },
    isFresh: (readToken) => readToken > lastWrite,
  };
}
