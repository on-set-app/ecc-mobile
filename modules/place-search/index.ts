import { requireOptionalNativeModule } from 'expo';

// =============================================================================
// PlaceSearch — local Expo module (production round 2, decision 8).
// -----------------------------------------------------------------------------
// iOS only: MKLocalSearch (ios/PlaceSearchModule.swift). Loaded OPTIONALLY —
// null in Expo Go, on web, under Jest, on Android, and in any binary built
// before this module existed — so importing it never crashes; callers fall
// back to expo-location (src/lib/place-search-client.ts).
// =============================================================================

/** Must match `Name("PlaceSearch")` in ios/PlaceSearchModule.swift. */
export const PLACE_SEARCH_MODULE_NAME = 'PlaceSearch';

/** The region MKLocalSearch biases to (a map region, in degrees). */
export interface NativeSearchRegion {
  latitude: number;
  longitude: number;
  latitudeDelta: number;
  longitudeDelta: number;
}

export interface PlaceSearchNativeModule {
  /**
   * Resolves `{ name, subtitle, lat, lng }[]` (at most `limit`); an empty list
   * when nothing matches. Rejects on network / MapKit failure. The shape is
   * re-validated in JS (`toPlaceResults`), so it is typed as unknown here.
   */
  searchAsync(query: string, region: NativeSearchRegion, limit: number): Promise<unknown>;
}

export const PlaceSearchNative =
  requireOptionalNativeModule<PlaceSearchNativeModule>(PLACE_SEARCH_MODULE_NAME);
