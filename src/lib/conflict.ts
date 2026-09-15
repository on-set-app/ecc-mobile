import type { ConflictInfo, ConflictItem } from '../shared/dto/availability';
import type { BookingStatus, UserRole } from '../shared/enums';
import { ConflictChecks, ConflictKinds, Roles } from '../shared/enums';
import { expandRange } from './calendar-days';

// =============================================================================
// Conflict presentation (ON-SET Phase 8).
// -----------------------------------------------------------------------------
// The client NEVER decides whether two things clash — the server owns that,
// and a second implementation would disagree the first time either changed.
// This module only decides how the answer it was handed should read.
//
// Its whole reason to exist is one failure mode. `ConflictInfo.status` is
// three-valued, and the third value is the load-bearing one:
//
//   NONE     the check ran and found nothing
//   CONFLICT the check ran and found something
//   UNKNOWN  the check COULD NOT RUN — the project has no shoot dates
//
// Most projects published before Phase 8 have no dates at all. Collapsing
// UNKNOWN into NONE would show a reassurance for a check that never happened,
// which is the one failure of this feature that costs a talent a real
// double-booked day. So the tone is derived here, once, in a tested function,
// instead of at each of the four call sites via `status === 'CONFLICT'` —
// which is exactly the expression that silently treats UNKNOWN as fine.
// =============================================================================

/**
 * What a surface should show. Deliberately not a boolean, and deliberately
 * not the raw status: a screen that switches on this cannot forget `unknown`,
 * because there is no fall-through that quietly means "clear".
 */
export type ConflictTone = 'clear' | 'clash' | 'unchecked';

export type ConflictBadge =
  | { tone: 'clear' }
  | { tone: 'unchecked' }
  | {
      tone: 'clash';
      /** The clash to name in a one-line chip; null only on a malformed payload. */
      primary: ConflictItem | null;
      /** Total clashes, so a chip can say "+2 more". */
      count: number;
    };

/**
 * Derive the badge from whatever the API returned.
 *
 * A missing or null `conflict` maps to `unchecked`, never to `clear`. Null
 * means the server could not check — today that is "the caller has no talent
 * profile", tomorrow it could be a field a new endpoint has not filled in
 * yet. Defaulting the absent case to reassurance is how this feature would
 * lie; defaulting it to "we didn't check" is only ever noise. Surfaces where
 * the badge is meaningless (a producer browsing) should not render one at
 * all rather than rely on the default.
 */
export function toConflictBadge(
  info: ConflictInfo | null | undefined,
): ConflictBadge {
  if (!info) return { tone: 'unchecked' };
  switch (info.status) {
    case ConflictChecks.None:
      return { tone: 'clear' };
    case ConflictChecks.Conflict:
      return {
        tone: 'clash',
        primary: info.items[0] ?? null,
        count: info.items.length,
      };
    case ConflictChecks.Unknown:
      return { tone: 'unchecked' };
    default:
      // A status this build does not know about. Unrecognised is not clear.
      return { tone: 'unchecked' };
  }
}

/** True only for a checked, real clash — safe to gate a warning dialog on. */
export function hasConflict(info: ConflictInfo | null | undefined): boolean {
  return toConflictBadge(info).tone === 'clash';
}

/**
 * Whether a clash is with the talent's own blocked day rather than a booking.
 *
 * Worth distinguishing in copy: "you marked yourself unavailable" is
 * something the user can simply undo, while "you're booked on Ramadan Ad" is
 * a commitment to somebody else.
 */
export function isSelfBlocked(item: ConflictItem): boolean {
  return item.kind === ConflictKinds.BlockedDay;
}

/**
 * The days a clash spans, for formatting. `single` lets copy pick between
 * "on 12 Sep" and "12–14 Sep" without re-parsing the strings.
 *
 * `start`/`end` are calendar days, not instants: they must not be passed
 * through a formatter that applies a timezone, or a shoot on the 12th renders
 * as the 11th for anyone west of Cairo.
 */
export function conflictSpan(item: ConflictItem): {
  start: string;
  end: string;
  single: boolean;
} {
  return { start: item.start, end: item.end, single: item.start === item.end };
}

/**
 * Whether the booking-detail schedule check is meaningful to show at all
 * (Q2.3 / P-07, P-33, T-22).
 *
 * `BookingView.conflict` is, by contract, populated ONLY on a talent-side
 * read of an ISSUED offer — every other combination of status/viewer is
 * null by design, not a checking failure. The booking screen used to render
 * `<ConflictNotice conflict={booking.conflict} />` unconditionally, so on
 * every ACCEPTED/COMPLETED/CANCELLED booking, and on every producer-side
 * read, `toConflictBadge` fell through to `unchecked` and showed "We could
 * not check your schedule — this project has not published its shoot
 * dates yet" — even when the shoot dates were right there on
 * `booking.role.shootStart/shootEnd`. That copy is only honest at the one
 * moment it describes: the talent deciding whether to accept an offer.
 */
export function shouldShowScheduleCheck(
  status: BookingStatus,
  viewerRole: UserRole,
): boolean {
  return viewerRole === Roles.TALENT && status === 'ISSUED';
}

/**
 * All days covered by a conflict result, ascending and de-duplicated — what
 * the calendar screen highlights when several commitments overlap a range.
 */
export function conflictDays(info: ConflictInfo | null | undefined): string[] {
  const badge = toConflictBadge(info);
  if (badge.tone !== 'clash' || !info) return [];
  const seen = new Set<string>();
  for (const item of info.items) {
    for (const day of expandRange(item.start, item.end)) seen.add(day);
  }
  // Sorting strings is sorting days: `YYYY-MM-DD` is fixed-width and
  // most-significant-first, so lexicographic order is chronological order.
  return [...seen].sort();
}
