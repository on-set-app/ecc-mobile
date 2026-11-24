import {
  EGYPT_SEARCH_REGION,
  MIN_SEARCH_REGION_DELTA,
  PLACE_SEARCH_LIMIT,
  geocodeQueryForEgypt,
  isSearchablePlaceQuery,
  normalizePlaceQuery,
  placeFromGeocode,
  placesFromGeocode,
  searchRegionFor,
  sortByDistance,
  toPlaceResults,
} from './place-search';

describe('normalizePlaceQuery / isSearchablePlaceQuery', () => {
  it('trims and collapses whitespace', () => {
    expect(normalizePlaceQuery('  Zamalek   club \n')).toBe('Zamalek club');
  });

  it('needs at least two characters', () => {
    expect(isSearchablePlaceQuery('a')).toBe(false);
    expect(isSearchablePlaceQuery('  a  ')).toBe(false);
    expect(isSearchablePlaceQuery('ab')).toBe(true);
    expect(isSearchablePlaceQuery('مع')).toBe(true);
  });
});

describe('geocodeQueryForEgypt', () => {
  it('names the country so the OS geocoder looks in Egypt first', () => {
    expect(geocodeQueryForEgypt('Zamalek')).toBe('Zamalek, Egypt');
  });

  it('leaves a query that already names Egypt alone', () => {
    expect(geocodeQueryForEgypt('Zamalek, egypt')).toBe('Zamalek, egypt');
    expect(geocodeQueryForEgypt('الزمالك مصر')).toBe('الزمالك مصر');
  });
});

describe('searchRegionFor', () => {
  it('searches all of Egypt before the map has a region', () => {
    expect(searchRegionFor(null)).toEqual(EGYPT_SEARCH_REGION);
  });

  it('widens a street-level view so nearby districts still count', () => {
    const region = searchRegionFor({
      latitude: 30.06,
      longitude: 31.22,
      latitudeDelta: 0.01,
      longitudeDelta: 0.01,
    });
    expect(region.latitude).toBe(30.06);
    expect(region.longitude).toBe(31.22);
    expect(region.latitudeDelta).toBe(MIN_SEARCH_REGION_DELTA);
    expect(region.longitudeDelta).toBe(MIN_SEARCH_REGION_DELTA);
  });

  it('never asks for more than the whole country', () => {
    const region = searchRegionFor({ latitude: 27, longitude: 31, latitudeDelta: 80, longitudeDelta: 120 });
    expect(region.latitudeDelta).toBe(EGYPT_SEARCH_REGION.latitudeDelta);
    expect(region.longitudeDelta).toBe(EGYPT_SEARCH_REGION.longitudeDelta);
  });

  it('falls back to Egypt for a region that is not a number', () => {
    expect(
      searchRegionFor({ latitude: Number.NaN, longitude: 31, latitudeDelta: 1, longitudeDelta: 1 }),
    ).toEqual(EGYPT_SEARCH_REGION);
  });
});

