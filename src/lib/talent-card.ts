import type { TFunction } from 'i18next';

import type { TalentCategory } from '../shared/enums';
import type { TalentSearchRow } from '../shared/dto/talent';
import { categoryMatches } from '../shared/taxonomy/category-match';
import { isolate, ltrIsolate, numberRange } from './bidi';
import { governorateLabel } from './location-labels';
import { formatPlaybackTotal } from './reel-playback';
import { displayTalentCategory, talentCategoryLabel } from './talent-types';

// =============================================================================
// Talent card (round 4 E2, "Talent card — A") — the text and layout choices
// behind the producer's Talent grid, kept free of React Native so they are
// unit-tested under plain Node.
// -----------------------------------------------------------------------------
// The card: a 4:5 headshot, a reel badge when the talent has a reel, the name
// with the verified mark, "Actor · 25-34", then "Cairo · Active today ·
// ★ 4.8 (3)".
//
// Data: only what GET /v1/talents returns (TalentSearchRow). The row has the
// real age bucket, not a playing age, so the type line shows the bucket
// without the design's "plays". `reel` is optional on the row (older servers
// don't send it); missing and null both mean no badge.
// =============================================================================

type Lang = 'en' | 'ar';

/** Two headshots per row (R-20). */
export const TALENT_GRID_COLUMNS = 2;
/**
 * From this font scale (the iOS accessibility text sizes) the grid drops to
 * one column, so the name and type line get a full-width card instead of a
 * 150pt sliver.
 */
export const TALENT_GRID_SINGLE_COLUMN_FONT_SCALE = 1.6;

/** Columns for the Talent grid at the system text size. */
export function talentGridColumns(fontScale: number): number {
  return fontScale >= TALENT_GRID_SINGLE_COLUMN_FONT_SCALE ? 1 : TALENT_GRID_COLUMNS;
}

/**
 * Width of one card: the window less the side gutters and the gaps between
 * columns, split evenly, so a lone card on the last row lines up with the
 * pair above it (flex would stretch it by half a gap).
 */
export function talentGridCardWidth(input: {
  windowWidth: number;
  columns: number;
  gutter: number;
  gap: number;
}): number {
  const columns = Math.max(1, Math.floor(input.columns));
  const free = input.windowWidth - 2 * input.gutter - (columns - 1) * input.gap;
  return Math.max(0, Math.floor(free / columns));
}

/** A talent's reel, as far as the card needs it. */
export interface TalentCardReel {
  /** Length in whole seconds; null when the server did not record one. */
  readonly durationSec: number | null;
}

/** The row's reel; a server that doesn't send the key means none. */
export function searchRowReel(row: TalentSearchRow): TalentCardReel | null {
  return row.reel ?? null;
}

/** What the reel badge shows: always the word, the m:ss length when known. */
export interface ReelBadge {
  readonly duration: string | null;
}

/** No reel, no badge: the photo shows on its own, nothing greyed out. */
export function reelBadge(reel: TalentCardReel | null): ReelBadge | null {
  if (!reel) return null;
  const sec = reel.durationSec;
  const known = sec !== null && Number.isFinite(sec) && sec > 0;
  return { duration: known ? formatPlaybackTotal(sec) : null };
}

/**
 * The one type the card names, as shown (displayTalentCategory: the
 * design's 5). With a category filter, the talent's first category that
 * matches it (a search for models says Model, not their first-listed
 * "Actor"), by the shared rule where MODEL means "any modeling type"
 * (SET3-CONTRACT §1.2) or by the fold; otherwise the talent's first
 * category. Null for a talent with none.
 */
export function cardCategory(
  categories: readonly TalentCategory[],
  filterCategory: TalentCategory | undefined,
): TalentCategory | null {
  if (filterCategory) {
    const shownFilter = displayTalentCategory(filterCategory);
    const match = categories.find(
      (category) => categoryMatches(filterCategory, category) || displayTalentCategory(category) === shownFilter,
    );
    if (match) return displayTalentCategory(match);
  }
  const first = categories[0];
  return first === undefined ? null : displayTalentCategory(first);
}

const AGE_RANGE = /^\s*(\d+)\s*[-–_]\s*(\d+)\s*$/;

/**
 * The age bucket as shown: "25–34" in order in both languages. A shape we
 * don't recognise ("45+") is shown as sent, fenced so RTL can't flip it.
 */
export function ageBucketText(bucket: string | null): string | null {
  const value = bucket?.trim();
  if (!value) return null;
  const range = AGE_RANGE.exec(value);
  return range ? numberRange(range[1], range[2]) : isolate(value);
}

/** Inputs every card line is built from. */
export interface TalentCardInput {
  readonly row: TalentSearchRow;
  readonly reel: TalentCardReel | null;
  readonly filterCategory?: TalentCategory;
}

