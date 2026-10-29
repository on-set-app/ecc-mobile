import { type EgyptGovernorate } from '../shared/taxonomy/egypt';

import { isEgyptGovernorate } from './location-labels';

// =============================================================================
// Where the map opens (production round 1, decision 2).
// -----------------------------------------------------------------------------
// The location picker needs a sensible first view before the producer has
// dropped a pin: their saved pin, else the governorate they already picked on
// step 1, else Cairo. Centres are each governorate's capital — the place a
// shoot is most likely to be, and where the producer will start panning from.
// Keyed by the EgyptGovernorates taxonomy, so a new governorate fails tsc
// here instead of silently opening on Cairo.
// =============================================================================

export interface LatLng {
  lat: number;
  lng: number;
}

export interface MapRegion {
  latitude: number;
  longitude: number;
  latitudeDelta: number;
  longitudeDelta: number;
}

export const GOVERNORATE_CENTROIDS: Record<EgyptGovernorate, LatLng> = {
  Cairo: { lat: 30.0444, lng: 31.2357 },
  Giza: { lat: 30.0131, lng: 31.2089 },
  Alexandria: { lat: 31.2001, lng: 29.9187 },
  Qalyubia: { lat: 30.466, lng: 31.1848 },
  Sharqia: { lat: 30.5877, lng: 31.502 },
  Dakahlia: { lat: 31.0409, lng: 31.3785 },
  Gharbia: { lat: 30.7865, lng: 31.0004 },
  Monufia: { lat: 30.5527, lng: 31.0094 },
  Beheira: { lat: 31.0341, lng: 30.4682 },
  'Kafr El Sheikh': { lat: 31.1107, lng: 30.9388 },
  Damietta: { lat: 31.4165, lng: 31.8133 },
  'Port Said': { lat: 31.2653, lng: 32.3019 },
  Ismailia: { lat: 30.5965, lng: 32.2715 },
  Suez: { lat: 29.9668, lng: 32.5498 },
  'North Sinai': { lat: 31.1316, lng: 33.7984 },
  'South Sinai': { lat: 28.2366, lng: 33.6176 },
  'Red Sea': { lat: 27.2579, lng: 33.8116 },
  'New Valley': { lat: 25.439, lng: 30.5586 },
  Matrouh: { lat: 31.3543, lng: 27.2373 },
  'Beni Suef': { lat: 29.0661, lng: 31.0994 },
  Fayoum: { lat: 29.3084, lng: 30.8428 },
  Minya: { lat: 28.1099, lng: 30.7503 },
  Asyut: { lat: 27.1783, lng: 31.1859 },
  Sohag: { lat: 26.5591, lng: 31.6957 },
  Qena: { lat: 26.1551, lng: 32.716 },
  Luxor: { lat: 25.6872, lng: 32.6396 },
  Aswan: { lat: 24.0889, lng: 32.8998 },
};

export const DEFAULT_MAP_CENTER: LatLng = GOVERNORATE_CENTROIDS.Cairo;

/** City-scale zoom — the governorate fallback, before a pin exists. */
export const CITY_REGION_DELTA = 0.12;
/** Street-scale zoom — an existing pin, or "use my location". */
export const PIN_REGION_DELTA = 0.01;

/** The governorate's capital, or null for a value outside the taxonomy. */
export function governorateCentroid(governorate: string | null | undefined): LatLng | null {
  return isEgyptGovernorate(governorate) ? GOVERNORATE_CENTROIDS[governorate] : null;
}

export function regionAround(point: LatLng, delta: number): MapRegion {
  return {
    latitude: point.lat,
    longitude: point.lng,
    latitudeDelta: delta,
    longitudeDelta: delta,
  };
}

/** Existing pin → governorate centre → Cairo. */
export function initialMapRegion(
  pin: LatLng | null | undefined,
  governorate: string | null | undefined,
): MapRegion {
  if (pin) return regionAround(pin, PIN_REGION_DELTA);
  const centre = governorateCentroid(governorate);
  return regionAround(centre ?? DEFAULT_MAP_CENTER, CITY_REGION_DELTA);
}
