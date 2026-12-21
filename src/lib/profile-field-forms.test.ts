import {
  canAddRecentBrand,
  canAddTraining,
  checkMeasurements,
  checkPlayingAge,
  checkRecentBrandEntry,
  checkTrainingEntry,
  EMPTY_RECENT_BRAND_DRAFT,
  EMPTY_TRAINING_DRAFT,
  entryFormEdited,
  entryIndexAfterRemove,
  measurementFields,
  measurementsDraft,
  notOpenToDraft,
  notOpenToPatch,
  playingAgeDraft,
  recentBrandDraftOf,
  recentBrandEntries,
  recentBrandMonths,
  recentBrandsPatch,
  toggleNotOpenTo,
  trainingDraftOf,
  trainingEntries,
  trainingPatch,
} from './profile-field-forms';

describe('playing age', () => {
  test('the draft shows the stored pair, or empty boxes', () => {
    expect(playingAgeDraft({ playingAgeMin: 24, playingAgeMax: 32 })).toEqual({ min: '24', max: '32' });
    expect(playingAgeDraft({})).toEqual({ min: '', max: '' });
    expect(playingAgeDraft({ playingAgeMin: null, playingAgeMax: null })).toEqual({ min: '', max: '' });
  });

  test('both numbers go together', () => {
    expect(checkPlayingAge({ min: '24', max: '32' })).toEqual({
      ok: true,
      patch: { playingAgeMin: 24, playingAgeMax: 32 },
    });
    expect(checkPlayingAge({ min: '30', max: '30' })).toMatchObject({ ok: true });
  });

  test('both empty erases the pair (both null, never one alone)', () => {
    expect(checkPlayingAge({ min: '', max: ' ' })).toEqual({
      ok: true,
      patch: { playingAgeMin: null, playingAgeMax: null },
    });
  });

  test('one alone is refused on the empty box', () => {
    expect(checkPlayingAge({ min: '24', max: '' })).toEqual({ ok: false, errors: { max: 'pair' } });
    expect(checkPlayingAge({ min: '', max: '40' })).toEqual({ ok: false, errors: { min: 'pair' } });
  });

  test('13 to 99, and from not after to', () => {
    expect(checkPlayingAge({ min: '12', max: '20' })).toEqual({ ok: false, errors: { min: 'range' } });
    expect(checkPlayingAge({ min: '20', max: '100' })).toEqual({ ok: false, errors: { max: 'range' } });
    expect(checkPlayingAge({ min: '13', max: '99' })).toMatchObject({ ok: true });
    expect(checkPlayingAge({ min: '40', max: '30' })).toEqual({ ok: false, errors: { min: 'order' } });
  });
});

describe('measurements', () => {
  const EMPTY = { chestCm: '', waistCm: '', hipsCm: '', inseamCm: '', shouldersCm: '', topSize: null };

  test('the draft shows what is stored', () => {
    expect(measurementsDraft({ chestCm: 98, waistCm: null })).toEqual({ ...EMPTY, chestCm: '98' });
    expect(measurementsDraft({ inseamCm: 82, topSize: 'L' })).toEqual({ ...EMPTY, inseamCm: '82', topSize: 'L' });
  });

  test('all three go every time; an empty box erases', () => {
    expect(checkMeasurements({ ...EMPTY, chestCm: '98', hipsCm: '102' })).toEqual({
      ok: true,
      patch: { chestCm: 98, waistCm: null, hipsCm: 102 },
    });
  });

  test('40 to 200 cm', () => {
    expect(checkMeasurements({ ...EMPTY, chestCm: '39', waistCm: '201', hipsCm: '200' })).toEqual({
      ok: false,
      errors: { chestCm: 'range', waistCm: 'range' },
    });
    expect(checkMeasurements({ ...EMPTY, chestCm: '40' })).toMatchObject({ ok: true });
  });

  test('B3b: inseam, shoulders and top size only to a server that stores them', () => {
    const draft = { ...EMPTY, inseamCm: '82', shouldersCm: '45', topSize: 'M' as const };
    expect(measurementFields(false)).toEqual(['chestCm', 'waistCm', 'hipsCm']);
    expect(checkMeasurements(draft)).toEqual({ ok: true, patch: { chestCm: null, waistCm: null, hipsCm: null } });
    expect(checkMeasurements(draft, true)).toEqual({
      ok: true,
      patch: { chestCm: null, waistCm: null, hipsCm: null, inseamCm: 82, shouldersCm: 45, topSize: 'M' },
    });
  });

  test('B3b ranges: inseam 30 to 130, shoulders 20 to 80', () => {
    expect(checkMeasurements({ ...EMPTY, inseamCm: '29', shouldersCm: '81' }, true)).toEqual({
      ok: false,
      errors: { inseamCm: 'range', shouldersCm: 'range' },
    });
    expect(checkMeasurements({ ...EMPTY, inseamCm: '130', shouldersCm: '20' }, true)).toMatchObject({ ok: true });
  });
});

