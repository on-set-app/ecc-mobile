import { EgyptGovernorates } from '../shared/taxonomy/egypt';

import {
  LOCATION_PICK_MODES,
  LOCATION_SEARCH_LIMIT,
  POPULAR_GOVERNORATES,
  formatLocationValue,
  governorateSections,
  normalizeSearchText,
  searchLocations,
  toLocationValue,
  type LocationHit,
} from './location-search';

const { GOVERNORATE, CITY } = LOCATION_PICK_MODES;

/** "Giza" / "6th of October@Giza" — compact, readable expectations. */
const describeHit = (hit: LocationHit): string =>
  hit.kind === 'governorate' ? hit.governorate : `${hit.city}@${hit.governorate}`;

describe('normalizeSearchText', () => {
  it('folds the alef forms, taa marbuta and alef maqsura', () => {
    expect(normalizeSearchText('أسوان')).toBe(normalizeSearchText('اسوان'));
    expect(normalizeSearchText('الإسكندرية')).toBe('الاسكندريه');
    expect(normalizeSearchText('آمنة')).toBe('امنه');
    expect(normalizeSearchText('مرسى')).toBe('مرسي');
  });

  it('drops Arabic diacritics and tatweel', () => {
    expect(normalizeSearchText('القَاهِرَة')).toBe('القاهره');
    expect(normalizeSearchText('القـــاهرة')).toBe('القاهره');
  });

  it('lowercases Latin, strips accents and punctuation, collapses spaces', () => {
    expect(normalizeSearchText('  Kafr   El-Sheikh ')).toBe('kafr el sheikh');
    expect(normalizeSearchText("Shamal Sina'")).toBe('shamal sina');
    expect(normalizeSearchText('Fayoúm')).toBe('fayoum');
  });

  it('reads Arabic-Indic digits as Western digits', () => {
    expect(normalizeSearchText('٦ أكتوبر')).toBe('6 اكتوبر');
    expect(normalizeSearchText('۱۰ رمضان')).toBe('10 رمضان');
  });
});

describe('searchLocations', () => {
  it('returns nothing for an empty or punctuation-only query', () => {
    expect(searchLocations('', { lang: 'en', mode: CITY })).toEqual([]);
    expect(searchLocations('   ', { lang: 'ar', mode: CITY })).toEqual([]);
    expect(searchLocations('-', { lang: 'en', mode: CITY })).toEqual([]);
  });

  it('matches the English label whatever the UI language', () => {
    const hits = searchLocations('giza', { lang: 'ar', mode: CITY }).map(describeHit);
    expect(hits[0]).toBe('Giza');
    expect(hits).toContain('Giza@Giza');
  });

  it('matches the Arabic label without the article or with other alef/taa forms', () => {
    expect(searchLocations('جيزة', { lang: 'ar', mode: CITY }).map(describeHit)[0]).toBe('Giza');
    expect(searchLocations('الاسكندريه', { lang: 'en', mode: CITY }).map(describeHit)[0]).toBe(
      'Alexandria',
    );
    expect(searchLocations('اسوان', { lang: 'ar', mode: GOVERNORATE }).map(describeHit)).toEqual([
      'Aswan',
    ]);
  });

  it('finds a city inside any governorate and names its owner', () => {
    const [first] = searchLocations('zayed', { lang: 'en', mode: CITY });
    expect(first).toEqual({ kind: 'city', governorate: 'Giza', city: 'Sheikh Zayed' });
    const [ar] = searchLocations('المعادي', { lang: 'ar', mode: CITY });
    expect(ar).toEqual({ kind: 'city', governorate: 'Cairo', city: 'Maadi' });
  });

  it('knows the ways people actually write a place', () => {
    expect(searchLocations('6 october', { lang: 'en', mode: CITY }).map(describeHit)[0]).toBe(
      '6th of October@Giza',
    );
    expect(searchLocations('٦ أكتوبر', { lang: 'ar', mode: CITY }).map(describeHit)[0]).toBe(
      '6th of October@Giza',
    );
    expect(searchLocations('menoufia', { lang: 'en', mode: CITY }).map(describeHit)[0]).toBe(
      'Monufia',
    );
    expect(searchLocations('portsaid', { lang: 'en', mode: CITY }).map(describeHit)[0]).toBe(
      'Port Said',
    );
  });

  it('ranks exact, then word-prefix, then substring matches', () => {
    const hits = searchLocations('cairo', { lang: 'en', mode: CITY }).map(describeHit);
    // Exact matches lead, the governorate before the city of the same name.
    expect(hits.slice(0, 2)).toEqual(['Cairo', 'Cairo@Cairo']);
    // "New Cairo" matches on a word start, so it still makes the list.
    expect(hits).toContain('New Cairo@Cairo');
  });

  it('in governorate mode, drops the city that only repeats its governorate', () => {
    const hits = searchLocations('giza', { lang: 'en', mode: GOVERNORATE });
    expect(hits.map(describeHit)).toEqual(['Giza']);
  });

  it('in governorate mode, a city hit still points at its governorate', () => {
    const [hit] = searchLocations('hurghada', { lang: 'en', mode: GOVERNORATE });
    expect(hit).toEqual({ kind: 'city', governorate: 'Red Sea', city: 'Hurghada' });
  });

  it('caps a very broad query', () => {
    const hits = searchLocations('a', { lang: 'en', mode: CITY });
    expect(hits.length).toBeLessThanOrEqual(LOCATION_SEARCH_LIMIT);
    expect(hits.length).toBeGreaterThan(0);
  });

  it('finds nothing for a place outside the taxonomy', () => {
    expect(searchLocations('Atlantis', { lang: 'en', mode: CITY })).toEqual([]);
  });
});

