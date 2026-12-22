import { createInstance, type TFunction } from 'i18next';

import ar from '../i18n/locales/ar.json';
import en from '../i18n/locales/en.json';
import type { TalentSearchRow } from '../shared/dto/talent';
import { todayCalendarDay } from './calendar-days';
import {
  TALENT_SEARCH_CAPS_ALL,
  TALENT_SEARCH_CAPS_TODAY,
} from './search-seams';
import {
  EMPTY_TALENT_FILTERS,
  chipsForParam,
  clearTalentFilters,
  formatResultCount,
  readTalentSearchCount,
  removeTalentFilterChip,
  rowMissing,
  splitMaybeRows,
  talentChipLabel,
  talentFilterChips,
  talentFilterCount,
  toTalentSearchQuery,
  togglePick,
  type ChipLabelContext,
  type TalentFilterState,
} from './talent-search-filters';

const i18n = createInstance();
void i18n.init({
  resources: { en: { translation: en }, ar: { translation: ar } },
  lng: 'en',
  fallbackLng: 'ar',
  interpolation: { escapeValue: false },
  compatibilityJSON: 'v4',
  initAsync: false,
});
const tEn: TFunction = i18n.getFixedT('en');
const tAr: TFunction = i18n.getFixedT('ar');

const FULL: TalentFilterState = {
  governorates: ['Cairo', 'Giza'],
  categories: ['ACTOR', 'MODEL'],
  ageMin: 20,
  ageMax: 30,
  gender: 'FEMALE',
  skills: ['سباحة'],
  languages: ['English'],
  dialects: ['SAIDI'],
  heightMin: 160,
  heightMax: 180,
  builds: ['SLIM', 'ATHLETIC'],
  hairColors: ['BLACK'],
  freeFrom: '2027-01-10',
  hasReel: true,
  sort: 'RECENT',
};

describe('the merged contract (GET /v1/talents)', () => {
  test('at most 10 skills, the nine languages only, freeFrom never before today in Cairo', () => {
    const skills = Array.from({ length: 12 }, (_, i) => `skill ${i}`);
    const query = toTalentSearchQuery(
      { ...EMPTY_TALENT_FILTERS, skills, languages: ['French', 'Klingon'], freeFrom: '2000-01-01' },
      TALENT_SEARCH_CAPS_ALL,
    );
    expect(query.skills).toHaveLength(10);
    expect(query.languages).toEqual(['French']);
    expect(query.freeFrom).toBe(todayCalendarDay());
  });
});

describe('togglePick', () => {
  test('one value until the server takes lists: a pick replaces, the held value clears', () => {
    expect(togglePick(['Cairo'], 'Giza', false)).toEqual(['Giza']);
    expect(togglePick(['Cairo'], 'Cairo', false)).toEqual([]);
  });
  test('several with lists', () => {
    expect(togglePick(['Cairo'], 'Giza', true)).toEqual(['Cairo', 'Giza']);
    expect(togglePick(['Cairo', 'Giza'], 'Cairo', true)).toEqual(['Giza']);
  });
});

describe('toTalentSearchQuery', () => {
  test('empty filters send nothing (but ask for maybe rows when the server has them)', () => {
    expect(toTalentSearchQuery(EMPTY_TALENT_FILTERS, TALENT_SEARCH_CAPS_TODAY)).toEqual({});
    expect(toTalentSearchQuery(EMPTY_TALENT_FILTERS, TALENT_SEARCH_CAPS_ALL)).toEqual({ includeMaybe: true });
    expect(toTalentSearchQuery(EMPTY_TALENT_FILTERS, TALENT_SEARCH_CAPS_ALL, { forCount: true })).toEqual({});
  });

  test("today's server: single keys only, and no seam key at all", () => {
    expect(toTalentSearchQuery(FULL, TALENT_SEARCH_CAPS_TODAY)).toEqual({
      governorate: 'Cairo',
      category: 'ACTOR',
      build: 'SLIM',
      hairColor: 'BLACK',
      ageMin: 20,
      ageMax: 30,
      gender: 'FEMALE',
    });
  });

  test('with every seam: the repeatable keys carry lists, and the seam fields go', () => {
    expect(toTalentSearchQuery(FULL, TALENT_SEARCH_CAPS_ALL)).toEqual({
      governorate: ['Cairo', 'Giza'],
      category: ['ACTOR', 'MODEL'],
      build: ['SLIM', 'ATHLETIC'],
      hairColor: ['BLACK'],
      ageMin: 20,
      ageMax: 30,
      gender: 'FEMALE',
      skills: ['سباحة'],
      languages: ['English'],
      dialects: ['SAIDI'],
      heightMin: 160,
      heightMax: 180,
      freeFrom: '2027-01-10',
      hasReel: true,
      sort: 'RECENT',
      includeMaybe: true,
    });
  });

  test('each seam is its own switch', () => {
    const query = toTalentSearchQuery(FULL, { ...TALENT_SEARCH_CAPS_TODAY, heightRange: true });
    expect(query.heightMin).toBe(160);
    expect(query.skills).toBeUndefined();
    expect(query.hasReel).toBeUndefined();
  });

  test('an open-ended range sends one side; the showreel switch off sends nothing', () => {
    const query = toTalentSearchQuery(
      { ...EMPTY_TALENT_FILTERS, ageMin: 25, hasReel: false },
      TALENT_SEARCH_CAPS_ALL,
      { forCount: true },
    );
    expect(query).toEqual({ ageMin: 25 });
  });
});

