import {
  cityLabel,
  governorateLabel,
  isEgyptGovernorate,
  locationLabel,
} from './location-labels';

describe('isEgyptGovernorate', () => {
  it('accepts a taxonomy key exactly as the API stores it', () => {
    expect(isEgyptGovernorate('Cairo')).toBe(true);
    expect(isEgyptGovernorate('Kafr El Sheikh')).toBe(true);
  });

  it('rejects a display label, a localised name, or the wrong case', () => {
    // Shapes a legacy row or a hand-rolled client can hold; re-submitting
    // one would be a 400 the producer never asked for.
    expect(isEgyptGovernorate('CAIRO')).toBe(false);
    expect(isEgyptGovernorate('القاهرة')).toBe(false);
    expect(isEgyptGovernorate('Cairo, Cairo')).toBe(false);
    expect(isEgyptGovernorate('')).toBe(false);
    expect(isEgyptGovernorate(null)).toBe(false);
    expect(isEgyptGovernorate(7)).toBe(false);
  });
});

describe('governorateLabel', () => {
  it('renders the key itself in English', () => {
    expect(governorateLabel('Kafr El Sheikh', 'en')).toBe('Kafr El Sheikh');
  });

  it('renders Arabic on Arabic screens (V-06)', () => {
    expect(governorateLabel('Cairo', 'ar')).toBe('القاهرة');
    expect(governorateLabel('North Sinai', 'ar')).toBe('شمال سيناء');
  });

  it('passes an unknown value through rather than blanking it', () => {
    expect(governorateLabel('Atlantis', 'ar')).toBe('Atlantis');
  });
});

describe('cityLabel', () => {
  it('translates a city the taxonomy knows', () => {
    expect(cityLabel('Nasr City', 'ar')).toBe('مدينة نصر');
  });

  it('borrows the governorate label for a city of the same name', () => {
    // So "Cairo the city" and "Cairo the governorate" can never disagree.
    expect(cityLabel('Cairo', 'ar')).toBe('القاهرة');
  });

  it('passes free-typed cities through', () => {
    expect(cityLabel('Ezbet El Nakhl', 'ar')).toBe('Ezbet El Nakhl');
    expect(cityLabel('Nasr City', 'en')).toBe('Nasr City');
  });
});

describe('locationLabel', () => {
  it('never prints the same place twice (V-05)', () => {
    // The taxonomy's default city for most governorates IS the governorate,
    // which is where "CAIRO, CAIRO" came from.
    expect(locationLabel('Cairo', 'Cairo', 'en')).toBe('Cairo');
    expect(locationLabel('Cairo', 'Cairo', 'ar')).toBe('القاهرة');
  });

  it('joins a real city to its governorate', () => {
    expect(locationLabel('Nasr City', 'Cairo', 'en')).toBe('Nasr City, Cairo');
    expect(locationLabel('Nasr City', 'Cairo', 'ar')).toBe('مدينة نصر، القاهرة');
  });

  it('treats a blank city as no city at all (T-07)', () => {
    // Signup stores city as '', and `city ?? governorate` kept the empty
    // string — so "Based in" was blank for every funnel-created talent.
    expect(locationLabel('', 'Aswan', 'en')).toBe('Aswan');
    expect(locationLabel('   ', 'Aswan', 'en')).toBe('Aswan');
    expect(locationLabel(null, 'Aswan', 'ar')).toBe('أسوان');
    expect(locationLabel(undefined, 'Aswan', 'en')).toBe('Aswan');
  });

  it('survives a missing governorate', () => {
    expect(locationLabel('Nasr City', null, 'en')).toBe('Nasr City');
    expect(locationLabel(null, null, 'en')).toBe('');
  });
});
