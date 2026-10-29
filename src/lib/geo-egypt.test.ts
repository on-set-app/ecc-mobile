import { EgyptGovernorates } from '../shared/taxonomy/egypt';

import {
  CITY_REGION_DELTA,
  DEFAULT_MAP_CENTER,
  GOVERNORATE_CENTROIDS,
  PIN_REGION_DELTA,
  governorateCentroid,
  initialMapRegion,
} from './geo-egypt';

describe('GOVERNORATE_CENTROIDS', () => {
  it('has a centre inside Egypt for every governorate', () => {
    for (const g of EgyptGovernorates) {
      const c = GOVERNORATE_CENTROIDS[g];
      expect(c.lat).toBeGreaterThan(22);
      expect(c.lat).toBeLessThan(32);
      expect(c.lng).toBeGreaterThan(25);
      expect(c.lng).toBeLessThan(37);
    }
  });
});

describe('governorateCentroid', () => {
  it('returns null outside the taxonomy', () => {
    expect(governorateCentroid('Atlantis')).toBeNull();
    expect(governorateCentroid(null)).toBeNull();
    expect(governorateCentroid('Luxor')).toEqual(GOVERNORATE_CENTROIDS.Luxor);
  });
});

describe('initialMapRegion', () => {
  it('prefers the saved pin at street zoom', () => {
    expect(initialMapRegion({ lat: 30.1, lng: 31.3 }, 'Aswan')).toEqual({
      latitude: 30.1,
      longitude: 31.3,
      latitudeDelta: PIN_REGION_DELTA,
      longitudeDelta: PIN_REGION_DELTA,
    });
  });

  it('falls back to the governorate, then Cairo', () => {
    expect(initialMapRegion(null, 'Aswan').latitude).toBe(GOVERNORATE_CENTROIDS.Aswan.lat);
    const fallback = initialMapRegion(undefined, 'unknown');
    expect(fallback.latitude).toBe(DEFAULT_MAP_CENTER.lat);
    expect(fallback.latitudeDelta).toBe(CITY_REGION_DELTA);
  });
});
