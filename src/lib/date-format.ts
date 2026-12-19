import { PLATFORM_TIMEZONE } from '../shared/constants/schedule';

import { AR_INTL_LOCALE } from './intl-locale';

// =============================================================================
// date-format — the one way the app writes dates and times (ON-SET 2).
// -----------------------------------------------------------------------------
// The HIG audit (2026-11-09) found four range formats and 24-hour times in
// English next to 12-hour times in Arabic. Every user-facing date now goes
// through these helpers:
//
//   formatDay          "7 Dec"          "7 ديسمبر" (Western digits, see intl-locale)
//   formatDayYear      "7 Dec 2026"     — only when the year isn't the current one
//   formatMonthYear    "Nov 2026"       — a picked month (a photo's capture month)
//   formatWeekdayDay   "Sun 4 Jan"      "الأحد، 4 يناير" (a day someone acts on)
//   formatDateRange    "7–15 Dec"  ·  "16 Dec – 20 Jan"  ·  "16 Dec 2026 – 20 Jan 2027"
//   formatWeekdayShort "Mon"            "الاثنين"
//   formatTime         "3:36 PM"        "3:36 م"   (12-hour in both languages, as
//                                                    Egypt writes times)
//
// Ranges use an en dash, never an arrow, and are wrapped in a first-strong
// isolate so an English month inside an Arabic sentence keeps its order.
// =============================================================================

export type DateLang = 'en' | 'ar';

const EN_LOCALE = 'en-GB';
const DASH = '–';
/** First-strong isolate, left-to-right isolate, pop directional isolate. */
const FSI = String.fromCharCode(0x2068);
const LRI = String.fromCharCode(0x2066);
const PDI = String.fromCharCode(0x2069);
/** No-break space: a date never wraps between its day, month and year. */
const NBSP = String.fromCharCode(0xa0);

function unbroken(text: string): string {
  return text.replace(/ /g, NBSP);
}

function locale(lang: DateLang): string {
  return lang === 'ar' ? AR_INTL_LOCALE : EN_LOCALE;
}

function toDate(value: string | Date): Date {
  return value instanceof Date ? value : new Date(value);
}

/** Compare calendar dates in the device's time zone (what the user sees). */
function parts(d: Date) {
  return { y: d.getFullYear(), m: d.getMonth(), day: d.getDate() };
}

/**
 * Each end of a two-sided range is its own isolate: with "2026 – 20" the dash
 * sits between two numbers and the Arabic bidi run scrambles both dates.
 */
function side(text: string): string {
  return `${FSI}${unbroken(text)}${PDI}`;
}

/** "7 Dec". */
export function formatDay(value: string | Date, lang: DateLang): string {
  return toDate(value).toLocaleDateString(locale(lang), { day: 'numeric', month: 'short' });
}

/**
 * "Sun 4 Jan" / "الأحد، 4 يناير": a single day the user acts on (a shoot, a
 * deadline), as the day falls in platform time (Cairo), the same clock
 * that decides "today" and "tomorrow" next to it.
 */
export function formatWeekdayDay(value: string | Date, lang: DateLang): string {
  return toDate(value).toLocaleDateString(locale(lang), {
    timeZone: PLATFORM_TIMEZONE,
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  });
}

/** "Mon" / "الاثنين" — the short weekday name. */
export function formatWeekdayShort(value: string | Date, lang: DateLang): string {
  return toDate(value).toLocaleDateString(locale(lang), { weekday: 'short' });
}

/** "7 Dec", or "7 Dec 2027" when the date is not in `now`'s year. */
export function formatDayYear(value: string | Date, lang: DateLang, now: Date = new Date()): string {
  const d = toDate(value);
  if (d.getFullYear() === now.getFullYear()) return formatDay(d, lang);
  return d.toLocaleDateString(locale(lang), { day: 'numeric', month: 'short', year: 'numeric' });
}

/**
 * "Nov 2026" / "نوفمبر 2026": a month the user picked (a photo's capture
 * month). Month-precision values are stored as the first of the month at
 * midnight UTC, so the month is read in UTC: Cairo time would still agree,
 * a device west of Greenwich would not.
 */
export function formatMonthYear(value: string | Date, lang: DateLang): string {
  return unbroken(
    toDate(value).toLocaleDateString(locale(lang), {
      timeZone: 'UTC',
      month: 'short',
      year: 'numeric',
    }),
  );
}

/**
 * A date span, shortest unambiguous form:
 *   same day                → "7 Dec"
 *   same month and year     → "7–15 Dec"
 *   same year               → "16 Nov – 2 Dec"
 *   across years / not now  → "16 Dec 2026 – 20 Jan 2027"
 */
export function formatDateRange(
  start: string | Date,
  end: string | Date | null | undefined,
  lang: DateLang,
  now: Date = new Date(),
): string {
  const a = toDate(start);
  if (!end) return formatDayYear(a, lang, now);
  const b = toDate(end);
  const pa = parts(a);
  const pb = parts(b);
  const thisYear = now.getFullYear();
  let text: string;
  if (pa.y === pb.y && pa.m === pb.m && pa.day === pb.day) {
    text = formatDayYear(a, lang, now);
  } else if (pa.y === pb.y && pa.m === pb.m) {
    const month = a.toLocaleDateString(locale(lang), { month: 'short' });
    const dayA = a.toLocaleDateString(locale(lang), { day: 'numeric' });
    const dayB = b.toLocaleDateString(locale(lang), { day: 'numeric' });
    const year = pa.y === thisYear ? '' : ` ${a.toLocaleDateString(locale(lang), { year: 'numeric' })}`;
    // The day pair is its own LTR isolate: inside Arabic text the digits
    // around the dash otherwise resolve right-to-left and read "15–7".
    text = unbroken(`${LRI}${dayA}${DASH}${dayB}${PDI} ${month}${year}`);
  } else if (pa.y === pb.y && pa.y === thisYear) {
    text = `${side(formatDay(a, lang))} ${DASH} ${side(formatDay(b, lang))}`;
  } else {
    const opts: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric' };
    text = `${side(a.toLocaleDateString(locale(lang), opts))} ${DASH} ${side(b.toLocaleDateString(locale(lang), opts))}`;
  }
  return `${FSI}${text}${PDI}`;
}

/** "3:36 PM" / "3:36 م" — 12-hour in both languages. */
export function formatTime(value: string | Date, lang: DateLang): string {
  return toDate(value).toLocaleTimeString(locale(lang), {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });
}

/** List separator: "," in English, the Arabic comma "،" in Arabic. */
export function listSeparator(lang: DateLang): string {
  return lang === 'ar' ? '، ' : ', ';
}

/** Joins items with the locale's list separator. */
export function joinList(items: readonly string[], lang: DateLang): string {
  return items.filter(Boolean).join(listSeparator(lang));
}
