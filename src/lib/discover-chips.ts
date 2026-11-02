import {
  DEADLINE_WARN_DAYS,
  MATCH_TIER_GOOD,
  MATCH_TIER_STRONG,
} from '../shared/constants/discovery';

// =============================================================================
// Discover chip logic (ON-SET Phase 7).
// -----------------------------------------------------------------------------
// Pure functions, no JSX, so the rules that decide what a talent is told
// about a role are testable without a render harness. The screens that use
// them have no test coverage by project convention; these do.
// =============================================================================

export type MatchTier = 'STRONG' | 'GOOD' | 'NONE';

/**
 * Which match chip to render, if any.
 *
 * There is no third "weak match" tier on purpose. The scorer knows six
 * facts about a person; it does not get to tell them not to apply for a
 * role they might be perfect for on an axis it cannot see — a director's
 * eye, a look, a reference the brief never spelled out. Below GOOD we say
 * nothing.
 *
 * The percentage itself is never rendered. It would read as a score of the
 * talent rather than of the fit, and invite "how do I raise it?" for a
 * number that is mostly about what the producer happened to write down.
 */
export function matchTierOf(matchPct: number | null | undefined): MatchTier {
  if (matchPct === null || matchPct === undefined) return 'NONE';
  if (matchPct >= MATCH_TIER_STRONG) return 'STRONG';
  if (matchPct >= MATCH_TIER_GOOD) return 'GOOD';
  return 'NONE';
}

/**
 * The match chip a talent actually sees (N-12). A role written for another
 * gender never gets a positive badge next to its mismatch warning: "Good
 * match" beside "This role asks for something else" contradicts itself.
 * Gender is advisory, so the role stays visible and appliable; only the
 * praise goes.
 */
export function visibleMatchTier(
  matchPct: number | null | undefined,
  fit: { readonly genderMismatch: boolean },
): MatchTier {
  if (fit.genderMismatch) return 'NONE';
  return matchTierOf(matchPct);
}

export interface DeadlineState {
  /** Whole days remaining; 0 means "closes today". Negative means past. */
  readonly days: number;
  /** Past the deadline — applications are closing or already closed. */
  readonly expired: boolean;
  /** Inside the warning window (≤ DEADLINE_WARN_DAYS). */
  readonly urgent: boolean;
}

/**
 * Days until a deadline, rounded UP.
 *
 * Ceiling, not floor: 30 hours left is "2 days", not "1". Rounding down
 * would tell a talent they have one day when they have closer to one and a
 * half, and the error always runs against them.
 *
 * Returns null when there is no deadline — the caller renders nothing
 * rather than a chip that says "no deadline", which is not information.
 */
export function deadlineStateOf(
  applyDeadline: string | null | undefined,
  now: Date = new Date(),
): DeadlineState | null {
  if (!applyDeadline) return null;
  const target = new Date(applyDeadline).getTime();
  if (Number.isNaN(target)) return null;
  const msLeft = target - now.getTime();
  const days = Math.ceil(msLeft / (24 * 60 * 60 * 1000));
  return {
    days,
    expired: msLeft <= 0,
    urgent: msLeft > 0 && days <= DEADLINE_WARN_DAYS,
  };
}

/**
 * Q1 (T-18) — has this call's shoot already happened?
 *
 * The backend's "open" filter is `closedAt: null` and nothing else, so a
 * call whose shoot ran in June is still listed in September with an Apply
 * button on it. Nobody is casting for a shoot that is over; applying to one
 * wastes the talent's time and puts a dead row in the producer's inbox.
 *
 * A shoot counts as over only once the day AFTER `shootEnd` has begun.
 * `shootEnd` is stored as an instant, and a shoot ending "20 July" is
 * usually midnight on the 20th — comparing against that instant would mark
 * the call ended on the morning of its own last day.
 *
 * `false` for a call with no end date: a producer who never filled the
 * field has not told us the shoot is over.
 */
export function hasShootEnded(
  shootEnd: string | null | undefined,
  now: Date = new Date(),
): boolean {
  if (!shootEnd) return false;
  const end = new Date(shootEnd).getTime();
  if (Number.isNaN(end)) return false;
  return now.getTime() >= end + 24 * 60 * 60 * 1000;
}
