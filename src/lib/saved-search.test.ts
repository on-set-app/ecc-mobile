import type { SavedSearchView } from '../shared/dto/saved-search';
import { PROJECT_TYPE_TAXONOMY_SEED } from '../shared/taxonomy/project-types';

import { buildProjectTypeIndex } from './project-type-store';
import {
  decodeFiltersParam,
  encodeFiltersParam,
  feedFromFilters,
  filtersFromFeed,
  frequencyRowKey,
  hasAnyFilter,
  newMatchCount,
  savedFiltersOnly,
  segmentFromParam,
  summarizeFilters,
  truncateName,
  withSearchOnTop,
  withSearchReplaced,
  withSearchRestored,
  withoutSearch,
} from './saved-search';

// A stand-in for i18next: known labels resolve, others fall back to defaultValue.
const LABELS: Record<string, string> = {
  'projects.role.categoryOptions.ACTOR': 'Actor',
  'projects.role.payStatus.PAID': 'Paid',
  'projects.types.COMMERCIAL': 'Commercial',
  'projects.role.genderOptions.FEMALE': 'Female',
  'savedSearches.allRoles': 'All roles',
};
const t = (key: string, options?: Record<string, unknown>) =>
  LABELS[key] ?? (options?.defaultValue as string | undefined) ?? key;

function search(id: string, over: Partial<SavedSearchView> = {}): SavedSearchView {
  return { id, name: `S ${id}`, filters: {}, frequency: 'DAILY', newMatchCount: 0, ...over };
}

describe('summarizeFilters', () => {
  it('names the search the way a role reads: what · where · pay', () => {
    expect(summarizeFilters({ category: 'ACTOR', governorate: 'Cairo', payStatus: 'PAID' }, t, 'en')).toBe(
      'Actor · Cairo · Paid',
    );
  });

  it('uses the Arabic governorate name and Arabic quotes for the text', () => {
    const name = summarizeFilters({ governorate: 'Cairo', q: 'باريستا' }, t, 'ar');
    expect(name).toContain('القاهرة');
    expect(name).toContain('«باريستا»');
  });

  it('adds project type, gender and the search text', () => {
    expect(
      summarizeFilters({ projectType: 'COMMERCIAL', gender: 'FEMALE', q: 'barista' }, t, 'en'),
    ).toBe('Commercial · Female · “barista”');
  });

  it('reads as All roles with no facets', () => {
    expect(summarizeFilters({}, t, 'en')).toBe('All roles');
  });

  it('never exceeds the name limit', () => {
    const long = summarizeFilters({ q: 'x'.repeat(100) }, t, 'en');
    expect(Array.from(long).length).toBeLessThanOrEqual(60);
    expect(long.endsWith('…')).toBe(true);
  });
});

describe('truncateName', () => {
  it('keeps short names and trims whitespace', () => {
    expect(truncateName('  Actor  ')).toBe('Actor');
  });
});

describe('labels', () => {
  it('maps each frequency to its row subtitle key', () => {
    expect(frequencyRowKey('INSTANT')).toBe('savedSearches.frequency.instantRow');
    expect(frequencyRowKey('DAILY')).toBe('savedSearches.frequency.dailyRow');
    expect(frequencyRowKey('OFF')).toBe('savedSearches.frequency.offRow');
  });

  it('shows the new count only when positive, tolerating an old server', () => {
    expect(newMatchCount({ newMatchCount: 3 })).toBe(3);
    expect(newMatchCount({ newMatchCount: 0 })).toBe(0);
    expect(newMatchCount({ newMatchCount: null })).toBe(0);
    expect(newMatchCount({})).toBe(0);
  });

  it('knows an empty query from a narrowed one', () => {
    expect(hasAnyFilter({})).toBe(false);
    expect(hasAnyFilter({ category: 'ACTOR' })).toBe(true);
  });
});

