import {
  CALENDAR_DAY_PATTERN,
  PLATFORM_TIMEZONE,
  UNAVAILABLE_DAYS_MAX_PER_REQUEST,
  UNAVAILABLE_DAY_HORIZON_DAYS,
} from '../shared/constants/schedule';
import { AR_INTL_LOCALE } from './intl-locale';

// =============================================================================
// Calendar-day arithmetic (ON-SET Phase 8).
// -----------------------------------------------------------------------------
// Everything the availability calendar needs to do to a `YYYY-MM-DD` string,
// with one rule running through it: **a calendar day never becomes an
// instant.** Days go in, days come out, and the only place a Date appears is
// the one function whose job is to ask "what day is it".
//
// Why that rule earns a whole module: `new Date('2026-09-12')` parses as
// midnight UTC, and a device in any timezone west of Greenwich renders that
// as the 11th. Every "off by one day" bug in a calendar UI is that line. The
// arithmetic here goes through Date.UTC, where the offset is fixed at zero
// and cannot follow the device.
//
// Comparison is plain string comparison. `YYYY-MM-DD` is fixed-width,
// zero-padded and most-significant-first, so lexicographic order IS
// chronological order — and no timezone can enter a `<`.
// =============================================================================

const MS_PER_DAY = 24 * 60 * 60 * 1000;
const DAYS_PER_WEEK = 7;

