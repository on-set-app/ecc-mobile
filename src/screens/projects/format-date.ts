import type { TFunction } from 'i18next';

import { formatDateRange, formatDayYear, type DateLang } from '@/src/lib/date-format';
import { formatShootWindow, shootWindowDays, type ShootWindow } from '@/src/lib/shoot-window';

/**
 * A stored project date (application deadline) as "22 Nov" / "22 Nov 2027".
 * Stored as midnight UTC (the DateField encoding); the calendar day is read
 * from the ISO string itself so no time zone can move it a day.
 */
export function formatProjectDate(iso: string, lang: DateLang): string {
  return formatDayYear(dayToLocalDate(iso), lang);
}

/**
 * A project's shoot dates in one phrase, through the shared date-format
 * helper: "22–24 Dec", "16 Dec 2026 – 20 Jan 2027". Separate shoot days keep
 * the shoot-window list form ("21, 24 Nov" / "6 days · 2–20 Dec"), which a
 * range would misstate. Null when no dates are set.
 */
export function formatProjectWhen(
  project: ShootWindow,
  lang: DateLang,
  t: TFunction,
): string | null {
  if (shootWindowDays(project).length > 0) {
    return formatShootWindow(project, lang, {
      daysCount: (count) => t('roles.shootDaysCount', { count }),
    });
  }
  if (!project.shootStart) return null;
  return formatDateRange(
    dayToLocalDate(project.shootStart),
    project.shootEnd ? dayToLocalDate(project.shootEnd) : null,
    lang,
  );
}

/** "2026-12-22T00:00:00.000Z" → local midnight of 22 Dec. */
function dayToLocalDate(iso: string): Date {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  return new Date(y, (m ?? 1) - 1, d ?? 1);
}
