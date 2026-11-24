import * as Location from 'expo-location';
import { Platform } from 'react-native';

import { PlaceSearchNative } from '@/modules/place-search';

import { type MapRegion } from './geo-egypt';
import { type GeocodedAddress } from './geo-match';
import {
  FALLBACK_DETAIL_LIMIT,
  PLACE_SEARCH_LIMIT,
  geocodeQueryForEgypt,
  isSearchablePlaceQuery,
  normalizePlaceQuery,
  placesFromGeocode,
  searchRegionFor,
  sortByDistance,
  toPlaceResults,
  type PlaceResult,
} from './place-search';

// =============================================================================
// Map search — the runtime half (production round 2, decision 8).
// -----------------------------------------------------------------------------
// iOS dev / TestFlight builds: the local PlaceSearch module (MKLocalSearch,
// biased to the visible map). Everything else — Android, Expo Go, web — the
// expo-location geocoder: forward-geocode the query (naming Egypt, since it
// takes no region), nearest hits first, then reverse-geocode the first few
// for a name and an area line.
//
// Errors propagate; the picker shows one quiet line and the map still works.
// =============================================================================

/** Android's geocoder needs location permission, and the producer declined it. */
export class PlaceSearchPermissionError extends Error {
  constructor() {
    super('Location permission is needed to search on this device');
    this.name = 'PlaceSearchPermissionError';
  }
}

export async function searchPlaces(rawQuery: string, region: MapRegion | null): Promise<PlaceResult[]> {
  const query = normalizePlaceQuery(rawQuery);
  if (!isSearchablePlaceQuery(query)) return [];
  const bias = searchRegionFor(region);

  if (PlaceSearchNative) {
    const raw = await PlaceSearchNative.searchAsync(query, bias, PLACE_SEARCH_LIMIT);
    return toPlaceResults(raw);
  }
  return geocoderSearch(query, bias);
}

async function geocoderSearch(query: string, bias: MapRegion): Promise<PlaceResult[]> {
  await ensureGeocoderPermission();
  const hits = await Location.geocodeAsync(geocodeQueryForEgypt(query));
  const nearest = sortByDistance(
    hits.map((h) => ({ lat: h.latitude, lng: h.longitude })),
    { lat: bias.latitude, lng: bias.longitude },
  ).slice(0, FALLBACK_DETAIL_LIMIT);
  const addresses = await Promise.all(
    nearest.map((p) =>
      Location.reverseGeocodeAsync({ latitude: p.lat, longitude: p.lng })
        .then((found): GeocodedAddress | null => found[0] ?? null)
        // A missing area line is not worth failing the whole search over.
        .catch(() => null),
    ),
  );
  return placesFromGeocode(query, nearest, addresses);
}

/**
 * Android geocoding requires foreground location permission (expo-location
 * docs). Ask once, while the producer is actively searching; iOS's geocoder
 * does not need it, and asking there would be a prompt for nothing.
 */
async function ensureGeocoderPermission(): Promise<void> {
  if (Platform.OS !== 'android') return;
  const current = await Location.getForegroundPermissionsAsync();
  if (current.granted) return;
  if (!current.canAskAgain) throw new PlaceSearchPermissionError();
  const asked = await Location.requestForegroundPermissionsAsync();
  if (!asked.granted) throw new PlaceSearchPermissionError();
}
