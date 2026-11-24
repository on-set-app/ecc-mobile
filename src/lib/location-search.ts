import { EgyptGovernorates, MajorCities, type EgyptGovernorate } from '../shared/taxonomy/egypt';

import { CITY_ALIASES, GOVERNORATE_ALIASES } from './geo-match';
import { cityLabel, governorateLabel, isEgyptGovernorate, type LocationLang } from './location-labels';

// =============================================================================
// Location search + display for the LocationSheet (production round 2,
// decision 5).
// -----------------------------------------------------------------------------
// One sheet replaces the governorate / city chip rows: a search field over
// the 27 governorates, each opening its cities. People type a place the way
// they say it — "جيزة" without the article, "اسكندريه" with a plain alef and
// a haa, "6 October", "Menoufia" — so both the query and every name are
// folded to one comparison form, and both scripts are searched whatever the
// UI language is. Cities are searched across every governorate, so a talent
// in Sheikh Zayed does not have to know it is filed under Giza.
//
// The taxonomy KEY is still what gets stored; labels are display only.
// =============================================================================

/** The four governorates most users live in — listed first in the sheet. */
export const POPULAR_GOVERNORATES = [
  'Cairo',
  'Giza',
  'Alexandria',
  'Qalyubia',
] as const satisfies readonly EgyptGovernorate[];

export const LOCATION_PICK_MODES = {
  /** One pick: the governorate. Sign-up and the talent profile store only this. */
  GOVERNORATE: 'governorate',
  /** Governorate, then one of its cities. */
  CITY: 'city',
} as const satisfies Record<string, string>;

export type LocationPickMode = (typeof LOCATION_PICK_MODES)[keyof typeof LOCATION_PICK_MODES];

/** A picked place: a taxonomy governorate key and, in city mode, a city key. */
export interface LocationValue {
  readonly governorate: EgyptGovernorate;
  readonly city: string | null;
}

export type LocationHit =
  | { readonly kind: 'governorate'; readonly governorate: EgyptGovernorate }
  | { readonly kind: 'city'; readonly governorate: EgyptGovernorate; readonly city: string };

/** A one-letter query matches most of the list; keep the sheet scannable. */
export const LOCATION_SEARCH_LIMIT = 25;

// Spellings only a person types (the geocoder alias tables in geo-match.ts
// cover the transliterations). Arabic writes the October and Ramadan cities
// with the number, not the ordinal word the taxonomy label uses.
const SEARCH_ONLY_CITY_ALIASES: Readonly<Record<string, readonly string[]>> = {
  '6th of October': ['6 أكتوبر', 'مدينة 6 أكتوبر'],
  '10th of Ramadan': ['10 رمضان', 'العاشر'],
};

const ARABIC_ARTICLE = 'ال';
// Tashkeel, superscript alef, Quranic marks and tatweel.
const ARABIC_MARKS = /[ً-ٰٟۖ-ۭـ]/g;
const LATIN_COMBINING_MARKS = /[̀-ͯ]/g;
const ARABIC_INDIC_ZERO = 0x0660;
const PERSIAN_ZERO = 0x06f0;

/**
 * The comparison form of a place name or a query: lowercase, no accents,
 * no Arabic marks, the alef forms / taa marbuta / alef maqsura folded, Arabic
 * digits read as Western, punctuation as spaces, spaces collapsed.
 */
