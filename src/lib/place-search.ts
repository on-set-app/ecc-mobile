import { type LatLng, type MapRegion } from './geo-egypt';
import { PLUS_CODE, type GeocodedAddress } from './geo-match';

// =============================================================================
// Map search — the pure half (production round 2, decision 8).
// -----------------------------------------------------------------------------
// The location picker gets a search bar. On iOS the results come from the
// local `PlaceSearch` Expo module (MKLocalSearch — the same Apple Maps data
// as the map under it); everywhere else from expo-location's geocoder. Both
// end up as `PlaceResult`, and everything that decides what a result is —
// validating what native code hands back, biasing to Egypt, naming a bare
// geocoder coordinate — lives here so it can be tested without a device.
// =============================================================================

export interface PlaceResult {
  readonly name: string;
  /** The area under the name ("Zamalek, Cairo"); may be empty. */
  readonly subtitle: string;
  readonly lat: number;
  readonly lng: number;
}

/** One letter matches half the country; two is where results start to mean something. */
export const PLACE_SEARCH_MIN_CHARS = 2;
/** Wait for a pause in typing before asking the geocoder (both throttle). */
export const PLACE_SEARCH_DEBOUNCE_MS = 350;
export const PLACE_SEARCH_LIMIT = 10;
/** Fallback only: each geocoder hit needs its own reverse geocode to get a name. */
export const FALLBACK_DETAIL_LIMIT = 5;

/** The whole country — the bias before the map has reported a region. */
export const EGYPT_SEARCH_REGION: MapRegion = {
  latitude: 26.8,
  longitude: 30.8,
  latitudeDelta: 10,
  longitudeDelta: 12.5,
};

/**
 * ~55 km. At street zoom the visible region is a few blocks, and a producer
 * searching "Dokki" from Zamalek still means the Dokki next door.
 */
export const MIN_SEARCH_REGION_DELTA = 0.5;

const COUNTRY_SUFFIX = ', Egypt';
const NAMES_EGYPT = /\begypt\b|مصر/i;
/** ~11 m: two results this close with the same name are the same place. */
const DEDUPE_DECIMALS = 4;
const MAX_LAT = 90;
const MAX_LNG = 180;

export function normalizePlaceQuery(raw: string): string {
  return raw.replace(/\s+/g, ' ').trim();
}

export function isSearchablePlaceQuery(raw: string): boolean {
  return [...normalizePlaceQuery(raw)].length >= PLACE_SEARCH_MIN_CHARS;
}

/** The geocoder fallback has no region bias, so the query names the country. */
export function geocodeQueryForEgypt(query: string): string {
  return NAMES_EGYPT.test(query) ? query : `${query}${COUNTRY_SUFFIX}`;
}

const clamp = (n: number, min: number, max: number): number => Math.min(max, Math.max(min, n));

/** The visible map region, widened to at least a city and at most the country. */
export function searchRegionFor(region: MapRegion | null | undefined): MapRegion {
  if (
    !region ||
    ![region.latitude, region.longitude, region.latitudeDelta, region.longitudeDelta].every(
      Number.isFinite,
    )
  ) {
    return EGYPT_SEARCH_REGION;
  }
  return {
    latitude: region.latitude,
    longitude: region.longitude,
    latitudeDelta: clamp(region.latitudeDelta, MIN_SEARCH_REGION_DELTA, EGYPT_SEARCH_REGION.latitudeDelta),
    longitudeDelta: clamp(
      region.longitudeDelta,
      MIN_SEARCH_REGION_DELTA,
      EGYPT_SEARCH_REGION.longitudeDelta,
    ),
  };
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

const isCoordinate = (value: unknown, max: number): value is number =>
  typeof value === 'number' && Number.isFinite(value) && Math.abs(value) <= max;

function dedupeKey(place: PlaceResult): string {
  return [
    place.name.toLowerCase(),
    place.lat.toFixed(DEDUPE_DECIMALS),
    place.lng.toFixed(DEDUPE_DECIMALS),
  ].join('|');
}

function uniqueCapped(places: readonly PlaceResult[], limit: number): PlaceResult[] {
  const seen = new Set<string>();
  const out: PlaceResult[] = [];
  for (const place of places) {
    const key = dedupeKey(place);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(place);
    if (out.length >= limit) break;
  }
  return out;
}

/**
 * What the native module resolved, checked before the UI trusts it: a list
 * of `{ name, subtitle?, lat, lng }`, with blank names and impossible
 * coordinates dropped, repeats removed, capped.
 */
export function toPlaceResults(raw: unknown, limit: number = PLACE_SEARCH_LIMIT): PlaceResult[] {
  if (!Array.isArray(raw)) return [];
  const places: PlaceResult[] = [];
  for (const item of raw) {
    if (!isRecord(item)) continue;
    const name = typeof item.name === 'string' ? item.name.trim() : '';
    if (!name || !isCoordinate(item.lat, MAX_LAT) || !isCoordinate(item.lng, MAX_LNG)) continue;
    const subtitle = typeof item.subtitle === 'string' ? item.subtitle.trim() : '';
    places.push({ name, subtitle, lat: item.lat, lng: item.lng });
  }
  return uniqueCapped(places, limit);
}

/** Squared equirectangular distance — enough to rank, cheap, no trig per pair. */
function distanceRank(a: LatLng, b: LatLng): number {
  const dLat = a.lat - b.lat;
  const dLng = (a.lng - b.lng) * Math.cos((b.lat * Math.PI) / 180);
  return dLat * dLat + dLng * dLng;
}

export function sortByDistance<T extends LatLng>(points: readonly T[], center: LatLng): T[] {
  return [...points].sort((a, b) => distanceRank(a, center) - distanceRank(b, center));
}

const clean = (value: string | null | undefined): string => value?.trim() ?? '';

/**
 * A geocoder hit as a result. expo-location's forward geocode returns only a
 * coordinate, so the name and area come from reverse-geocoding it: the
 * place's own name unless it is an Android plus code, else the street, else
 * what the producer typed.
 */
export function placeFromGeocode(
  query: string,
  point: LatLng,
  address: GeocodedAddress | null,
): PlaceResult {
  const ownName = clean(address?.name);
  const street = [clean(address?.streetNumber), clean(address?.street)].filter(Boolean).join(' ');
  const name = (ownName && !PLUS_CODE.test(ownName) ? ownName : street) || query;
  const seen = new Set([name.toLowerCase()]);
  const area: string[] = [];
  for (const part of [address?.district, address?.city, address?.region].map(clean)) {
    if (!part || seen.has(part.toLowerCase())) continue;
    seen.add(part.toLowerCase());
    area.push(part);
  }
  return { name, subtitle: area.join(', '), lat: point.lat, lng: point.lng };
}

export function placesFromGeocode(
  query: string,
  points: readonly LatLng[],
  addresses: readonly (GeocodedAddress | null)[],
): PlaceResult[] {
  return uniqueCapped(
    points.map((point, i) => placeFromGeocode(query, point, addresses[i] ?? null)),
    PLACE_SEARCH_LIMIT,
  );
}
