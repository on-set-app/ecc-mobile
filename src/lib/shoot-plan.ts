import { CALENDAR_DAY_PATTERN, PLATFORM_TIMEZONE } from '../shared/constants/schedule';
import { BOOKING_PREP_NOTES_MAX, type UpdateShootPlanInput } from '../shared/dto/booking';
import { safeMultiLineText } from '../shared/dto/safe-text';

import { formatWeekdayDay, type DateLang } from './date-format';
import { AR_INTL_LOCALE } from './intl-locale';

// =============================================================================
// The shoot plan (bookings and messages phase) — the pure parts.
// -----------------------------------------------------------------------------
// PATCH /v1/bookings/:id/shoot-plan takes `callTime` (an instant with an
// offset) and `prepNotes`; the booking carries them back (`callTime` in UTC).
// The producer picks the call time as a day and a time on Cairo's clock, the
// platform's time zone, whatever the device is set to; both sides read it in
// Cairo time too.
//
//   toCairoClock        instant  → { day, hour, minute } on Cairo's clock
//   cairoClockToInstant clock    → UTC instant ("…Z"), DST included
//   formatCallTime      instant  → "Tue 12 Jan · 8:00 AM" (Cairo)
//   shootPlanErrors     the one message per field (call time, notes)
//   buildShootPlanBody  only what changed: absent = unchanged, null = cleared
// =============================================================================

/** A time of day, 24-hour. */
export interface ClockTime {
  hour: number;
  minute: number;
}

/** A moment on Cairo's clock: a calendar day and a time of day. */
export interface CairoClock extends ClockTime {
  /** `YYYY-MM-DD`. */
  day: string;
}

