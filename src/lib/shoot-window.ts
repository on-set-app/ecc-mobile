import { ShootModes, type ShootMode } from '../shared/enums';

import { addDays } from './calendar-days';
import { AR_INTL_LOCALE } from './intl-locale';

// =============================================================================
// Shoot window display (production round 1, decision 3).
// -----------------------------------------------------------------------------
// A project shoots either over a continuous RANGE (every day start..end) or
// on separate DAYS (an explicit `YYYY-MM-DD` list). Every view carries both
// shapes — `shootMode` + `shootDays` beside the derived `shootStart` /
// `shootEnd` — and this module is the one place that turns them into a
// phrase, so the role card, role detail, project detail and review step all
// say the same thing about the same shoot.
//
//   RANGE  12 Nov 2026 → 20 Nov 2026   (open-ended ends keep the arrow)
//   DAYS   12, 15, 20 Nov              (short lists: every day, grouped by month)
//          5 days · 12–28 Nov          (long lists: count + first–last)
//
// Days are formatted in UTC: a calendar day has no timezone and must not
// acquire one on the way to the screen (see calendar-days.ts).
// =============================================================================

export type ShootWindowLang = 'en' | 'ar';

/** The schedule fields every project-carrying view exposes. */
export interface ShootWindow {
  readonly shootMode?: ShootMode | null;
  readonly shootDays?: readonly string[] | null;
  readonly shootStart: string | null;
  readonly shootEnd: string | null;
}

export interface FormatShootWindowOptions {
  /**
   * 'always' prints the year on every date (detail / review screens).
   * 'auto' (default) prints it only when some date falls outside the current
   * year or the dates span two years — the tight card layout.
   */
  readonly year?: 'auto' | 'always';
  /** DAYS lists longer than this collapse to "N days · first–last". Default 4. */
  readonly maxListedDays?: number;
  /** Localised "N days" for the collapsed form. Defaults to English. */
  readonly daysCount?: (count: number) => string;
  /** RANGE separator, e.g. rangeSeparator(lang). Defaults to → / ←. */
  readonly separator?: string;
  /** Clock for the 'auto' year rule. Tests pass a fixed date. */
  readonly now?: Date;
}

const DEFAULT_MAX_LISTED_DAYS = 4;
const DAY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

function toDay(isoOrDay: string): string | null {
  const day = isoOrDay.slice(0, 10);
  return DAY_PATTERN.test(day) ? day : null;
}

function intlLocale(lang: ShootWindowLang): string {
  return lang === 'ar' ? AR_INTL_LOCALE : 'en-GB';
}

function formatDay(
  day: string,
  lang: ShootWindowLang,
  parts: { month: boolean; year: boolean },
): string {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString(intlLocale(lang), {
    day: 'numeric',
    month: parts.month ? 'short' : undefined,
    year: parts.year ? 'numeric' : undefined,
    timeZone: 'UTC',
  });
}

function wantsYear(days: readonly string[], options: FormatShootWindowOptions): boolean {
  if (options.year === 'always') return true;
  const years = new Set(days.map((d) => Number(d.slice(0, 4))));
  const current = (options.now ?? new Date()).getUTCFullYear();
  return years.size > 1 || [...years].some((y) => y !== current);
}

/** The DAYS list actually in force: valid, sorted, de-duplicated. */
export function shootWindowDays(window: ShootWindow): string[] {
  if (window.shootMode !== ShootModes.Days || !window.shootDays?.length) return [];
  const valid = window.shootDays.map(toDay).filter((d): d is string => d !== null);
  return [...new Set(valid)].sort();
}

export interface ShootDayRun {
  readonly start: string;
  readonly end: string;
}

/**
 * Consecutive days collapsed into runs: 12, 13, 15 → [12–13], [15–15].
 * Used where one entry per run reads better than one per day (a device
 * calendar event) — never to fill the gaps between runs.
 */
export function shootDayRuns(days: readonly string[]): ShootDayRun[] {
  const sorted = [...new Set(days)].sort();
  const runs: ShootDayRun[] = [];
  for (const day of sorted) {
    const last = runs[runs.length - 1];
    if (last && addDays(last.end, 1) === day) {
      runs[runs.length - 1] = { start: last.start, end: day };
    } else {
      runs.push({ start: day, end: day });
    }
  }
  return runs;
}

/** "12, 15, 20 Nov" — days grouped by month, the month written once per group. */
function formatDayList(
  days: readonly string[],
  lang: ShootWindowLang,
  showYear: boolean,
): string {
  const comma = lang === 'ar' ? '، ' : ', ';
  const groups: string[][] = [];
  for (const day of days) {
    const last = groups[groups.length - 1];
    if (last && last[0].slice(0, 7) === day.slice(0, 7)) last.push(day);
    else groups.push([day]);
  }
  return groups
    .map((group) =>
      group
        .map((day, i) =>
          formatDay(day, lang, {
            month: i === group.length - 1,
            year: showYear && i === group.length - 1,
          }),
        )
        .join(comma),
    )
    .join(comma);
}

/** "12–28 Nov" in one month, "28 Oct–3 Nov" across two. */
function formatSpan(
  first: string,
  last: string,
  lang: ShootWindowLang,
  showYear: boolean,
): string {
  const sameMonth = first.slice(0, 7) === last.slice(0, 7);
  const sameYear = first.slice(0, 4) === last.slice(0, 4);
  const from = formatDay(first, lang, {
    month: !sameMonth,
    year: showYear && !sameYear,
  });
  return `${from}–${formatDay(last, lang, { month: true, year: showYear })}`;
}

function formatRange(
  window: ShootWindow,
  lang: ShootWindowLang,
  options: FormatShootWindowOptions,
): string | null {
  const start = window.shootStart ? toDay(window.shootStart) : null;
  const end = window.shootEnd ? toDay(window.shootEnd) : null;
  if (!start && !end) return null;
  const showYear = wantsYear([start, end].filter((d): d is string => d !== null), options);
  const fmt = (day: string) => formatDay(day, lang, { month: true, year: showYear });
  const arrow = options.separator ?? (lang === 'ar' ? '←' : '→');
  if (start && end) return start === end ? fmt(start) : `${fmt(start)} ${arrow} ${fmt(end)}`;
  if (start) return `${fmt(start)} ${arrow}`;
  return `${arrow} ${fmt(end as string)}`;
}

/**
 * One phrase for a project's shoot dates, or null when nothing is set.
 * DAYS with an empty list falls back to the RANGE reading of
 * shootStart/shootEnd, so a half-migrated row still shows something true.
 */
export function formatShootWindow(
  window: ShootWindow,
  lang: ShootWindowLang,
  options: FormatShootWindowOptions = {},
): string | null {
  const days = shootWindowDays(window);
  if (days.length === 0) return formatRange(window, lang, options);

  const showYear = wantsYear(days, options);
  if (days.length === 1) return formatDay(days[0], lang, { month: true, year: showYear });

  const max = options.maxListedDays ?? DEFAULT_MAX_LISTED_DAYS;
  if (days.length <= max) return formatDayList(days, lang, showYear);

  const count = options.daysCount
    ? options.daysCount(days.length)
    : `${days.length} days`;
  return `${count} · ${formatSpan(days[0], days[days.length - 1], lang, showYear)}`;
}
