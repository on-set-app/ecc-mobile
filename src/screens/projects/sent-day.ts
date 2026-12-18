import { formatCalendarDay } from '@/src/lib/calendar-days';
import { sentDayIsThisWeek } from '@/src/lib/producer-today';

/** The day an offer went out: a weekday this week ("Tue"), else the date ("3 Jan"). */
export function formatSentDay(day: string, today: string, lang: 'en' | 'ar'): string {
  return sentDayIsThisWeek(day, today)
    ? formatCalendarDay(day, lang, { weekday: 'short' })
    : formatCalendarDay(day, lang);
}

/** A shoot day as "Sun 12 Jan". */
export function formatShootDay(day: string, lang: 'en' | 'ar'): string {
  return formatCalendarDay(day, lang, { weekday: 'short', day: 'numeric', month: 'short' });
}