const CLOCK_PARTS = new Intl.DateTimeFormat('en-US', {
  timeZone: PLATFORM_TIMEZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

const MS_PER_MINUTE = 60_000;

function clockAt(ms: number): CairoClock {
  const parts = CLOCK_PARTS.formatToParts(new Date(ms));
  const get = (type: string): string => parts.find((part) => part.type === type)?.value ?? '';
  return {
    day: `${get('year')}-${get('month')}-${get('day')}`,
    // Some runtimes write midnight as "24" even with h23.
    hour: Number(get('hour')) % 24,
    minute: Number(get('minute')),
  };
}

/** The Cairo wall-clock reading of `clock`, as if it were UTC (ms). */
function wallMs(clock: CairoClock): number {
  const [y, m, d] = clock.day.split('-').map(Number);
  return Date.UTC(y ?? 0, (m ?? 1) - 1, d ?? 1, clock.hour, clock.minute);
}

/** Cairo's offset from UTC at `ms`, in ms (+2 h in winter, +3 h in summer). */
function cairoOffsetMs(ms: number): number {
  const floored = Math.floor(ms / MS_PER_MINUTE) * MS_PER_MINUTE;
  return wallMs(clockAt(floored)) - floored;
}

/** Where `iso` falls on Cairo's clock; null for a missing or unreadable value. */
export function toCairoClock(iso: string | null | undefined): CairoClock | null {
  if (!iso) return null;
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) return null;
  return clockAt(ms);
}

function isClockTime(time: ClockTime): boolean {
  return (
    Number.isInteger(time.hour) &&
    Number.isInteger(time.minute) &&
    time.hour >= 0 &&
    time.hour <= 23 &&
    time.minute >= 0 &&
    time.minute <= 59
  );
}

/**
 * The UTC instant (with `Z`) of a day and time on Cairo's clock, or null for
 * a malformed one. Two passes settle the offset across a DST change.
 */
export function cairoClockToInstant(clock: CairoClock): string | null {
  if (!CALENDAR_DAY_PATTERN.test(clock.day) || !isClockTime(clock)) return null;
  const wall = wallMs(clock);
  if (Number.isNaN(wall)) return null;
  let ms = wall - cairoOffsetMs(wall);
  ms = wall - cairoOffsetMs(ms);
  return new Date(ms).toISOString();
}

function intlLocale(lang: DateLang): string {
  return lang === 'ar' ? AR_INTL_LOCALE : 'en-GB';
}

/** "8:00 AM" / "8:00 ص": a time of day as the app writes times (12-hour). */
export function formatClockTime(time: ClockTime, lang: DateLang): string {
  return new Date(Date.UTC(2000, 0, 1, time.hour, time.minute)).toLocaleTimeString(intlLocale(lang), {
    timeZone: 'UTC',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });
}

/** "Tue 12 Jan · 8:00 AM": a call time, day and time in Cairo. Empty when unreadable. */
export function formatCallTime(iso: string | null | undefined, lang: DateLang): string {
  const clock = toCairoClock(iso);
  if (!clock || !iso) return '';
  return `${formatWeekdayDay(iso, lang)} · ${formatClockTime(clock, lang)}`;
}

/** The picker's 12-hour face: hour 1–12 and the half of the day. */
export type DayHalf = 'am' | 'pm';

export function toTwelveHour(hour: number): { hour12: number; half: DayHalf } {
  const half: DayHalf = hour >= 12 ? 'pm' : 'am';
  const hour12 = hour % 12 === 0 ? 12 : hour % 12;
  return { hour12, half };
}

export function fromTwelveHour(hour12: number, half: DayHalf): number {
  const base = hour12 % 12;
  return half === 'pm' ? base + 12 : base;
}

/** The minutes the picker offers, with an existing odd minute kept. */
export const CALL_TIME_MINUTES: readonly number[] = [0, 15, 30, 45];

export function minuteOptions(current: number | null | undefined): number[] {
  if (current == null || CALL_TIME_MINUTES.includes(current)) return [...CALL_TIME_MINUTES];
  return [...CALL_TIME_MINUTES, current].sort((a, b) => a - b);
}

// ---------------------------------------------------------------------------
// The form
// ---------------------------------------------------------------------------

/** What the booking holds now. */
export interface ShootPlan {
  callTime: string | null;
  prepNotes: string | null;
}

/** What the producer has in the form. */
export interface ShootPlanDraft {
  /** `YYYY-MM-DD` on Cairo's clock, or null. */
  day: string | null;
  time: ClockTime | null;
  prepNotes: string;
}

export function shootPlanOf(booking: { callTime?: string | null; prepNotes?: string | null }): ShootPlan {
  return { callTime: booking.callTime ?? null, prepNotes: booking.prepNotes ?? null };
}

export function draftFromPlan(plan: ShootPlan): ShootPlanDraft {
  const clock = toCairoClock(plan.callTime);
  return {
    day: clock?.day ?? null,
    time: clock ? { hour: clock.hour, minute: clock.minute } : null,
    prepNotes: plan.prepNotes ?? '',
  };
}

/** The draft's call time as an instant; null when cleared, undefined while half picked. */
function draftCallTime(draft: ShootPlanDraft): string | null | undefined {
  if (!draft.day && !draft.time) return null;
  if (!draft.day || !draft.time) return undefined;
  return cairoClockToInstant({ day: draft.day, ...draft.time }) ?? undefined;
}

function sameInstant(a: string | null, b: string | null): boolean {
  if (a === null || b === null) return a === b;
  return Date.parse(a) === Date.parse(b);
}

/** The notes as the server will keep them: cleaned, trimmed, empty = none. */
function cleanNotes(text: string): string | null {
  const cleaned = safeMultiLineText(text);
  return cleaned === '' ? null : cleaned;
}

export const ShootPlanIssues = {
  PickTime: 'pickTime',
  PickDay: 'pickDay',
  Past: 'past',
  TooLong: 'tooLong',
} as const;
export type ShootPlanIssue = (typeof ShootPlanIssues)[keyof typeof ShootPlanIssues];

export interface ShootPlanErrors {
  callTime?: ShootPlanIssue;
  prepNotes?: ShootPlanIssue;
}

/**
 * One issue per field. A call time needs both its day and its time, and a
 * changed one must be later than `now` (an unchanged one in the past is left
 * alone, so the notes can still be edited after it).
 */
export function shootPlanErrors(plan: ShootPlan, draft: ShootPlanDraft, now: Date): ShootPlanErrors {
  const errors: ShootPlanErrors = {};
  if (draft.day && !draft.time) errors.callTime = ShootPlanIssues.PickTime;
  else if (draft.time && !draft.day) errors.callTime = ShootPlanIssues.PickDay;
  else {
    const next = draftCallTime(draft);
    if (next && !sameInstant(next, plan.callTime) && Date.parse(next) <= now.getTime()) {
      errors.callTime = ShootPlanIssues.Past;
    }
  }
  if (safeMultiLineText(draft.prepNotes).length > BOOKING_PREP_NOTES_MAX) {
    errors.prepNotes = ShootPlanIssues.TooLong;
  }
  return errors;
}

/**
 * The PATCH body: only the fields that changed (absent leaves the server's
 * value), null for a cleared one. Null when nothing changed or the call time
 * is half picked (nothing to send).
 */
export function buildShootPlanBody(plan: ShootPlan, draft: ShootPlanDraft): UpdateShootPlanInput | null {
  const callTime = draftCallTime(draft);
  if (callTime === undefined) return null;
  const body: { callTime?: string | null; prepNotes?: string | null } = {};
  if (!sameInstant(callTime, plan.callTime)) body.callTime = callTime;
  const notes = cleanNotes(draft.prepNotes);
  if (notes !== (plan.prepNotes ?? null)) body.prepNotes = notes;
  return body.callTime !== undefined || body.prepNotes !== undefined ? body : null;
}

/** Show the notes counter once the text is this close to the limit. */
export const PREP_NOTES_COUNTER_FROM = BOOKING_PREP_NOTES_MAX - 200;
