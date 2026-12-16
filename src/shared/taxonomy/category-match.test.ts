import { MODELING_TALENT_CATEGORIES } from '../enums';
import { categoriesMatch, categoryMatches } from './category-match';

// SET3-CONTRACT §1.2: MODEL means "any modeling type", both ways.

describe('categoryMatches', () => {
  it('matches a category to itself', () => {
    expect(categoryMatches('ACTOR', 'ACTOR')).toBe(true);
    expect(categoryMatches('VOICE_OVER', 'VOICE_OVER')).toBe(true);
    expect(categoryMatches('ACTOR', 'EXTRA')).toBe(false);
  });

  it('lets a MODEL role or filter match MODEL and every modeling type', () => {
    expect(categoryMatches('MODEL', 'MODEL')).toBe(true);
    for (const type of MODELING_TALENT_CATEGORIES) {
      expect(categoryMatches('MODEL', type)).toBe(true);
    }
    expect(categoryMatches('MODEL', 'ACTOR')).toBe(false);
  });

  it('lets a specific modeling role match that type or a talent still on MODEL', () => {
    expect(categoryMatches('FASHION_MODEL', 'FASHION_MODEL')).toBe(true);
    expect(categoryMatches('FASHION_MODEL', 'MODEL')).toBe(true);
    expect(categoryMatches('FASHION_MODEL', 'BEAUTY_MODEL')).toBe(false);
    expect(categoryMatches('PARTS_MODEL', 'COMMERCIAL_TALENT')).toBe(false);
  });

  it('compares an unknown value by equality, never throwing', () => {
    expect(categoryMatches('STUNT_DOUBLE', 'STUNT_DOUBLE')).toBe(true);
    expect(categoryMatches('STUNT_DOUBLE', 'MODEL')).toBe(false);
    expect(categoryMatches('MODEL', 'STUNT_DOUBLE')).toBe(false);
  });
});

describe('categoriesMatch', () => {
  it('matches when any role category matches any talent category', () => {
    expect(categoriesMatch(['ACTOR', 'MODEL'], ['EXTRA', 'FITNESS_MODEL'])).toBe(true);
    expect(categoriesMatch(['BEAUTY_MODEL'], ['ACTOR', 'MODEL'])).toBe(true);
    expect(categoriesMatch(['BEAUTY_MODEL'], ['ACTOR', 'PARTS_MODEL'])).toBe(false);
  });

  it('is false when either side is empty', () => {
    expect(categoriesMatch([], ['ACTOR'])).toBe(false);
    expect(categoriesMatch(['ACTOR'], [])).toBe(false);
  });
});
