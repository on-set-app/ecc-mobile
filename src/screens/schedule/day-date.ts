import { formatDateRange, formatDay, type DateLang } from '@/src/lib/date-format';
import { shootWindowDays, formatShootWindow, type ShootWindow } from '@/src/lib/shoot-window';

// =============================================================================
// Bridges between calendar-day strings and the shared date-format helpers.
// -----------------------------------------------------------------------------
// date-format.ts reads a Date in the device's time zone. A calendar day
// ("2026-11-24") has no time zone, and `new Date('2026-11-24')` is UTC
// midnight — the 23rd anywhere west of Greenwich. Build the local date from
// its parts instead, so the day on screen is the day in the data.
// =============================================================================

/** "2026-11-24" → local midnight of that day. Instants pass through. */
export function localDate(value: string): Date {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : new Date(value);
}

/** "24 Nov" for a calendar day or an instant. */
export function formatCalendarValue(value: string, lang: DateLang): string {
  return formatDay(localDate(value), lang);
}

/** "7–15 Dec" / "16 Dec – 20 Jan" for a calendar-day or instant span. */
export function formatSpan(start: string, end: string | null | undefined, lang: DateLang): string {
  return formatDateRange(localDate(start), end ? localDate(end) : null, lang);
}

/**
 * A role's shoot dates in one phrase, or null when none are set. Specific
 * shoot days keep their list form ("21, 24 Nov"); a range uses the shared
 * en-dash range, never an arrow.
 */
export function formatShootDates(
  window: ShootWindow,
  lang: DateLang,
  daysCount: (count: number) => string,
): string | null {
  if (shootWindowDays(window).length > 0) return formatShootWindow(window, lang, { daysCount });
  if (!window.shootStart) return null;
  return formatDateRange(window.shootStart, window.shootEnd, lang);
}
