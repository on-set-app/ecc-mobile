// =============================================================================
// tape-dates — due-date presets + formatting for self-tape requests.
// -----------------------------------------------------------------------------
// The request sheet offers preset chips (None / 3 days / 7 days) instead of
// a date picker; the chosen preset is materialized client-side into the ISO
// datetime string CreateTapeRequestInput.dueAt expects. Pure functions so
// the arithmetic is unit-testable.
// =============================================================================
import { AR_INTL_LOCALE } from './intl-locale';

const DAY_MS = 24 * 60 * 60 * 1000;

// Preset chip order = render order in the sheet. `days: null` = no due date.
export const TAPE_DUE_PRESETS = [
  { key: 'dueNone', days: null },
  { key: 'due3', days: 3 },
  { key: 'due7', days: 7 },
] as const;
export type TapeDuePresetKey = (typeof TAPE_DUE_PRESETS)[number]['key'];

/** ISO datetime `days` from now, or undefined for the "no due date" preset. */
export function dueAtForPresetDays(
  days: number | null,
  now: number = Date.now(),
): string | undefined {
  if (days === null) return undefined;
  return new Date(now + days * DAY_MS).toISOString();
}

/** True when a due date exists and is in the past. */
export function isTapeOverdue(
  dueAt: string | null,
  now: number = Date.now(),
): boolean {
  if (!dueAt) return false;
  const due = new Date(dueAt).getTime();
  return Number.isFinite(due) && due < now;
}

/** Short localized date (e.g. "12 Jul" / "١٢ يوليو") for due/submitted rows. */
export function formatTapeDate(iso: string, lang: 'en' | 'ar'): string {
  return new Date(iso).toLocaleDateString(lang === 'ar' ? AR_INTL_LOCALE : 'en-GB', {
    day: 'numeric',
    month: 'short',
  });
}
