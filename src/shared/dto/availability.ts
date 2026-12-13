import { z } from 'zod';

import { CALENDAR_DAY_PATTERN } from '../constants/schedule';
import { ConflictCheckValues, ConflictKindValues } from '../enums';

// =============================================================================
// Conflict DTOs — ON-SET Phase 8.
// -----------------------------------------------------------------------------
// What a candidate shoot window collides with. The backend file also holds
// the unavailable-days DTOs (the days a talent blocked themselves); the
// mobile port omits them since the Calendar screen was removed (2026-12-12)
// and the app no longer calls that API. A self-blocked day can still arrive
// here as a ConflictItem of kind UNAVAILABLE_DAY.
// =============================================================================

// ---------------------------------------------------------------------------
// A calendar day
// ---------------------------------------------------------------------------

/**
 * `YYYY-MM-DD`. A day, deliberately not an instant.
 *
 * The regex is checked first so an obviously malformed string fails cheaply;
 * the refine then rejects the values a regex cannot catch (`2026-02-31`,
 * `2026-13-01`) by round-tripping through UTC and requiring the same string
 * back. `Date.UTC` is used rather than `new Date(s)` so the host timezone
 * plays no part — the whole point of this type is that it has none.
 */
export const CalendarDay = z
  .string()
  .trim()
  .regex(CALENDAR_DAY_PATTERN, 'must be a YYYY-MM-DD date')
  .refine((value) => {
    const [y, m, d] = value.split('-').map(Number);
    const parsed = new Date(Date.UTC(y, m - 1, d));
    return (
      parsed.getUTCFullYear() === y &&
      parsed.getUTCMonth() === m - 1 &&
      parsed.getUTCDate() === d
    );
  }, 'must be a real calendar date');
export type CalendarDay = z.infer<typeof CalendarDay>;

// ---------------------------------------------------------------------------
// Conflicts
// ---------------------------------------------------------------------------

/**
 * One thing a candidate window collides with.
 *
 * `start`/`end` are the COLLIDING item's own window, not the intersection —
 * the dialog says "clashes with Ramadan Ad, 12–14 Sep", which needs the other
 * commitment's dates, not the overlap's. A single-day item has start === end.
 *
 * They are CalendarDays, not instants, because conflict detection is
 * day-granular: two shoots on the same day clash whether or not their hours
 * overlap — a person cannot be in two places, and we do not collect call
 * times. Emitting instants would invite a client to compare hours and
 * conclude, wrongly, that 09:00–13:00 and 18:00–22:00 are compatible.
 */
export const ConflictItem = z.object({
  kind: z.enum(ConflictKindValues),
  /** Populated for BOOKING; null for a self-blocked day, which has no project. */
  bookingId: z.string().nullable(),
  projectId: z.string().nullable(),
  projectTitle: z.string().nullable(),
  start: CalendarDay,
  end: CalendarDay,
});
export type ConflictItem = z.infer<typeof ConflictItem>;

/**
 * The result of checking a candidate window against a talent's commitments.
 *
 * **This is advisory. Nothing in the system blocks on it.** A talent who
 * wants to apply to two overlapping shoots may have a reason we cannot see —
 * a half-day call, a role that films evenings, an arrangement with both
 * producers. The platform's job is to make sure they know, not to decide.
 *
 * `status` is three-valued on purpose; see ConflictCheckValues. `items` is
 * empty unless `status === 'CONFLICT'`.
 */
export const ConflictInfo = z.object({
  status: z.enum(ConflictCheckValues),
  items: z.array(ConflictItem),
});
export type ConflictInfo = z.infer<typeof ConflictInfo>;