describe('toPlaceResults (the native module boundary)', () => {
  it('returns nothing for anything that is not a list', () => {
    expect(toPlaceResults(null)).toEqual([]);
    expect(toPlaceResults({ name: 'x' })).toEqual([]);
    expect(toPlaceResults('Zamalek')).toEqual([]);
  });

  it('keeps well-formed results, trimmed, with a default subtitle', () => {
    expect(
      toPlaceResults([
        { name: ' Cairo Tower ', subtitle: ' Zamalek, Cairo ', lat: 30.0459, lng: 31.2243 },
        { name: 'Cairo Opera House', lat: 30.0425, lng: 31.2243 },
      ]),
    ).toEqual([
      { name: 'Cairo Tower', subtitle: 'Zamalek, Cairo', lat: 30.0459, lng: 31.2243 },
      { name: 'Cairo Opera House', subtitle: '', lat: 30.0425, lng: 31.2243 },
    ]);
  });

  it('drops rows without a name or a real coordinate', () => {
    expect(
      toPlaceResults([
        { name: '', lat: 30, lng: 31 },
        { name: 'No coords' },
        { name: 'NaN', lat: Number.NaN, lng: 31 },
        { name: 'Off the globe', lat: 120, lng: 31 },
        { name: 'String coords', lat: '30', lng: '31' },
        null,
        { name: 'Good', lat: 30, lng: 31 },
      ]),
    ).toEqual([{ name: 'Good', subtitle: '', lat: 30, lng: 31 }]);
  });

  it('drops a repeat of the same place and caps the list', () => {
    const many = Array.from({ length: PLACE_SEARCH_LIMIT + 5 }, (_, i) => ({
      name: `Place ${i}`,
      lat: 30 + i / 100,
      lng: 31,
    }));
    expect(toPlaceResults(many)).toHaveLength(PLACE_SEARCH_LIMIT);
    expect(
      toPlaceResults([
        { name: 'Cairo Tower', subtitle: 'Zamalek', lat: 30.0459, lng: 31.2243 },
        { name: 'Cairo Tower', subtitle: 'Zamalek', lat: 30.04591, lng: 31.22431 },
      ]),
    ).toHaveLength(1);
  });
});

describe('sortByDistance', () => {
  it('puts the nearest first and leaves the input alone', () => {
    const points = [
      { lat: 31.2, lng: 29.9 }, // Alexandria
      { lat: 30.05, lng: 31.23 }, // Cairo
      { lat: 25.69, lng: 32.64 }, // Luxor
    ];
    const sorted = sortByDistance(points, { lat: 30.0, lng: 31.2 });
    expect(sorted.map((p) => p.lat)).toEqual([30.05, 31.2, 25.69]);
    expect(points[0].lat).toBe(31.2);
  });
});

describe('placeFromGeocode (the expo-location fallback)', () => {
  it('names the place from the reverse geocode and gives the area below it', () => {
    expect(
      placeFromGeocode('cairo tower', { lat: 30.0459, lng: 31.2243 }, {
        name: 'Cairo Tower',
        district: 'Zamalek',
        city: 'Cairo',
        region: 'Cairo Governorate',
      }),
    ).toEqual({
      name: 'Cairo Tower',
      subtitle: 'Zamalek, Cairo, Cairo Governorate',
      lat: 30.0459,
      lng: 31.2243,
    });
  });

  it('falls back to what was typed when the geocoder has no useful name', () => {
    // Android hands back a plus code as the name when there is no building.
    const place = placeFromGeocode('Zamalek', { lat: 30.06, lng: 31.22 }, {
      name: '3H6C+2X',
      city: 'Cairo',
    });
    expect(place.name).toBe('Zamalek');
    expect(place.subtitle).toBe('Cairo');
  });

  it('does not repeat the name in the subtitle', () => {
    const place = placeFromGeocode('giza', { lat: 30.01, lng: 31.2 }, { name: 'Giza', city: 'Giza', region: 'Giza' });
    expect(place).toEqual({ name: 'Giza', subtitle: '', lat: 30.01, lng: 31.2 });
  });

  it('works with no reverse geocode at all', () => {
    expect(placeFromGeocode('Dokki', { lat: 30.04, lng: 31.21 }, null)).toEqual({
      name: 'Dokki',
      subtitle: '',
      lat: 30.04,
      lng: 31.21,
    });
  });
});

describe('placesFromGeocode', () => {
  it('pairs each point with its address and drops repeats', () => {
    const places = placesFromGeocode(
      'maadi',
      [
        { lat: 29.96, lng: 31.25 },
        { lat: 29.96, lng: 31.25 },
        { lat: 29.97, lng: 31.26 },
      ],
      [{ name: 'Maadi', city: 'Cairo' }, { name: 'Maadi', city: 'Cairo' }, null],
    );
    expect(places).toEqual([
      { name: 'Maadi', subtitle: 'Cairo', lat: 29.96, lng: 31.25 },
      { name: 'maadi', subtitle: '', lat: 29.97, lng: 31.26 },
    ]);
  });
});