const DAY_PARTS_FORMATTER = new Intl.DateTimeFormat('en-US', {
  timeZone: PLATFORM_TIMEZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/**
 * The `YYYY-MM-DD` day an instant falls on, in platform time.
 *
 * Assembled from `formatToParts` rather than trusting a locale to emit an
 * ISO-shaped string: `en-CA` happens to produce `2026-09-12` on current ICU
 * builds, but that is a convention rather than a guarantee, and a runtime
 * quietly returning `12/09/2026` would corrupt every comparison downstream
 * while every type still checked. Mirrors the server's `toPlatformDay`.
 */
export function toCalendarDay(instant: Date): string {
  const parts = DAY_PARTS_FORMATTER.formatToParts(instant);
  const get = (type: string): string =>
    parts.find((part) => part.type === type)?.value ?? '';
  return `${get('year')}-${get('month')}-${get('day')}`;
}

/** Today, in platform time. Pass `now` in tests; never call `Date.now()` twice in one render. */
export function todayCalendarDay(now: Date = new Date()): string {
  return toCalendarDay(now);
}

/**
 * Is this a real `YYYY-MM-DD` day?
 *
 * The regex rejects the malformed cheaply; the round-trip rejects what a
 * regex cannot see (`2026-02-31`, `2026-13-01`), which JS would otherwise
 * roll silently into the following month.
 *
 * Note for callers: a ConflictItem's `start`/`end` arrive as days already —
 * they need no conversion. A true instant (`shootStart`, `applyDeadline`)
 * must go through `toCalendarDay(new Date(iso))` so platform time is applied.
 */
export function isCalendarDay(value: string): boolean {
  return CALENDAR_DAY_PATTERN.test(value) && addDays(value, 0) === value;
}

function toUtcMidnight(day: string): number {
  const [year, month, date] = day.split('-').map(Number);
  return Date.UTC(year, month - 1, date);
}

function fromUtcMidnight(ms: number): string {
  const d = new Date(ms);
  const pad = (n: number): string => String(n).padStart(2, '0');
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}

/** `day` shifted by `delta` days. Handles month, year and leap boundaries. */
export function addDays(day: string, delta: number): string {
  return fromUtcMidnight(toUtcMidnight(day) + delta * MS_PER_DAY);
}

/** Whole days from `from` to `to`; negative when `to` precedes `from`. */
export function daysBetween(from: string, to: string): number {
  return Math.round((toUtcMidnight(to) - toUtcMidnight(from)) / MS_PER_DAY);
}

/**
 * Every day from `from` to `to`, inclusive on both ends, ascending.
 * An inverted range yields nothing rather than throwing — a user dragging a
 * selection backwards is a normal gesture, and the caller normalizes.
 */
export function expandRange(from: string, to: string): string[] {
  const span = daysBetween(from, to);
  if (span < 0) return [];
  const out: string[] = [];
  for (let i = 0; i <= span; i += 1) out.push(addDays(from, i));
  return out;
}

/** The two ends of a drag, ordered. */
export function orderRange(a: string, b: string): { from: string; to: string } {
  return a <= b ? { from: a, to: b } : { from: b, to: a };
}

/** First day of the month `day` belongs to. */
export function startOfMonth(day: string): string {
  return `${day.slice(0, 7)}-01`;
}

/** First day of the month `delta` months from `day`'s month. */
export function addMonths(day: string, delta: number): string {
  const [year, month] = day.split('-').map(Number);
  const total = year * 12 + (month - 1) + delta;
  const pad = (n: number): string => String(n).padStart(2, '0');
  return `${Math.floor(total / 12)}-${pad((total % 12) + 1)}-01`;
}

/** Last day of the month `day` belongs to. */
export function endOfMonth(day: string): string {
  return addDays(addMonths(day, 1), -1);
}

/** 0 = Sunday … 6 = Saturday. Read off the UTC clock, so device-independent. */
export function weekdayIndex(day: string): number {
  return new Date(toUtcMidnight(day)).getUTCDay();
}

/**
 * A month grid padded to whole weeks, so the calendar renders a rectangle.
 *
 * Leading and trailing cells are real days from the neighbouring months
 * rather than nulls: they are tappable in every calendar users already know,
 * and returning nulls would push that decision into the view. The caller
 * dims them via `inMonth`.
 */
export function monthGrid(
  anchor: string,
  weekStartsOn = 0,
): { day: string; inMonth: boolean }[] {
  const first = startOfMonth(anchor);
  const last = endOfMonth(anchor);
  const lead = (weekdayIndex(first) - weekStartsOn + DAYS_PER_WEEK) % DAYS_PER_WEEK;
  const gridStart = addDays(first, -lead);
  const trail =
    (weekStartsOn + DAYS_PER_WEEK - 1 - weekdayIndex(last) + DAYS_PER_WEEK) %
    DAYS_PER_WEEK;
  const gridEnd = addDays(last, trail);
  const month = first.slice(0, 7);
  return expandRange(gridStart, gridEnd).map((day) => ({
    day,
    inMonth: day.slice(0, 7) === month,
  }));
}

/**
 * Can this day be blocked? Past days cannot (blocking yesterday says
 * nothing), and neither can days beyond the horizon the API enforces —
 * a calendar that accepts a tap the server rejects reads as lost input.
 */
export function isBlockable(day: string, today: string): boolean {
  if (day < today) return false;
  return daysBetween(today, day) <= UNAVAILABLE_DAY_HORIZON_DAYS;
}

/** The furthest month the calendar may scroll to. */
export function horizonDay(today: string): string {
  return addDays(today, UNAVAILABLE_DAY_HORIZON_DAYS);
}

// ---------------------------------------------------------------------------
// Formatting
// ---------------------------------------------------------------------------

/**
 * A calendar day as short localized text ("12 Sep" / "١٢ سبتمبر").
 *
 * Formatted in UTC on purpose. `new Date('2026-09-12').toLocaleDateString()`
 * — the obvious line, and the one used elsewhere for real instants — renders
 * the 11th on any device west of Greenwich, because the string parses as
 * midnight UTC and then gets shifted into local time. A calendar day has no
 * timezone and must not acquire one on the way to the screen.
 */
export function formatCalendarDay(
  day: string,
  lang: 'en' | 'ar',
  options: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short' },
): string {
  return new Date(toUtcMidnight(day)).toLocaleDateString(
    lang === 'ar' ? AR_INTL_LOCALE : 'en-GB',
    { ...options, timeZone: 'UTC' },
  );
}

/**
 * A day window as one phrase: "12 Sep" for a single day, "12–14 Sep" for a
 * range. The dash is an en dash, which reads correctly in both scripts —
 * RTL layout mirrors the whole run, so the ends stay in reading order.
 */
export function formatDayRange(
  start: string,
  end: string,
  lang: 'en' | 'ar',
): string {
  if (start === end) return formatCalendarDay(start, lang);
  const sameMonth = start.slice(0, 7) === end.slice(0, 7);
  const from = sameMonth
    ? formatCalendarDay(start, lang, { day: 'numeric' })
    : formatCalendarDay(start, lang);
  return `${from}–${formatCalendarDay(end, lang)}`;
}

/**
 * Split a selection into request-sized batches.
 *
 * A two-month block is 60+ days and the API caps one request at
 * UNAVAILABLE_DAYS_MAX_PER_REQUEST. Both writes are idempotent, so a batch
 * that fails after an earlier one succeeded leaves a partially-blocked range
 * that the next attempt completes rather than corrupts.
 */
export function chunkDays(
  days: readonly string[],
  size: number = UNAVAILABLE_DAYS_MAX_PER_REQUEST,
): string[][] {
  const out: string[][] = [];
  for (let i = 0; i < days.length; i += size) out.push(days.slice(i, i + size));
  return out;
}