describe('not open to', () => {
  test('known chips in the list order, then values from a newer server as sent', () => {
    expect(notOpenToDraft(['محتوى سياسي', 'غير معروف', 'مايوه'])).toEqual(['مايوه', 'محتوى سياسي', 'غير معروف']);
    expect(notOpenToDraft(undefined)).toEqual([]);
  });

  test('toggling keeps the list order and the unknown values', () => {
    expect(toggleNotOpenTo(['محتوى سياسي'], 'إعلانات كحوليات')).toEqual(['إعلانات كحوليات', 'محتوى سياسي']);
    expect(toggleNotOpenTo(['مايوه', 'محتوى سياسي'], 'مايوه')).toEqual(['محتوى سياسي']);
    expect(toggleNotOpenTo(['غير معروف'], 'مايوه')).toEqual(['مايوه', 'غير معروف']);
  });

  test('[] is the answer "none", never null', () => {
    expect(notOpenToPatch([])).toEqual({ notOpenTo: [] });
    expect(notOpenToPatch(['مايوه'])).toEqual({ notOpenTo: ['مايوه'] });
  });

  test('a value this build does not know is sent back untouched', () => {
    expect(notOpenToPatch(['مايوه', 'غير معروف'])).toEqual({ notOpenTo: ['مايوه', 'غير معروف'] });
    expect(notOpenToPatch(['غير معروف'])).toEqual({ notOpenTo: ['غير معروف'] });
  });
});

describe('training', () => {
  test('entries from the profile drop empty parts', () => {
    expect(
      trainingEntries([
        { title: 'Acting workshop', place: null, year: null },
        { title: 'Drama school', place: 'Cairo', year: 2019 },
      ]),
    ).toEqual([{ title: 'Acting workshop' }, { title: 'Drama school', place: 'Cairo', year: 2019 }]);
    expect(trainingEntries(undefined)).toEqual([]);
  });

  test('an entry needs a title; place and year are optional', () => {
    expect(checkTrainingEntry({ title: ' Workshop ', place: '', year: '' })).toEqual({
      ok: true,
      patch: { title: 'Workshop' },
    });
    expect(checkTrainingEntry(EMPTY_TRAINING_DRAFT)).toEqual({ ok: false, errors: { title: 'required' } });
  });

  test('80 characters at most; a year from 1950 to 2100', () => {
    expect(checkTrainingEntry({ title: 'x'.repeat(81), place: 'y'.repeat(81), year: '1949' })).toEqual({
      ok: false,
      errors: { title: 'tooLong', place: 'tooLong', year: 'year' },
    });
    expect(checkTrainingEntry({ title: 'x', place: 'Alex', year: '2026' })).toEqual({
      ok: true,
      patch: { title: 'x', place: 'Alex', year: 2026 },
    });
  });

  test('an entry round-trips through its draft', () => {
    const entry = { title: 'Drama school', place: 'Cairo', year: 2019 };
    expect(checkTrainingEntry(trainingDraftOf(entry))).toEqual({ ok: true, patch: entry });
  });

  test('ten at most; [] clears the list', () => {
    expect(canAddTraining(Array.from({ length: 9 }))).toBe(true);
    expect(canAddTraining(Array.from({ length: 10 }))).toBe(false);
    expect(trainingPatch([])).toEqual({ training: [] });
    expect(trainingPatch(Array.from({ length: 11 }, () => ({ title: 'x' })))).toBeNull();
  });
});

