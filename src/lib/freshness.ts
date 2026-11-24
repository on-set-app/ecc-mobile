import type { ShotType } from '../shared/enums';

// =============================================================================
// Freshness v1 (ON-SET Phase 4) — pure, client-computed photo-age math.
// -----------------------------------------------------------------------------
// No cron, no server column: every number derives from
// `capturedAt ?? createdAt` at render time. All month math is UTC and
// DAY-AWARE: a month is only counted once the day-of-month is reached, so
// a Dec 31 upload is 11 months old on Dec 1 (not 12). `capturedAt` is
// stored as the first of the month, so first-of-month values behave
// exactly like a pure calendar delta; the day-awareness exists for the
// `createdAt` fallback (a full timestamp) and for videos/showreel, which
// never carry `capturedAt`. Future dates clamp to age 0.
//
// Thresholds pinned by the Phase 4 plan (§1.6):
//   - tile age badge shows at ≥ 6 months
//   - banner state: 0 <6mo · 1 6–9mo · 2 9–12mo · 3 ≥12mo
//   - reminders triage: ≥12 "now" · 9–12 "soon" · <9 "ok"
// =============================================================================

/** The five industry-ordered typed photo slots (excludes OTHER). */
export const TYPED_PHOTO_SLOTS = [
  'HEADSHOT',
  'FULL_BODY',
  'PROFILE',
  'THREE_QUARTER',
  'DIGITALS',
] as const satisfies readonly ShotType[];
export type TypedPhotoSlot = (typeof TYPED_PHOTO_SLOTS)[number];

export function isTypedPhotoSlot(value: string | null): value is TypedPhotoSlot {
  return value !== null && (TYPED_PHOTO_SLOTS as readonly string[]).includes(value);
}

/**
 * i18n key + EN fallback per typed slot — shared by the gallery manager
 * slot cells and the reminders rows so the labels can't drift.
 */
export const SLOT_LABELS: Record<TypedPhotoSlot, { key: string; defaultValue: string }> = {
  HEADSHOT: { key: 'profile.gallery.slot.HEADSHOT', defaultValue: 'Headshot' },
  FULL_BODY: { key: 'profile.gallery.slot.FULL_BODY', defaultValue: 'Full body' },
  PROFILE: { key: 'profile.gallery.slot.PROFILE', defaultValue: 'Side profile' },
  THREE_QUARTER: { key: 'profile.gallery.slot.THREE_QUARTER', defaultValue: '3/4 length' },
  DIGITALS: { key: 'profile.gallery.slot.DIGITALS', defaultValue: 'Digitals' },
};

/** Tile age badge ("Nmo") appears at this age. */
export const FRESHNESS_BADGE_MIN_MONTHS = 6;
/** Reminders: "coming up soon" starts here. */
export const FRESHNESS_SOON_MONTHS = 9;
/** Reminders: "needs updating now" starts here. */
export const FRESHNESS_STALE_MONTHS = 12;

/**
 * Age reported when NEITHER `capturedAt` nor `createdAt` parses. Bad data
 * must never masquerade as a fresh photo (that silently suppresses the
 * badge, the banner and the reminder row) — so it reads as stale and the
 * owner is prompted to re-upload.
 */
export const FRESHNESS_UNKNOWN_AGE_MONTHS = FRESHNESS_STALE_MONTHS;

/** 0 fresh · 1 gentle nudge · 2 update prompt · 3 over a year. */
export type FreshnessState = 0 | 1 | 2 | 3;
export type TriageBucket = 'now' | 'soon' | 'ok';

/** `new Date(...)` but `null` instead of an Invalid Date. */
function parseUtcDate(value: string | null | undefined): Date | null {
  if (value == null || value === '') return null;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

/**
 * Whole elapsed months (UTC) between `from` and `to`, day-aware: the month
 * does not tick over until the day-of-month is reached. Short months clamp
 * naturally (Jan 31 → Feb 28 is 0 months, → Mar 31 is 2).
 */
function wholeMonthsBetweenUtc(from: Date, to: Date): number {
  const months =
    (to.getUTCFullYear() - from.getUTCFullYear()) * 12 +
    (to.getUTCMonth() - from.getUTCMonth());
  return to.getUTCDate() < from.getUTCDate() ? months - 1 : months;
}

/**
 * Whole elapsed months (UTC) between the photo's self-declared capture
 * month (falling back to its upload date) and `now`. Future dates clamp
 * to 0 — a photo can't be negative months old.
 *
 * A malformed `capturedAt` falls through to `createdAt`; when neither
 * parses the asset reads as stale (`FRESHNESS_UNKNOWN_AGE_MONTHS`) rather
 * than silently fresh.
 */
export function photoAgeMonths(
  capturedAt: string | null,
  createdAt: string,
  now: Date = new Date(),
): number {
  const reference = parseUtcDate(capturedAt) ?? parseUtcDate(createdAt);
  if (reference === null) return FRESHNESS_UNKNOWN_AGE_MONTHS;
  return Math.max(0, wholeMonthsBetweenUtc(reference, now));
}

/**
 * Owner banner state from the OLDEST filled typed-slot photo age.
 * `null` (no typed-slot photos at all) reads as state 0 — the
 * completeness card owns the "you have no photos" story, not the banner.
 */
export function freshnessState(oldestFilledSlotMonths: number | null): FreshnessState {
  if (oldestFilledSlotMonths === null) return 0;
  if (oldestFilledSlotMonths >= FRESHNESS_STALE_MONTHS) return 3;
  if (oldestFilledSlotMonths >= FRESHNESS_SOON_MONTHS) return 2;
  if (oldestFilledSlotMonths >= FRESHNESS_BADGE_MIN_MONTHS) return 1;
  return 0;
}

/** Reminders screen triage: which section a row lands in. */
export function triageBucket(months: number): TriageBucket {
  if (months >= FRESHNESS_STALE_MONTHS) return 'now';
  if (months >= FRESHNESS_SOON_MONTHS) return 'soon';
  return 'ok';
}

/** Minimal media shape — structural so the lib stays dependency-free. */
export interface FreshnessMediaLike {
  readonly kind: string;
  readonly shotType: string | null;
  readonly capturedAt: string | null;
  readonly createdAt: string;
}

/**
 * Age (months) of the oldest IMAGE occupying one of the five typed slots,
 * or null when no typed-slot photo exists. Drives the banner state.
 */
export function oldestTypedSlotAgeMonths(
  media: readonly FreshnessMediaLike[],
  now: Date = new Date(),
): number | null {
  let oldest: number | null = null;
  for (const item of media) {
    if (item.kind !== 'IMAGE' || !isTypedPhotoSlot(item.shotType)) continue;
    const age = photoAgeMonths(item.capturedAt, item.createdAt, now);
    if (oldest === null || age > oldest) oldest = age;
  }
  return oldest;
}
