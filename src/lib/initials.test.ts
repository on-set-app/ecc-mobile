import { INITIALS_FALLBACK, pickInitials } from './initials';

describe('pickInitials', () => {
  it('takes one letter from each of two words', () => {
    expect(pickInitials('Nile Studios')).toBe('NS');
  });

  it('uses only the first two words of a longer name', () => {
    expect(pickInitials('Nile Pictures Studios')).toBe('NP');
  });

  it('gives one letter for a one-word name', () => {
    expect(pickInitials('Pyramid')).toBe('P');
  });

  it('upper-cases the letters', () => {
    expect(pickInitials('nile studios')).toBe('NS');
  });

  it('ignores extra spaces around and between words', () => {
    expect(pickInitials('   Nile    Studios  ')).toBe('NS');
    expect(pickInitials('\tNile\n Studios')).toBe('NS');
  });

  it('reads Arabic names, skipping the definite article', () => {
    expect(pickInitials('استوديو النيل')).toBe('ان');
    expect(pickInitials('الأهرام')).toBe('أ');
  });

  it('keeps a word that is only the article', () => {
    expect(pickInitials('ال')).toBe('ا');
  });

  it('falls back for an empty or blank name', () => {
    expect(pickInitials('')).toBe(INITIALS_FALLBACK);
    expect(pickInitials('    ')).toBe(INITIALS_FALLBACK);
  });

  it('never splits a letter outside the basic plane', () => {
    expect(pickInitials('𝐀lpha Beta')).toBe('𝐀B');
  });
});
