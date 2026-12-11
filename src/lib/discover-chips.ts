import {
  DEADLINE_WARN_DAYS,
  MATCH_TIER_GOOD,
  MATCH_TIER_STRONG,
} from '../shared/constants/discovery';

import { daysBetween, toCalendarDay, todayCalendarDay } from './calendar-days';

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
  /** Whole Cairo days from today to the deadline day; 0 = closes today, negative = past. */
  readonly days: number;
  /** The deadline day is over — applications are closing or already closed. */
  readonly expired: boolean;
  /** Still open, and the deadline day is at most DEADLINE_WARN_DAYS away. */
  readonly urgent: boolean;
}

/**
 * Where a call stands against its application deadline, by **Cairo calendar
 * days** (SET1-CONTRACT §G) — the same rule the server closes applications
 * by, whatever timezone the phone is in.
 *
 * A deadline is stored at midnight UTC of its day, which is 02:00 or 03:00
 * in Cairo that same day. Comparing instants would call it expired for the
 * rest of a day the server keeps open to its last minute, so days are
 * compared instead: the call expires when the next Cairo day begins.
 *
 * Returns null when there is no deadline — the caller renders nothing
 * rather than a chip that says "no deadline", which is not information.
 */
export function deadlineStateOf(
  applyDeadline: string | null | undefined,
  now: Date = new Date(),
): DeadlineState | null {
  if (!applyDeadline) return null;
  const deadline = new Date(applyDeadline);
  if (Number.isNaN(deadline.getTime())) return null;
  const days = daysBetween(todayCalendarDay(now), toCalendarDay(deadline));
  const expired = days < 0;
  return { days, expired, urgent: !expired && days <= DEADLINE_WARN_DAYS };
}

/** How a role card words the deadline — one `search.deadline.*` key each. */
export type DeadlineWording = 'closing' | 'closesToday' | 'daysLeft' | 'applyBy';

/**
 * Relative wording only inside the warning window; a date otherwise. The
 * deadline day itself gets its own line, so no card reads "0 days left".
 */
export function deadlineWordingOf(state: DeadlineState): DeadlineWording {
  if (state.expired) return 'closing';
  if (state.days === 0) return 'closesToday';
  return state.urgent ? 'daysLeft' : 'applyBy';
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
