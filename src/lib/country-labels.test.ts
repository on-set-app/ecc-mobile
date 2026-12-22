import { COUNTRY_CODES } from '../shared/taxonomy/countries';

import { countryLabel, countryOptions, isCountryCode } from './country-labels';

describe('country labels', () => {
  it('names every code in both languages', () => {
    for (const code of COUNTRY_CODES) {
      expect(countryLabel(code, 'en')).not.toBe(code);
      expect(countryLabel(code, 'ar')).not.toBe(code);
    }
    expect(countryLabel('eg', 'en')).toBe('Egypt');
    expect(countryLabel('EG', 'ar')).toBe('مصر');
    expect(countryLabel('XX', 'en')).toBe('XX');
  });

  it('knows the ISO codes only', () => {
    expect(isCountryCode('EG')).toBe(true);
    expect(isCountryCode('eg')).toBe(false);
    expect(isCountryCode('XX')).toBe(false);
  });
});

describe('countryOptions', () => {
  it('puts the current country first, then every other by name', () => {
    const all = countryOptions('en', '', 'EG');
    expect(all).toHaveLength(COUNTRY_CODES.length);
    expect(all[0]).toBe('EG');
    expect(all[1]).toBe('AF');
  });

  it('finds by English or Arabic name, folded, or by code', () => {
    expect(countryOptions('en', 'emirates', 'EG')).toEqual(['AE']);
    expect(countryOptions('ar', 'الامارات', 'EG')).toEqual(['AE']);
    expect(countryOptions('en', 'sa', 'EG')).toContain('SA');
    expect(countryOptions('en', 'egy', 'EG')).toEqual(['EG']);
    expect(countryOptions('en', 'zzzz', 'EG')).toEqual([]);
    expect(countryOptions('en', '', 'XX')[0]).toBe('EG');
  });
});
