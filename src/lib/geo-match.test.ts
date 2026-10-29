import {
  addressLineFromGeocode,
  foldPlaceName,
  matchCity,
  matchGeocodedAddress,
  matchGovernorate,
} from './geo-match';

describe('foldPlaceName', () => {
  it('meets across spacing, articles and suffixes', () => {
    expect(foldPlaceName('Port Said')).toBe(foldPlaceName('Portsaid'));
    expect(foldPlaceName('Cairo Governorate')).toBe(foldPlaceName('Cairo'));
    expect(foldPlaceName('محافظة القاهرة')).toBe(foldPlaceName('القاهرة'));
    expect(foldPlaceName('الإسكندرية')).toBe(foldPlaceName('الاسكندريه'));
  });
});

describe('matchGovernorate', () => {
  it.each([
    ['Cairo Governorate', 'Cairo'],
    ['محافظة الجيزة', 'Giza'],
    ['Al Qalyubiyah', 'Qalyubia'],
    ['Kafr El-Sheikh Governorate', 'Kafr El Sheikh'],
    ['بور سعيد', 'Port Said'],
    ['Faiyum Governorate', 'Fayoum'],
    ['Assiut Governorate', 'Asyut'],
    ['البحر الأحمر', 'Red Sea'],
  ])('%s → %s', (raw, expected) => {
    expect(matchGovernorate(raw)).toBe(expected);
  });

  it('does not guess', () => {
    expect(matchGovernorate('Riyadh Province')).toBeNull();
    expect(matchGovernorate('')).toBeNull();
  });
});

describe('matchCity', () => {
  it('matches English, Arabic and transliterations', () => {
    expect(matchCity('Nasr City')).toBe('Nasr City');
    expect(matchCity('مدينة نصر')).toBe('Nasr City');
    expect(matchCity('6th October')).toBe('6th of October');
    expect(matchCity('الشيخ زايد')).toBe('Sheikh Zayed');
  });
});

describe('matchGeocodedAddress', () => {
  it('matches governorate and city from an Android-style result', () => {
    expect(
      matchGeocodedAddress({
        region: 'Cairo Governorate',
        subregion: 'Nasr City',
        city: 'Nasr City',
        isoCountryCode: 'EG',
      }),
    ).toEqual({ status: 'matched', governorate: 'Cairo', city: 'Nasr City' });
  });

  it('matches an Arabic-locale result', () => {
    expect(
      matchGeocodedAddress({
        region: 'محافظة الجيزة',
        city: 'الشيخ زايد',
        isoCountryCode: 'EG',
      }),
    ).toEqual({ status: 'matched', governorate: 'Giza', city: 'Sheikh Zayed' });
  });

  it('infers the governorate from a taxonomy city', () => {
    expect(matchGeocodedAddress({ region: 'Unknown', city: 'Hurghada' })).toEqual({
      status: 'matched',
      governorate: 'Red Sea',
      city: 'Hurghada',
    });
  });

  it('ignores a city that belongs to another governorate', () => {
    const r = matchGeocodedAddress({
      region: 'Giza Governorate',
      district: 'Maadi',
    });
    expect(r).toEqual({
      status: 'governorateOnly',
      governorate: 'Giza',
      city: 'Giza',
    });
  });

  it('keeps the producer’s city when it is in the matched governorate', () => {
    expect(
      matchGeocodedAddress({ region: 'Giza', city: 'Some Village' }, { city: 'Dokki' }),
    ).toEqual({
      status: 'governorateOnly',
      governorate: 'Giza',
      city: 'Dokki',
    });
  });

  it('falls back to the first city when the governorate has no same-named city', () => {
    expect(matchGeocodedAddress({ region: 'Qalyubia Governorate' })).toEqual({
      status: 'governorateOnly',
      governorate: 'Qalyubia',
      city: 'Banha',
    });
  });

  it('refuses results outside Egypt or with nothing recognisable', () => {
    expect(matchGeocodedAddress({ region: 'Cairo', isoCountryCode: 'US' })).toEqual({
      status: 'none',
    });
    expect(matchGeocodedAddress({ region: 'Somewhere' })).toEqual({
      status: 'none',
    });
    expect(matchGeocodedAddress(null)).toEqual({ status: 'none' });
  });
});

describe('addressLineFromGeocode', () => {
  it('prefers a useful name', () => {
    expect(
      addressLineFromGeocode({
        name: '12 Abbas El Akkad St',
        district: 'Nasr City',
      }),
    ).toBe('12 Abbas El Akkad St, Nasr City');
  });

  it('skips plus codes and region names, using street + number', () => {
    expect(
      addressLineFromGeocode({
        name: '8HJ4+2X',
        street: 'Tahrir St',
        streetNumber: '5',
        city: 'Cairo',
      }),
    ).toBe('5 Tahrir St');
    expect(addressLineFromGeocode({ name: 'Cairo', city: 'Cairo' })).toBeNull();
  });
});