describe('governorateSections', () => {
  it('leads with the popular four, in their fixed order', () => {
    const { popular } = governorateSections('en');
    expect(popular).toEqual(['Cairo', 'Giza', 'Alexandria', 'Qalyubia']);
    expect(popular).toEqual([...POPULAR_GOVERNORATES]);
  });

  it('lists every other governorate exactly once', () => {
    const { popular, rest } = governorateSections('ar');
    expect([...popular, ...rest].sort()).toEqual([...EgyptGovernorates].sort());
    expect(rest).not.toContain('Cairo');
  });

  it('sorts the rest by the label the reader sees', () => {
    expect(governorateSections('en').rest.slice(0, 3)).toEqual(['Aswan', 'Asyut', 'Beheira']);
    // Arabic ignores the article, so "الأقصر" files under ق, not under ا.
    const ar = governorateSections('ar').rest;
    expect(ar.indexOf('Ismailia')).toBeLessThan(ar.indexOf('Aswan'));
    expect(ar.indexOf('Aswan')).toBeLessThan(ar.indexOf('Luxor'));
    expect(ar.indexOf('Luxor')).toBeLessThan(ar.indexOf('Beni Suef'));
  });
});

describe('formatLocationValue', () => {
  it('is empty when nothing is picked', () => {
    expect(formatLocationValue(null, 'en')).toBe('');
  });

  it('reads city first, then the governorate, like every other screen', () => {
    expect(formatLocationValue({ governorate: 'Giza', city: '6th of October' }, 'en')).toBe(
      '6th of October, Giza',
    );
    expect(formatLocationValue({ governorate: 'Giza', city: '6th of October' }, 'ar')).toBe(
      'السادس من أكتوبر، الجيزة',
    );
  });

  it('never says the same place twice', () => {
    expect(formatLocationValue({ governorate: 'Cairo', city: 'Cairo' }, 'en')).toBe('Cairo');
    expect(formatLocationValue({ governorate: 'Cairo', city: 'Cairo' }, 'ar')).toBe('القاهرة');
  });

  it('shows the governorate alone when there is no city', () => {
    expect(formatLocationValue({ governorate: 'Aswan', city: null }, 'ar')).toBe('أسوان');
    expect(formatLocationValue({ governorate: 'Aswan', city: '  ' }, 'en')).toBe('Aswan');
  });
});

describe('toLocationValue', () => {
  it('accepts a taxonomy governorate and trims the city', () => {
    expect(toLocationValue('Giza', ' Dokki ')).toEqual({ governorate: 'Giza', city: 'Dokki' });
  });

  it('turns a blank city into null', () => {
    expect(toLocationValue('Giza', '')).toEqual({ governorate: 'Giza', city: null });
    expect(toLocationValue('Giza', null)).toEqual({ governorate: 'Giza', city: null });
  });

  it('is null for anything that is not a taxonomy governorate', () => {
    expect(toLocationValue('', 'Dokki')).toBeNull();
    expect(toLocationValue('الجيزة', null)).toBeNull();
    expect(toLocationValue(null, null)).toBeNull();
  });
});
