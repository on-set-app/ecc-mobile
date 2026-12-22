import { DialectValues } from '../shared/enums';

import { dialectForDesignName, REGIONAL_DIALECT_NAMES } from './design-dialects';

// The design's country dialects map onto the server's 14 values: Levantine,
// Gulf and Maghrebi stand for their countries; nothing new is ever sent.

describe('design dialect names on the server list', () => {
  test.each([
    ['Lebanese', 'LEVANTINE'],
    ['Syrian', 'LEVANTINE'],
    ['Palestinian', 'LEVANTINE'],
    ['Jordanian', 'LEVANTINE'],
    ['Levantine', 'LEVANTINE'],
    ['Saudi', 'KHALEEJI'],
    ['Gulf', 'KHALEEJI'],
    ['Moroccan', 'MAGHREBI'],
    ['Tunisian', 'MAGHREBI'],
    ['Algerian', 'MAGHREBI'],
    ['Egyptian', 'EGYPTIAN'],
    ['Cairene dialect', 'EGYPTIAN'],
    ['Alexandrian dialect', 'ALEXANDRIAN'],
    ['Saidi', 'SAIDI'],
    ['Bedouin', 'BEDOUIN'],
    ['Iraqi', 'IRAQI'],
    ['Sudanese', 'SUDANESE'],
    ['لبناني', 'LEVANTINE'],
    ['سعودي', 'KHALEEJI'],
    ['تونسي', 'MAGHREBI'],
  ])('%s → %s', (name, dialect) => {
    expect(dialectForDesignName(name)).toBe(dialect);
  });

  test('every design name lands on a value the server already stores', () => {
    const design = [
      'Egyptian', 'Saidi', 'Alexandrian', 'Bedouin', 'Levantine', 'Lebanese', 'Syrian', 'Palestinian',
      'Jordanian', 'Saudi', 'Gulf', 'Iraqi', 'Moroccan', 'Tunisian', 'Algerian', 'Sudanese',
    ];
    for (const name of design) {
      const dialect = dialectForDesignName(name);
      expect(DialectValues).toContain(dialect);
      expect(dialect).not.toBe('OTHER');
    }
  });

  test('the regions are server values, and an unknown name reads as Other', () => {
    for (const dialect of Object.keys(REGIONAL_DIALECT_NAMES)) expect(DialectValues).toContain(dialect);
    expect(dialectForDesignName('Klingon')).toBe('OTHER');
    expect(DialectValues).toHaveLength(14);
  });
});
