import { AR_INTL_LOCALE } from './intl-locale';

// =============================================================================
// chat-time — timestamps and day separators for the inbox + thread screens.
// -----------------------------------------------------------------------------
// Day boundaries are the VIEWER's local calendar day (a message sent at
// 23:50 Cairo time belongs to that evening, not to the UTC date). Digits
// follow the app-wide Western-digit policy via AR_INTL_LOCALE.
// =============================================================================

type Lang = 'en' | 'ar';

const DAY_MS = 24 * 60 * 60 * 1000;
/** Rows newer than this many days show a weekday instead of a date. */
const WEEKDAY_WINDOW_DAYS = 7;

function intlLocale(lang: Lang): string {
  return lang === 'ar' ? AR_INTL_LOCALE : 'en-GB';
}

function parse(iso: string): Date | null {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** Local calendar day as YYYY-MM-DD, or '' for an unparseable timestamp. */
export function localDayKey(iso: string): string {
  const d = parse(iso);
  if (!d) return '';
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${m}-${day}`;
}

/** Whole local calendar days between `iso` and `now` (0 = same day). */
export function calendarDaysAgo(iso: string, now: Date = new Date()): number {
  const d = parse(iso);
  if (!d) return Number.POSITIVE_INFINITY;
  const startOf = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  return Math.round((startOf(now) - startOf(d)) / DAY_MS);
}

export type DayBucket =
  | { kind: 'today' }
  | { kind: 'yesterday' }
  | { kind: 'weekday'; text: string }
  | { kind: 'date'; text: string };

/**
 * Which label a day gets. `today` / `yesterday` are returned as kinds so the
 * caller translates them (`messaging.today` / `messaging.yesterday`).
 */
export function dayBucket(iso: string, lang: Lang, now: Date = new Date()): DayBucket {
  const ago = calendarDaysAgo(iso, now);
  if (ago <= 0) return { kind: 'today' };
  if (ago === 1) return { kind: 'yesterday' };
  const d = parse(iso);
  if (!d) return { kind: 'date', text: '' };
  if (ago < WEEKDAY_WINDOW_DAYS) {
    return { kind: 'weekday', text: d.toLocaleDateString(intlLocale(lang), { weekday: 'long' }) };
  }
  const sameYear = d.getFullYear() === now.getFullYear();
  return {
    kind: 'date',
    text: d.toLocaleDateString(intlLocale(lang), {
      day: 'numeric',
      month: 'short',
      ...(sameYear ? null : { year: 'numeric' }),
    }),
  };
}

/** Clock time for a bubble caption ("14:05" / "2:05 م"). */
export function formatMessageTime(iso: string, lang: Lang): string {
  const d = parse(iso);
  if (!d) return '';
  return d.toLocaleTimeString(intlLocale(lang), { hour: 'numeric', minute: '2-digit' });
}

/**
 * Inbox row stamp: clock time today, then yesterday / weekday / date — the
 * WhatsApp convention both audiences already read without thinking.
 */
export function inboxStamp(iso: string, lang: Lang, now: Date = new Date()): DayBucket | { kind: 'time'; text: string } {
  const bucket = dayBucket(iso, lang, now);
  if (bucket.kind === 'today') return { kind: 'time', text: formatMessageTime(iso, lang) };
  return bucket;
}

export type ChatListEntry<T> =
  | { type: 'message'; key: string; message: T }
  | { type: 'day'; key: string; iso: string };

/**
 * Interleave day separators into a NEWEST-FIRST message list (the order an
 * inverted FlatList takes). A separator is emitted after the last — i.e.
 * oldest — message of each local day, which an inverted list draws ABOVE
 * that day's first bubble. Recomputed from the whole list, so loading an
 * older page moves the separator up rather than duplicating it.
 */
export function withDaySeparators<T extends { id: string; createdAt: string }>(
  newestFirst: readonly T[],
): ChatListEntry<T>[] {
  const out: ChatListEntry<T>[] = [];
  newestFirst.forEach((message, i) => {
    out.push({ type: 'message', key: message.id, message });
    const day = localDayKey(message.createdAt);
    const older = newestFirst[i + 1];
    if (!older || localDayKey(older.createdAt) !== day) {
      out.push({ type: 'day', key: `day-${day || message.id}`, iso: message.createdAt });
    }
  });
  return out;
}