/** The type line's two halves, so the grid can cut the type, never the age. */
export interface TypeParts {
  readonly category: string | null;
  readonly age: string | null;
}

/** Separator between the parts of a card line. */
export const LINE_SEPARATOR = ' · ';

export function typeParts(input: TalentCardInput, t: TFunction): TypeParts {
  const category = cardCategory(input.row.categories, input.filterCategory);
  return {
    category: category
      ? talentCategoryLabel(t, category)
      : null,
    age: ageBucketText(input.row.ageBucket),
  };
}

/** "Actor · 25–34" — type and age bucket; null when the row has neither. */
export function typeLine(input: TalentCardInput, t: TFunction): string | null {
  const { category, age } = typeParts(input, t);
  const parts = [category, age].filter((part): part is string => Boolean(part));
  return parts.length > 0 ? parts.join(LINE_SEPARATOR) : null;
}

/** The photo that failed to load, and the talent it belonged to. */
export interface FailedPhoto {
  readonly rowId: string;
  readonly url: string;
}

/**
 * Whether the card draws the photo: a URL that has not failed to load for
 * this talent. The grid recycles cells, so the failure is tied to the row id
 * and URL: a cell reused for another talent (or a new photo) tries again
 * without needing an effect to reset it.
 */
export function showsPhoto(
  rowId: string,
  url: string | null,
  failed: FailedPhoto | null,
): url is string {
  if (!url) return false;
  return !(failed && failed.rowId === rowId && failed.url === url);
}

/**
 * "Cairo · Active today" — the governorate (stored cities are often Arabic
 * free text, so the UI-language governorate is the reliable place) and the
 * last-active bucket.
 */
export function placeLine(input: TalentCardInput, t: TFunction, lang: Lang): string | null {
  const gov = input.row.governorate.trim();
  const parts = [
    gov ? isolate(governorateLabel(gov, lang)) : null,
    t(`discover.lastActive.${input.row.lastActiveBucket}`, {
      defaultValue: input.row.lastActiveBucket,
    }),
  ].filter((part): part is string => Boolean(part));
  return parts.length > 0 ? parts.join(LINE_SEPARATOR) : null;
}

/**
 * In the two-column grid the rating count shows only while it is this many
 * digits or fewer ("★ 4.8 (12)"); a longer one ("(128)") would push the
 * place out of a half-width card. One column always has the room.
 */
export const GRID_RATING_COUNT_MAX_DIGITS = 2;

export function ratingCountFits(count: number, columns: number): boolean {
  if (columns <= 1) return true;
  return String(Math.trunc(Math.abs(count))).length <= GRID_RATING_COUNT_MAX_DIGITS;
}

/** What the card prints after the star: "4.8" and, when it fits, "(3)". */
export interface CardRating {
  /** One decimal, Latin digits. */
  readonly value: string;
  readonly count: number;
  /** "4.8 (3)" or "4.8", fenced LTR so RTL keeps the brackets in place. */
  readonly text: string;
}

/** Null until the first rating lands (avg is null at count 0). */
export function cardRating(row: TalentSearchRow, columns: number): CardRating | null {
  if (row.ratingCount <= 0 || row.ratingAvg === null || !Number.isFinite(row.ratingAvg)) {
    return null;
  }
  const value = row.ratingAvg.toFixed(1);
  const shown = ratingCountFits(row.ratingCount, columns)
    ? `${value} (${row.ratingCount})`
    : value;
  return { value, count: row.ratingCount, text: ltrIsolate(shown) };
}

/** Spoken reel part: "Reel, 0:48", or "Reel" when the length is unknown. */
export function reelA11yText(badge: ReelBadge, t: TFunction): string {
  return badge.duration
    ? t('discover.card.reelWithDurationA11y', { duration: badge.duration })
    : t('discover.card.reel');
}

/**
 * One VoiceOver label for the whole card: name, verified, type, place,
 * rating and reel, in reading order, with the locale's comma.
 */
export function talentCardA11yLabel(input: TalentCardInput, t: TFunction, lang: Lang): string {
  const badge = reelBadge(input.reel);
  // The spoken label always has the count; columns only matter on screen.
  const rating = cardRating(input.row, 1);
  const parts = [
    isolate(input.row.displayName),
    input.row.verified ? t('profile.verified') : null,
    typeLine(input, t),
    placeLine(input, t, lang),
    rating ? t('profile.ratedBy', { avg: rating.value, count: rating.count }) : null,
    badge ? reelA11yText(badge, t) : null,
  ].filter((part): part is string => Boolean(part));
  return parts.join(lang === 'ar' ? '، ' : ', ');
}