describe('feed ⇄ saved search', () => {
  it('stores the chips and text the feed is using', () => {
    expect(filtersFromFeed({ filters: { category: 'ACTOR', governorate: undefined }, q: ' barista ' })).toEqual({
      category: 'ACTOR',
      q: 'barista',
    });
  });

  it('drops text too short for the feed to send', () => {
    expect(filtersFromFeed({ filters: {}, q: 'a' })).toEqual({});
  });

  it('applies a saved search back onto the feed exactly', () => {
    const filters = { category: 'ACTOR' as const, payStatus: 'PAID' as const, q: 'lead' };
    const state = feedFromFilters(filters);
    expect(state).toEqual({ filters: { category: 'ACTOR', payStatus: 'PAID' }, q: 'lead' });
    expect(filtersFromFeed(state)).toEqual(filters);
  });

  it('round-trips filters through a route param', () => {
    const filters = { category: 'ACTOR' as const, governorate: 'Giza' as const };
    expect(decodeFiltersParam(encodeFiltersParam(filters))).toEqual(filters);
    expect(decodeFiltersParam([encodeFiltersParam(filters)])).toEqual(filters);
  });

  it('keeps a stored MODEL ("any modeling type") and takes the new types as sent', () => {
    expect(decodeFiltersParam('{"category":"MODEL"}')).toEqual({ category: 'MODEL' });
    expect(decodeFiltersParam('{"category":"PARTS_MODEL"}')).toEqual({ category: 'PARTS_MODEL' });
    expect(decodeFiltersParam('{"category":"VOICE_OVER"}')).toEqual({ category: 'VOICE_OVER' });
  });

  it('never stores a project filter, keeping the facets beside it', () => {
    const feedQuery = { category: 'ACTOR', projectId: 'p1', sort: 'NEWEST', limit: 50 };
    expect(savedFiltersOnly(feedQuery)).toEqual({ category: 'ACTOR' });
    expect(
      filtersFromFeed({
        filters: { category: 'ACTOR', projectId: 'p1' } as never,
        q: 'lead',
      }),
    ).toEqual({ category: 'ACTOR', q: 'lead' });
    expect(decodeFiltersParam('{"projectId":"p1"}')).toBeNull();
  });

  it('refuses a param that is missing, malformed or not a feed query', () => {
    expect(decodeFiltersParam(undefined)).toBeNull();
    expect(decodeFiltersParam('{not json')).toBeNull();
    expect(decodeFiltersParam('{"governorate":"Atlantis"}')).toBeNull();
    expect(decodeFiltersParam('{"sort":"NEWEST"}')).toBeNull();
  });
});

describe('list edits', () => {
  const list = [search('a'), search('b'), search('c')];

  it('puts a new search on top', () => {
    expect(withSearchOnTop(list, search('n')).map((s) => s.id)).toEqual(['n', 'a', 'b', 'c']);
    expect(withSearchOnTop(list, search('b')).map((s) => s.id)).toEqual(['b', 'a', 'c']);
  });

  it('replaces in place, removes, and restores at the old index', () => {
    const renamed = search('b', { name: 'Renamed' });
    expect(withSearchReplaced(list, renamed)[1].name).toBe('Renamed');
    const without = withoutSearch(list, 'b');
    expect(without.map((s) => s.id)).toEqual(['a', 'c']);
    expect(withSearchRestored(without, list[1], 1).map((s) => s.id)).toEqual(['a', 'b', 'c']);
    expect(withSearchRestored([], list[1], 5).map((s) => s.id)).toEqual(['b']);
  });
});

describe('segmentFromParam', () => {
  it('lands on Searches only when asked', () => {
    expect(segmentFromParam('searches')).toBe('searches');
    expect(segmentFromParam(['searches'])).toBe('searches');
    expect(segmentFromParam('roles')).toBe('roles');
    expect(segmentFromParam(undefined)).toBe('roles');
  });
});

describe('project-type filters in saved searches (round 4 set 3, §3.5)', () => {
  const list = {
    revision: 2,
    groups: [
      ...PROJECT_TYPE_TAXONOMY_SEED.groups,
      {
        id: 'g2',
        slug: 'drama',
        name: { en: 'Drama', ar: 'دراما' },
        archived: false,
        types: [
          { id: 't', key: 'FEATURE_FILM', label: { en: 'Feature film', ar: 'فيلم روائي' }, archived: false, legacyType: 'FILM' as const },
        ],
      },
    ],
  };
  const names = { taxonomy: list, index: buildProjectTypeIndex(list) };

  it('keeps projectTypeKey and projectTypeGroup, still dropping what a search may not store', () => {
    expect(
      savedFiltersOnly({ projectTypeKey: 'FEATURE_FILM', projectId: 'p1', sort: 'NEWEST', cursor: 'c' }),
    ).toEqual({ projectTypeKey: 'FEATURE_FILM' });
    expect(savedFiltersOnly({ projectTypeGroup: 'drama', limit: 20 })).toEqual({ projectTypeGroup: 'drama' });
    expect(filtersFromFeed({ filters: { projectTypeKey: 'FEATURE_FILM' }, q: '' })).toEqual({
      projectTypeKey: 'FEATURE_FILM',
    });
  });

  it('round-trips the new keys through the route param and into the feed', () => {
    const filters = { projectTypeGroup: 'drama', governorate: 'Cairo' as const };
    expect(decodeFiltersParam(encodeFiltersParam(filters))).toEqual(filters);
    expect(feedFromFilters(filters)).toEqual({ filters, q: '' });
  });

  it('still opens an old saved search with the legacy projectType', () => {
    expect(decodeFiltersParam('{"projectType":"COMMERCIAL"}')).toEqual({ projectType: 'COMMERCIAL' });
    expect(summarizeFilters({ projectType: 'COMMERCIAL' }, t, 'en', names)).toBe('Commercial');
  });

  it('names a key or a group from the list', () => {
    expect(summarizeFilters({ projectTypeKey: 'FEATURE_FILM', category: 'ACTOR' }, t, 'en', names)).toBe(
      'Actor · Feature film',
    );
    expect(summarizeFilters({ projectTypeGroup: 'drama' }, t, 'ar', names)).toBe('دراما');
  });
});