describe('recent brands', () => {
  const now = new Date();
  const months = recentBrandMonths(now);

  test('this month and the 12 before it, newest first', () => {
    const fixed = new Date('2026-12-21T10:00:00Z');
    const list = recentBrandMonths(fixed);
    expect(list).toHaveLength(13);
    expect(list[0]).toBe('2026-12');
    expect(list[1]).toBe('2026-11');
    expect(list[12]).toBe('2025-12');
  });

  test('the month is Cairo\'s: late on the last day of a month in UTC is already the next', () => {
    expect(recentBrandMonths(new Date('2026-11-30T23:30:00Z'))[0]).toBe('2026-12');
  });

  test('entries from the profile: the window only, brand names kept, showBrand only with a brand', () => {
    const older = `${Number(months[12].slice(0, 4)) - 1}-01`;
    expect(
      recentBrandEntries(
        [
          { category: 'TELECOM', month: months[0], brand: 'Vodafone', showBrand: true },
          { category: 'BANKING', month: months[2], brand: null, showBrand: true },
          { category: 'CARS', month: older, brand: null },
        ],
        now,
      ),
    ).toEqual([
      { category: 'TELECOM', month: months[0], brand: 'Vodafone', showBrand: true },
      { category: 'BANKING', month: months[2] },
    ]);
  });

  test('an entry needs a category and a month; the brand is optional, 60 characters at most', () => {
    expect(checkRecentBrandEntry(EMPTY_RECENT_BRAND_DRAFT)).toEqual({
      ok: false,
      errors: { category: 'required', month: 'required' },
    });
    expect(checkRecentBrandEntry({ category: 'TECH', month: months[1], brand: 'x'.repeat(61), showBrand: true })).toEqual({
      ok: false,
      errors: { brand: 'tooLong' },
    });
    expect(checkRecentBrandEntry({ category: 'TECH', month: months[1], brand: '  ', showBrand: true })).toEqual({
      ok: true,
      patch: { category: 'TECH', month: months[1] },
    });
    expect(checkRecentBrandEntry({ category: 'TECH', month: months[1], brand: ' Orange ', showBrand: false })).toEqual({
      ok: true,
      patch: { category: 'TECH', month: months[1], brand: 'Orange' },
    });
  });

  test('an entry round-trips through its draft', () => {
    const entry = { category: 'BEAUTY' as const, month: months[3], brand: 'Nivea', showBrand: true };
    expect(checkRecentBrandEntry(recentBrandDraftOf(entry))).toEqual({ ok: true, patch: entry });
  });

  test('the list goes newest first; [] is the answer "none"', () => {
    expect(recentBrandsPatch([], now)).toEqual({ recentBrands: [] });
    expect(
      recentBrandsPatch(
        [
          { category: 'CARS', month: months[5] },
          { category: 'TECH', month: months[0] },
          { category: 'FOOD_DRINKS', month: months[5] },
        ],
        now,
      ),
    ).toEqual({
      recentBrands: [
        { category: 'TECH', month: months[0] },
        { category: 'CARS', month: months[5] },
        { category: 'FOOD_DRINKS', month: months[5] },
      ],
    });
  });

  test('an entry that fell out of the window is left out, not sent', () => {
    const older = `${Number(months[12].slice(0, 4)) - 1}-01`;
    expect(recentBrandsPatch([{ category: 'CARS', month: older }], now)).toEqual({ recentBrands: [] });
  });

  test('ten at most', () => {
    expect(canAddRecentBrand(Array.from({ length: 9 }))).toBe(true);
    expect(canAddRecentBrand(Array.from({ length: 10 }))).toBe(false);
  });
});

describe('entry lists', () => {
  test('an open form counts as an edit only once it differs from where it started', () => {
    expect(entryFormEdited(EMPTY_TRAINING_DRAFT, EMPTY_TRAINING_DRAFT)).toBe(false);
    expect(entryFormEdited({ ...EMPTY_TRAINING_DRAFT, title: 'Workshop' }, EMPTY_TRAINING_DRAFT)).toBe(true);
  });

  test('removing a row keeps the open form on the same entry', () => {
    expect(entryIndexAfterRemove(2, 0)).toBe(1);
    expect(entryIndexAfterRemove(2, 3)).toBe(2);
    expect(entryIndexAfterRemove(2, 2)).toBe('closed');
    expect(entryIndexAfterRemove(null, 0)).toBeNull();
  });
});
