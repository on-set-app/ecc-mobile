import { formatDayYear, formatTime, joinList, type DateLang } from '@/src/lib/date-format';

/** A tape deadline: "12 Nov, 6:00 PM" / "١٢ نوفمبر، ٦:٠٠ م" — day and 12-hour time. */
export function dueText(iso: string, lang: DateLang): string {
  return joinList([formatDayYear(iso, lang), formatTime(iso, lang)], lang);
}