describe('chips', () => {
  test('one chip per applied filter, in the sheet order', () => {
    expect(talentFilterChips(FULL, TALENT_SEARCH_CAPS_ALL).map((c) => c.key)).toEqual([
      'governorate:Cairo',
      'governorate:Giza',
      'category:ACTOR',
      'category:MODEL',
      'age',
      'gender:FEMALE',
      'skill:سباحة',
      'language:English',
      'dialect:SAIDI',
      'height',
      'build:SLIM',
      'build:ATHLETIC',
      'hairColor:BLACK',
      'freeFrom:2027-01-10',
      'hasReel',
    ]);
    expect(talentFilterCount(FULL, TALENT_SEARCH_CAPS_ALL)).toBe(15);
  });

  test('a seam filter the server does not take has no chip (the chips match the query)', () => {
    const kinds = talentFilterChips(FULL, TALENT_SEARCH_CAPS_TODAY).map((c) => c.kind);
    expect(kinds).not.toContain('skill');
    expect(kinds).not.toContain('height');
    expect(kinds).not.toContain('hasReel');
    expect(kinds).not.toContain('freeFrom');
  });

  test('removing a chip removes only its filter', () => {
    const chips = talentFilterChips(FULL, TALENT_SEARCH_CAPS_ALL);
    const giza = chips.find((c) => c.key === 'governorate:Giza')!;
    expect(removeTalentFilterChip(FULL, giza).governorates).toEqual(['Cairo']);
    const age = chips.find((c) => c.kind === 'age')!;
    const noAge = removeTalentFilterChip(FULL, age);
    expect(noAge.ageMin).toBeUndefined();
    expect(noAge.ageMax).toBeUndefined();
    expect(noAge.heightMin).toBe(160);
    const reel = chips.find((c) => c.kind === 'hasReel')!;
    expect(removeTalentFilterChip(FULL, reel).hasReel).toBeUndefined();
  });

  test('clearing keeps only the order', () => {
    expect(clearTalentFilters(FULL)).toEqual({ ...EMPTY_TALENT_FILTERS, sort: 'RECENT' });
    expect(clearTalentFilters({ ...FULL, sort: undefined })).toBe(EMPTY_TALENT_FILTERS);
  });

  const ctx = (t: TFunction, lang: 'en' | 'ar'): ChipLabelContext => ({
    t,
    lang,
    skillLabel: (value) => (lang === 'en' && value === 'سباحة' ? 'Swimming' : value),
    dayLabel: (day) => day,
  });

  test('the city chip is in the reader language (the Arabic bug)', () => {
    const [cairo] = talentFilterChips(FULL, TALENT_SEARCH_CAPS_ALL);
    expect(talentChipLabel(cairo, FULL, ctx(tAr, 'ar'))).toBe('القاهرة');
    expect(talentChipLabel(cairo, FULL, ctx(tEn, 'en'))).toBe('Cairo');
  });

  test('labels in both languages', () => {
    const chips = talentFilterChips(FULL, TALENT_SEARCH_CAPS_ALL);
    const labels = (t: TFunction, lang: 'en' | 'ar') => chips.map((c) => talentChipLabel(c, FULL, ctx(t, lang)));
    expect(labels(tEn, 'en')).toEqual([
      'Cairo',
      'Giza',
      'Actor',
      'Model',
      '20–30',
      'Female',
      'Swimming',
      'English',
      'Saidi',
      '160–180 cm',
      'Slim',
      'Athletic',
      'Hair: Black',
      'Free from 2027-01-10',
      'Has a showreel',
    ]);
    const arLabels = labels(tAr, 'ar');
    expect(arLabels[0]).toBe('القاهرة');
    expect(arLabels[4]).toBe('20–30');
    expect(arLabels[9]).toBe('160–180 سم');
    expect(arLabels[7]).toBe('الإنجليزية');
    expect(arLabels.every((label) => !/\{\{/.test(label))).toBe(true);
  });

  test('an open-ended age says which side', () => {
    const from = { ...EMPTY_TALENT_FILTERS, ageMin: 18 };
    const [chip] = talentFilterChips(from, TALENT_SEARCH_CAPS_TODAY);
    expect(talentChipLabel(chip, from, ctx(tEn, 'en'))).toBe('18+');
    const to = { ...EMPTY_TALENT_FILTERS, ageMax: 40 };
    expect(talentChipLabel(chip, to, ctx(tEn, 'en'))).toBe('Up to 40');
    // Arabic words, not a sign that RTL would move to the number's other side.
    expect(talentChipLabel(chip, from, ctx(tAr, 'ar'))).toBe('من 18');
    expect(talentChipLabel(chip, to, ctx(tAr, 'ar'))).toBe('حتى 40');
  });
});

describe('the seam answers', () => {
  const applied = talentFilterChips(FULL, TALENT_SEARCH_CAPS_ALL);
  const ROW: TalentSearchRow = {
    id: 't9',
    displayName: 'Nour',
    primaryPhotoUrl: null,
    categories: ['ACTOR'],
    ageBucket: '25-34',
    governorate: 'Cairo',
    city: null,
    heightCm: null,
    lastActiveBucket: 'today',
    verified: false,
    ratingAvg: null,
    ratingCount: 0,
  };

  test('the count route: counts, and up to 3 filters to drop naming applied filters', () => {
    const answer = readTalentSearchCount(
      {
        exact: 0,
        maybe: 0,
        without: [
          { filter: 'skills', value: 'سباحة', count: 6 },
          { filter: 'height', count: 3 },
          { filter: 'somethingNew', count: 9 },
          { filter: 'governorate', count: 11 },
        ],
      },
      applied,
    );
    expect(answer?.exact).toBe(0);
    // The server's filter names: "height" is both ends; a filter this build
    // does not know is skipped; a governorate without a value drops them all.
    expect(answer?.without.map((w) => [w.chips.map((c) => c.key), w.count])).toEqual([
      [['skill:سباحة'], 6],
      [['height'], 3],
      [['governorate:Cairo', 'governorate:Giza'], 11],
    ]);
  });

  test('age is the server name for the age range', () => {
    const withAge = talentFilterChips({ ...EMPTY_TALENT_FILTERS, ageMin: 20, ageMax: 30 }, TALENT_SEARCH_CAPS_TODAY);
    expect(chipsForParam({ filter: 'age' }, withAge).map((c) => c.key)).toEqual(['age']);
    expect(chipsForParam({ filter: 'ageMin' }, withAge)).toEqual([]);
  });

  test('a count above the cap, or a 0 suggestion, is not the contract', () => {
    expect(readTalentSearchCount({ exact: 101, maybe: 0 }, applied)).toBeNull();
    expect(
      readTalentSearchCount({ exact: 0, maybe: 0, without: [{ filter: 'hasReel', count: 0 }] }, applied)?.without,
    ).toEqual([]);
  });

  test("an older server's answer (none, or malformed) reads as no count", () => {
    expect(readTalentSearchCount(undefined, applied)).toBeNull();
    expect(readTalentSearchCount({ items: [] }, applied)).toBeNull();
    expect(readTalentSearchCount({ exact: 'many', maybe: 0 }, applied)).toBeNull();
  });

  test('a malformed without costs only the suggestions', () => {
    expect(readTalentSearchCount({ exact: 4, maybe: 1, without: 'x' }, applied)).toEqual({
      exact: 4,
      maybe: 1,
      without: [],
    });
  });

  test('a reference to a filter not applied names nothing', () => {
    expect(chipsForParam({ filter: 'governorate', value: 'Aswan' }, applied)).toEqual([]);
    expect(chipsForParam({ filter: 'governorate', value: 'Giza' }, applied).map((c) => c.key)).toEqual([
      'governorate:Giza',
    ]);
  });

  test('maybe rows are the rows with a missing key, after the exact ones', () => {
    const maybe = { ...ROW, id: 'm1', missing: ['HEIGHT', 'SOMETHING_NEW', 'BUILD'] };
    const split = splitMaybeRows([ROW, maybe]);
    expect(split.exact.map((r) => r.id)).toEqual(['t9']);
    expect(split.maybe.map((r) => r.id)).toEqual(['m1']);
    expect(rowMissing(maybe)).toEqual(['HEIGHT', 'BUILD']);
    expect(rowMissing(ROW)).toEqual([]);
  });

  test('the Apply count: 100 (the cap) reads 99+', () => {
    expect(formatResultCount(0)).toBe('0');
    expect(formatResultCount(99)).toBe('99');
    expect(formatResultCount(100)).toBe('99+');
  });

  test('the no-results button names the filter and the people it brings back', () => {
    expect(tEn('discover.empty.without', { filter: 'Fencing', count: 6 })).toBe('Without Fencing: 6 people');
    expect(tAr('discover.empty.without', { filter: 'المبارزة', count: 6 })).toBe('دون المبارزة: 6 أشخاص');
  });

});
