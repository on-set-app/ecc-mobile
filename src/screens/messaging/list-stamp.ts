import type { TFunction } from 'i18next';

import { calendarDaysAgo, dayBucket } from '@/src/lib/chat-time';
import { formatDayYear, formatTime } from '@/src/lib/date-format';

// =============================================================================
// The trailing stamp on an inbox or notification row — the Messages idiom:
// the time today ("3:36 PM"), then Yesterday, the weekday within the week,
// then the date ("7 Dec", with the year only when it isn't this one). Times
// and dates come from date-format.ts so every screen writes them one way.
// =============================================================================

export function listStamp(iso: string, lang: 'en' | 'ar', t: TFunction): string {
  const ago = calendarDaysAgo(iso);
  if (!Number.isFinite(ago)) return '';
  if (ago <= 0) return formatTime(iso, lang);
  const bucket = dayBucket(iso, lang);
  if (bucket.kind === 'yesterday') return t('messaging.yesterday');
  if (bucket.kind === 'weekday') return bucket.text;
  return formatDayYear(iso, lang);
}
