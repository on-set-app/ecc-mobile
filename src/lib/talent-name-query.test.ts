import { TALENT_SEARCH_QUERY_MAX } from '../shared/dto/talent';
import { talentNameQuery } from './talent-name-query';

describe('talentNameQuery', () => {
  test('trims and collapses spaces', () => {
    expect(talentNameQuery('  Nour   El  Sherif ')).toBe('Nour El Sherif');
  });

  test('blank text is no query', () => {
    expect(talentNameQuery('')).toBeUndefined();
    expect(talentNameQuery('   ')).toBeUndefined();
  });

  test('keeps Arabic as typed', () => {
    expect(talentNameQuery(' نور ')).toBe('نور');
  });

  test('cuts to the API limit', () => {
    expect(talentNameQuery('a'.repeat(TALENT_SEARCH_QUERY_MAX + 10))).toHaveLength(TALENT_SEARCH_QUERY_MAX);
  });
});