export function normalizeSearchText(raw: string): string {
  return raw
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - ARABIC_INDIC_ZERO))
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - PERSIAN_ZERO))
    .normalize('NFD')
    .replace(LATIN_COMBINING_MARKS, '')
    .replace(ARABIC_MARKS, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

const withoutArticle = (word: string): string =>
  word.startsWith(ARABIC_ARTICLE) && word.length > ARABIC_ARTICLE.length + 1
    ? word.slice(ARABIC_ARTICLE.length)
    : word;

interface SearchName {
  readonly full: string;
  readonly compact: string;
  readonly words: readonly string[];
}

function toSearchName(name: string): SearchName {
  const full = normalizeSearchText(name);
  const raw = full.split(' ').filter(Boolean);
  return {
    full,
    compact: raw.join(''),
    words: [...new Set([...raw, ...raw.map(withoutArticle)])],
  };
}

const SCORE = { EXACT: 0, PREFIX: 1, CONTAINS: 2 } as const;
type Score = (typeof SCORE)[keyof typeof SCORE];

interface Query {
  readonly full: string;
  readonly compact: string;
}

function scoreName(name: SearchName, query: Query): Score | null {
  if (name.full === query.full || name.compact === query.compact) return SCORE.EXACT;
  if (name.words.some((w) => w === query.full)) return SCORE.EXACT;
  if (
    name.full.startsWith(query.full) ||
    name.compact.startsWith(query.compact) ||
    name.words.some((w) => w.startsWith(query.full))
  ) {
    return SCORE.PREFIX;
  }
  return name.compact.includes(query.compact) ? SCORE.CONTAINS : null;
}

function bestScore(names: readonly SearchName[], query: Query): Score | null {
  let best: Score | null = null;
  for (const name of names) {
    const score = scoreName(name, query);
    if (score !== null && (best === null || score < best)) best = score;
  }
  return best;
}

interface IndexedPlace {
  readonly hit: LocationHit;
  readonly names: readonly SearchName[];
}

// Built once: 27 governorates and their cities, each with its English key,
// Arabic label and the known alternative spellings.
const PLACE_INDEX: readonly IndexedPlace[] = EgyptGovernorates.flatMap((governorate) => [
  {
    hit: { kind: 'governorate', governorate } as const,
    names: [
      governorate,
      governorateLabel(governorate, 'ar'),
      ...(GOVERNORATE_ALIASES[governorate] ?? []),
    ].map(toSearchName),
  },
  ...MajorCities[governorate].map((city) => ({
    hit: { kind: 'city', governorate, city } as const,
    names: [
      city,
      cityLabel(city, 'ar'),
      ...(CITY_ALIASES[city] ?? []),
      ...(SEARCH_ONLY_CITY_ALIASES[city] ?? []),
    ].map(toSearchName),
  })),
]);

function hitLabel(hit: LocationHit, lang: LocationLang): string {
  return hit.kind === 'governorate' ? governorateLabel(hit.governorate, lang) : cityLabel(hit.city, lang);
}

/** The key a label sorts by: Arabic lists ignore the article. */
function sortKey(label: string, lang: LocationLang): string {
  const folded = normalizeSearchText(label);
  return lang === 'ar' ? folded.split(' ').map(withoutArticle).join(' ') : folded;
}

export interface LocationSearchOptions {
  readonly lang: LocationLang;
  readonly mode: LocationPickMode;
}

/**
 * Governorates and cities matching `rawQuery`, best first: exact names, then
 * a name or word starting with the query, then the query anywhere inside.
 * Ties put a governorate before a city, then the reader's alphabet.
 *
 * In governorate mode a city whose name IS its governorate ("Giza" in Giza)
 * is dropped: it would only repeat the governorate row above it.
 */
export function searchLocations(rawQuery: string, options: LocationSearchOptions): LocationHit[] {
  const full = normalizeSearchText(rawQuery);
  if (!full) return [];
  const query: Query = { full, compact: full.replace(/ /g, '') };

  const scored: { hit: LocationHit; score: Score; key: string }[] = [];
  for (const place of PLACE_INDEX) {
    const { hit } = place;
    if (
      options.mode === LOCATION_PICK_MODES.GOVERNORATE &&
      hit.kind === 'city' &&
      hit.city === hit.governorate
    ) {
      continue;
    }
    const score = bestScore(place.names, query);
    if (score === null) continue;
    scored.push({ hit, score, key: sortKey(hitLabel(hit, options.lang), options.lang) });
  }

  return scored
    .sort(
      (a, b) =>
        a.score - b.score ||
        (a.hit.kind === b.hit.kind ? 0 : a.hit.kind === 'governorate' ? -1 : 1) ||
        a.key.localeCompare(b.key, options.lang),
    )
    .slice(0, LOCATION_SEARCH_LIMIT)
    .map((entry) => entry.hit);
}

export interface GovernorateSections {
  readonly popular: readonly EgyptGovernorate[];
  readonly rest: readonly EgyptGovernorate[];
}

/** The sheet's two lists: the popular four, then the rest by the reader's alphabet. */
export function governorateSections(lang: LocationLang): GovernorateSections {
  const popular: ReadonlySet<string> = new Set<string>(POPULAR_GOVERNORATES);
  const rest = EgyptGovernorates.filter((g) => !popular.has(g))
    .map((g) => ({ g, key: sortKey(governorateLabel(g, lang), lang) }))
    .sort((a, b) => a.key.localeCompare(b.key, lang))
    .map(({ g }) => g);
  return { popular: [...POPULAR_GOVERNORATES], rest };
}

/**
 * The field's one line, in the order it was picked: "Giza, 6th of October" /
 * "الجيزة، السادس من أكتوبر". A city named like its governorate, or no city,
 * shows the governorate alone.
 */
export function formatLocationValue(value: LocationValue | null, lang: LocationLang): string {
  if (!value) return '';
  const govText = governorateLabel(value.governorate, lang);
  const city = value.city?.trim() ?? '';
  if (!city || city === value.governorate) return govText;
  const cityText = cityLabel(city, lang);
  if (cityText === govText) return govText;
  // Arabic takes its own comma; a Latin one sits on the wrong side in RTL.
  return lang === 'ar' ? `${govText}، ${cityText}` : `${govText}, ${cityText}`;
}

/** A stored governorate / city pair as a field value; null unless the governorate is a taxonomy key. */
export function toLocationValue(
  governorate: string | null | undefined,
  city: string | null | undefined,
): LocationValue | null {
  if (!isEgyptGovernorate(governorate)) return null;
  const trimmed = city?.trim() ?? '';
  return { governorate, city: trimmed.length > 0 ? trimmed : null };
}
