import { Platform } from 'react-native';

// =============================================================================
// Device calendar write (ON-SET Phase 8, F1).
// -----------------------------------------------------------------------------
// One job: when a talent ACCEPTS a booking, offer to put the shoot in the
// calendar they actually live in. No sync, no OAuth, no server involvement —
// a single write at the one moment the commitment becomes real.
//
// Three rules this module keeps:
//
//   1. **Only on an explicit action.** Never on load, never on a background
//      refresh. Writing to somebody's real calendar is an outward-facing side
//      effect and it happens because they tapped Accept, not because the app
//      opened.
//
//   2. **Denial is a no-op, not an error.** A talent who says no to the
//      calendar permission has made a choice; the booking is already accepted
//      and nothing about it depends on this. The caller shows a quiet toast
//      and moves on.
//
//   3. **It never throws.** Every path returns a result the caller can
//      ignore. A failed calendar write must not be able to make an accepted
//      booking look like it failed.
//
// The module is lazily required for the same reason push registration is:
// a native module that is absent or throws at import time takes the whole
// bundle down with it.
// =============================================================================

export type CalendarWriteResult =
  | { status: 'written'; eventId: string }
  | { status: 'denied' }
  | { status: 'unavailable' }
  | { status: 'failed' };

export interface ShootEventInput {
  title: string;
  /** Shown under the title in most calendar apps. */
  notes: string | null;
  location: string | null;
  /** ISO instants. A null end means a one-day shoot. */
  startIso: string;
  endIso: string | null;
}

type CalendarModule = typeof import('expo-calendar');

let cached: CalendarModule | null = null;

function loadCalendar(): CalendarModule | null {
  if (cached) return cached;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    cached = require('expo-calendar') as CalendarModule;
    return cached;
  } catch {
    return null;
  }
}

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * A one-day shoot with no end time gets a nine-hour block starting at the
 * call time rather than a zero-length event: a zero-length entry renders as
 * a thin line most calendar apps will not show at a glance, which defeats
 * the point of putting it there.
 */
const DEFAULT_SHOOT_HOURS = 9;

/**
 * Pick a calendar to write into.
 *
 * iOS has a designated default; Android does not, so we take the first
 * writable local/owner calendar. Writing into a subscribed or read-only
 * calendar fails, and failing quietly on Android is worse than picking a
 * reasonable one.
 */
async function resolveTargetCalendarId(
  Calendar: CalendarModule,
): Promise<string | null> {
  if (Platform.OS === 'ios') {
    const preferred = await Calendar.getDefaultCalendarAsync();
    if (preferred?.id) return preferred.id;
  }
  const calendars = await Calendar.getCalendarsAsync(
    Calendar.EntityTypes.EVENT,
  );
  const writable = calendars.find(
    (calendar) => calendar.allowsModifications && calendar.id,
  );
  return writable?.id ?? null;
}

/** Create one event; null when its start instant is unreadable. */
async function createShootEvent(
  Calendar: CalendarModule,
  calendarId: string,
  input: ShootEventInput,
): Promise<string | null> {
  const startDate = new Date(input.startIso);
  if (Number.isNaN(startDate.getTime())) return null;
  const endDate = input.endIso ? new Date(input.endIso) : null;
  const resolvedEnd =
    endDate && !Number.isNaN(endDate.getTime()) && endDate > startDate
      ? // A multi-day shoot's end instant is the start of the last day, so
        // extend to that evening rather than ending the event at dawn.
        new Date(endDate.getTime() + DEFAULT_SHOOT_HOURS * 60 * 60 * 1000)
      : new Date(startDate.getTime() + DEFAULT_SHOOT_HOURS * 60 * 60 * 1000);

  return Calendar.createEventAsync(calendarId, {
    title: input.title,
    notes: input.notes ?? undefined,
    location: input.location ?? undefined,
    startDate,
    endDate: resolvedEnd,
    // A day's notice on the phone the talent carries — the server's own
    // T-2 push is a different channel and a different lead time on purpose.
    alarms: [{ relativeOffset: -Math.round(DAY_MS / 60000) }],
  });
}

/**
 * Add a shoot to the device calendar.
 *
 * Returns rather than throws for every failure mode, so a caller can react
 * to `denied` with different copy from `failed` without a try/catch around
 * the accept flow.
 */
export async function addShootToDeviceCalendar(
  input: ShootEventInput,
): Promise<CalendarWriteResult> {
  return addShootsToDeviceCalendar([input]);
}

/**
 * Add several events for one shoot — a DAYS shoot gets one per run of
 * consecutive days, so the gaps between them stay free in the talent's own
 * calendar. One permission prompt for the lot. `written` carries the first
 * event's id; any event that cannot be written makes the whole call `failed`.
 */
export async function addShootsToDeviceCalendar(
  inputs: readonly ShootEventInput[],
): Promise<CalendarWriteResult> {
  if (inputs.length === 0) return { status: 'failed' };
  const Calendar = loadCalendar();
  if (!Calendar) return { status: 'unavailable' };

  try {
    const existing = await Calendar.getCalendarPermissionsAsync();
    let granted = existing.granted;
    if (!granted && existing.canAskAgain !== false) {
      const requested = await Calendar.requestCalendarPermissionsAsync();
      granted = requested.granted;
    }
    if (!granted) return { status: 'denied' };

    const calendarId = await resolveTargetCalendarId(Calendar);
    if (!calendarId) return { status: 'unavailable' };

    const ids: string[] = [];
    for (const input of inputs) {
      const eventId = await createShootEvent(Calendar, calendarId, input);
      if (!eventId) return { status: 'failed' };
      ids.push(eventId);
    }
    return { status: 'written', eventId: ids[0] };
  } catch {
    return { status: 'failed' };
  }
}
