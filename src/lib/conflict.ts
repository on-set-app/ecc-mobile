import type { ConflictInfo, ConflictItem } from '../shared/dto/availability';
import type { BookingStatus, UserRole } from '../shared/enums';
import { ConflictChecks, ConflictKinds, Roles } from '../shared/enums';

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
export type ConflictTone = 'clear' | 'clash' | 'unchecked' | 'absent';

export type ConflictBadge =
  | { tone: 'clear' }
  | { tone: 'unchecked' }
  /** No result was sent at all: there is nothing to say. */
  | { tone: 'absent' }
  | {
      tone: 'clash';
      /** The clash to name in a one-line chip; null only on a malformed payload. */
      primary: ConflictItem | null;
      /** Total clashes, so a chip can say "+2 more". */
      count: number;
      /** Every clash worth showing, in the server's order. */
      items: readonly ConflictItem[];
    };

/**
 * A day the talent blocked themselves, rather than a booking. The Calendar
 * screen that set and cleared those days is gone (round 4 set 2), so a
 * talent can no longer act on one: they are dropped here, once, so chips,
 * notices and counts agree.
 */
function isSelfBlocked(item: ConflictItem): boolean {
  return item.kind === ConflictKinds.BlockedDay;
}

/**
 * Derive the badge from whatever the API returned.
 *
 * A missing or null `conflict` maps to `absent`: no check was asked for, so
 * every surface draws nothing — no chip, no notice, no dialog. Since the
 * Calendar went (round 4 set 2) the server answers `null` on every discover,
 * booking and invitation read; mapping that to `unchecked` put "We could not
 * check your schedule" on every role and offer, for a check nobody runs.
 * `absent` is still never `clear`: nothing is drawn, so nothing reassures.
 * `UNKNOWN` — an object saying the check could not run — keeps `unchecked`.
 */
export function toConflictBadge(
  info: ConflictInfo | null | undefined,
): ConflictBadge {
  if (!info) return { tone: 'absent' };
  switch (info.status) {
    case ConflictChecks.None:
      return { tone: 'clear' };
    case ConflictChecks.Conflict: {
      const items = info.items.filter((item) => !isSelfBlocked(item));
      // Only self-blocked days: nothing the talent can act on, so no clash.
      // An empty list from the server is a malformed payload and still warns.
      if (items.length === 0 && info.items.length > 0) return { tone: 'clear' };
      return { tone: 'clash', primary: items[0] ?? null, count: items.length, items };
    }
    case ConflictChecks.Unknown:
      return { tone: 'unchecked' };
    default:
      // A status this build does not know about. Unrecognised is not clear.
      return { tone: 'unchecked' };
  }
}

/** What a surface draws for a result. `nothing` is no element at all. */
export type ConflictDisplay = 'nothing' | 'clear' | 'unchecked' | 'clash';

/**
 * The one rule the chip, the notice and the role's schedule row share.
 * `showClear` is for the surfaces that confirm a clean check; it never
 * turns an absent result into a line of text.
 */
export function conflictDisplay(
  info: ConflictInfo | null | undefined,
  options: { showClear: boolean },
): ConflictDisplay {
  const { tone } = toConflictBadge(info);
  if (tone === 'absent') return 'nothing';
  if (tone === 'clear') return options.showClear ? 'clear' : 'nothing';
  return tone;
}

/** True only for a checked, real clash — safe to gate a warning dialog on. */
export function hasConflict(info: ConflictInfo | null | undefined): boolean {
  return toConflictBadge(info).tone === 'clash';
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
