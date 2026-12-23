import { AvailabilityStatusValues, BrandCategoryValues, ProfileTabValues, ShotTypeValues } from '../enums';
import {
  BRAND_CATEGORY_LABELS,
  brandCategoryLabelFor,
  NOT_OPEN_TO_CHIP_LABELS_EN,
  NOT_OPEN_TO_CHIPS,
  READINESS_ITEM_KEYS,
  READINESS_ITEMS,
  isNotOpenToChip,
  isReadinessItemKey,
} from '../taxonomy/profile';

import { BookingView } from './booking';
import { MediaAssetView, RegisterMediaInput, RelabelMediaInput, SHOT_TYPE_LIMITS, shotTypeLimit } from './media';
import {
  busyUntilWindow,
  CreateTalentProfileInput,
  isBusyUntilDay,
  isRecentBrandMonth,
  PLATFORM_DAY_LENIENCY_MS,
  platformToday,
  SavedTalentQuery,
  SavedTalentResult,
  SavedTalentRow,
  SaveTalentResult,
  TalentProfileFields,
  TalentPublicView,
  TalentSearchRow,
  UpdateTalentProfileInput,
} from './talent';

// Talent profile phase, backend contract draft 1 (B1–B5): the shared
// vocabulary, the new write keys with their rules, and the new read fields,
// which are all optional so an older server still parses.

// 2026-12-19 10:00 in Cairo.
const NOW = new Date('2026-12-19T08:00:00Z');

beforeAll(() => {
  jest.useFakeTimers({ now: NOW });
});
afterAll(() => {
  jest.useRealTimers();
});

const ok = (input: unknown) => UpdateTalentProfileInput.safeParse(input).success;

describe('shared vocabulary', () => {
  test('tab order, statuses and brand categories', () => {
    expect(ProfileTabValues).toEqual(['ACTING', 'COMMERCIAL', 'MODELING']);
    expect(AvailabilityStatusValues).toEqual(['OPEN', 'LIMITED', 'NOT_AVAILABLE']);
    expect(BrandCategoryValues).toEqual(['FOOD_DRINKS', 'TELECOM', 'BANKING', 'CARS', 'BEAUTY', 'FASHION', 'TECH', 'OTHER']);
  });

  test('NATURAL is appended to the shot types', () => {
    expect(ShotTypeValues[ShotTypeValues.length - 1]).toBe('NATURAL');
    expect(ShotTypeValues.slice(0, 6)).toEqual(['HEADSHOT', 'FULL_BODY', 'PROFILE', 'THREE_QUARTER', 'DIGITALS', 'OTHER']);
  });

  test('every brand category has both labels', () => {
    expect(Object.keys(BRAND_CATEGORY_LABELS).sort()).toEqual([...BrandCategoryValues].sort());
    expect(BRAND_CATEGORY_LABELS.FOOD_DRINKS).toEqual({ en: 'Food & drinks', ar: 'الأغذية والمشروبات' });
    expect(brandCategoryLabelFor('TELECOM', 'en')).toBe('Telecom');
    // A category a newer server adds reads as OTHER, never a crash.
    expect(brandCategoryLabelFor('SPORTS', 'en')).toBe('Other');
    expect(brandCategoryLabelFor('SPORTS', 'ar')).toBe(BRAND_CATEGORY_LABELS.OTHER.ar);
    expect(brandCategoryLabelFor('toString', 'en')).toBe('Other');
    expect(BRAND_CATEGORY_LABELS.OTHER).toEqual({ en: 'Other', ar: 'أخرى' });
  });

  test('"Not open to" chips are canonical Arabic with an English label each', () => {
    expect(NOT_OPEN_TO_CHIPS).toHaveLength(6);
    expect(Object.keys(NOT_OPEN_TO_CHIP_LABELS_EN).sort()).toEqual([...NOT_OPEN_TO_CHIPS].sort());
    expect(NOT_OPEN_TO_CHIP_LABELS_EN['إعلانات كحوليات']).toBe('Alcohol ads');
    expect(isNotOpenToChip('مايوه')).toBe(true);
    expect(isNotOpenToChip('Swimwear')).toBe(false);
  });

  test('four readiness items per tab', () => {
    expect(READINESS_ITEMS.ACTING).toEqual(['playing_age', 'showreel', 'credit', 'training']);
    expect(READINESS_ITEMS.COMMERCIAL).toEqual(['natural_photos', 'look_changes', 'recent_brands', 'not_open_to']);
    expect(READINESS_ITEMS.MODELING).toEqual(['model_kind', 'sizes', 'digitals', 'measurements']);
    expect(READINESS_ITEM_KEYS).toHaveLength(12);
    expect(isReadinessItemKey('training')).toBe(true);
    expect(isReadinessItemKey('something_new')).toBe(false);
  });

  test('shot type limits: digitals 4, natural 6, the other labelled slots 1', () => {
    expect(SHOT_TYPE_LIMITS).toEqual({ HEADSHOT: 1, FULL_BODY: 1, PROFILE: 1, THREE_QUARTER: 1, DIGITALS: 4, NATURAL: 6 });
    expect(shotTypeLimit('OTHER')).toBeNull();
    expect(shotTypeLimit('NATURAL')).toBe(6);
  });
});

describe('B1 write: playing age', () => {
  test('both numbers, in range, min ≤ max', () => {
    expect(ok({ playingAgeMin: 22, playingAgeMax: 30 })).toBe(true);
    expect(ok({ playingAgeMin: 13, playingAgeMax: 99 })).toBe(true);
    expect(ok({ playingAgeMin: 25, playingAgeMax: 25 })).toBe(true);
    expect(ok({ playingAgeMin: 30, playingAgeMax: 22 })).toBe(false);
    expect(ok({ playingAgeMin: 12, playingAgeMax: 30 })).toBe(false);
    expect(ok({ playingAgeMin: 20, playingAgeMax: 100 })).toBe(false);
    expect(ok({ playingAgeMin: 20.5, playingAgeMax: 30 })).toBe(false);
  });

  test('both or neither: both null erases, one alone is refused', () => {
    expect(ok({ playingAgeMin: null, playingAgeMax: null })).toBe(true);
    expect(ok({ playingAgeMin: 22 })).toBe(false);
    expect(ok({ playingAgeMax: 30 })).toBe(false);
    expect(ok({ playingAgeMin: 22, playingAgeMax: null })).toBe(false);
    expect(ok({ playingAgeMin: null, playingAgeMax: 30 })).toBe(false);
  });
});

describe('B1 write: training', () => {
  test('title required (1–80), place 1–80, year 1950–2100, at most 10', () => {
    expect(ok({ training: [] })).toBe(true);
    expect(ok({ training: [{ title: 'Acting workshop', place: 'Cairo', year: 2024 }] })).toBe(true);
    expect(ok({ training: [{ title: 'Drama school' }] })).toBe(true);
    expect(ok({ training: [{ title: '' }] })).toBe(false);
    expect(ok({ training: [{ title: '  ' }] })).toBe(false);
    expect(ok({ training: [{ title: 'x'.repeat(81) }] })).toBe(false);
    expect(ok({ training: [{ title: 'ok', place: '' }] })).toBe(false);
    expect(ok({ training: [{ title: 'ok', place: 'x'.repeat(81) }] })).toBe(false);
    expect(ok({ training: [{ title: 'ok', year: 1949 }] })).toBe(false);
    expect(ok({ training: [{ title: 'ok', year: 2101 }] })).toBe(false);
    expect(ok({ training: Array.from({ length: 10 }, () => ({ title: 'ok' })) })).toBe(true);
    expect(ok({ training: Array.from({ length: 11 }, () => ({ title: 'ok' })) })).toBe(false);
    expect(ok({ training: null })).toBe(false);
  });
});

describe('B1 write: recent brands', () => {
  test('category, month in the window, optional brand 1–60 and showBrand', () => {
    expect(ok({ recentBrands: [] })).toBe(true);
    expect(ok({ recentBrands: [{ category: 'FOOD_DRINKS', month: '2026-12' }] })).toBe(true);
    expect(ok({ recentBrands: [{ category: 'TELECOM', month: '2025-12', brand: 'Vodafone', showBrand: true }] })).toBe(true);
    expect(ok({ recentBrands: [{ category: 'SPORTS', month: '2026-01' }] })).toBe(false);
    expect(ok({ recentBrands: [{ category: 'CARS', month: '2026-01', brand: '' }] })).toBe(false);
    expect(ok({ recentBrands: [{ category: 'CARS', month: '2026-01', brand: 'x'.repeat(61) }] })).toBe(false);
    expect(ok({ recentBrands: Array.from({ length: 11 }, () => ({ category: 'CARS', month: '2026-01' })) })).toBe(false);
  });

  test('month: YYYY-MM, not after this month, at most 12 months back', () => {
    expect(isRecentBrandMonth('2026-12')).toBe(true);
    expect(isRecentBrandMonth('2025-12')).toBe(true);
    expect(isRecentBrandMonth('2025-11')).toBe(false);
    expect(isRecentBrandMonth('2027-01')).toBe(false);
    expect(isRecentBrandMonth('2026-13')).toBe(false);
    expect(isRecentBrandMonth('2026-1')).toBe(false);
    expect(ok({ recentBrands: [{ category: 'CARS', month: '2027-01' }] })).toBe(false);
    expect(ok({ recentBrands: [{ category: 'CARS', month: '2025-11' }] })).toBe(false);
    expect(ok({ recentBrands: [{ category: 'CARS', month: '2026-00' }] })).toBe(false);
  });

  test('the month window follows Cairo, not UTC', () => {
    // 23:30 UTC on Nov 30 is already Dec 1 in Cairo.
    const lateNovUtc = new Date('2026-11-30T23:30:00Z');
    expect(isRecentBrandMonth('2026-12', lateNovUtc)).toBe(true);
    expect(isRecentBrandMonth('2025-11', lateNovUtc)).toBe(false);
  });
});

describe('B1 write: not open to', () => {
  test('canonical chips only, deduped, [] means none', () => {
    expect(ok({ notOpenTo: [] })).toBe(true);
    const parsed = UpdateTalentProfileInput.parse({ notOpenTo: ['مايوه', 'مايوه', 'محتوى سياسي'] });
    expect(parsed.notOpenTo).toEqual(['مايوه', 'محتوى سياسي']);
    expect(ok({ notOpenTo: ['Swimwear'] })).toBe(false);
  });

  test('repeats of all six chips dedupe to the six', () => {
    const repeated = [...NOT_OPEN_TO_CHIPS, ...NOT_OPEN_TO_CHIPS];
    const parsed = UpdateTalentProfileInput.parse({ notOpenTo: repeated });
    expect(parsed.notOpenTo).toEqual([...NOT_OPEN_TO_CHIPS]);
  });
});

describe('B1 write: chest, waist, hips', () => {
  test('whole cm 40–200, null erases', () => {
    for (const key of ['chestCm', 'waistCm', 'hipsCm']) {
      expect(ok({ [key]: 40 })).toBe(true);
      expect(ok({ [key]: 200 })).toBe(true);
      expect(ok({ [key]: null })).toBe(true);
      expect(ok({ [key]: 39 })).toBe(false);
      expect(ok({ [key]: 201 })).toBe(false);
      expect(ok({ [key]: 90.5 })).toBe(false);
    }
  });
});

describe('B1 write: availability', () => {
  test('today in Cairo and the BUSY window', () => {
    expect(platformToday()).toBe('2026-12-19');
    expect(busyUntilWindow()).toEqual({ min: '2026-12-19', max: '2027-12-19' });
    expect(isBusyUntilDay('2026-12-19')).toBe(true);
    expect(isBusyUntilDay('2027-12-19')).toBe(true);
    expect(isBusyUntilDay('2026-12-18')).toBe(false);
    expect(isBusyUntilDay('2027-12-20')).toBe(false);
    expect(isBusyUntilDay('2027-02-30')).toBe(false);
  });

  test('BUSY needs a day from today to +365', () => {
    expect(ok({ availabilityStatus: 'BUSY', busyUntil: '2027-01-15' })).toBe(true);
    expect(ok({ availabilityStatus: 'BUSY' })).toBe(false);
    expect(ok({ availabilityStatus: 'BUSY', busyUntil: null })).toBe(false);
    expect(ok({ availabilityStatus: 'BUSY', busyUntil: '2026-12-01' })).toBe(false);
    expect(ok({ availabilityStatus: 'BUSY', busyUntil: '2028-01-01' })).toBe(false);
    expect(ok({ availabilityStatus: 'BUSY', busyUntil: '2027-01-15T00:00:00.000Z' })).toBe(false);
  });

  test('OPEN and NOT_LOOKING take no day; busyUntil needs a status', () => {
    expect(ok({ availabilityStatus: 'OPEN' })).toBe(true);
    expect(ok({ availabilityStatus: 'NOT_LOOKING' })).toBe(true);
    expect(ok({ availabilityStatus: 'OPEN', busyUntil: null })).toBe(true);
    expect(ok({ availabilityStatus: 'OPEN', busyUntil: '2027-01-15' })).toBe(false);
    expect(ok({ availabilityStatus: 'NOT_LOOKING', busyUntil: '2027-01-15' })).toBe(false);
    expect(ok({ busyUntil: '2027-01-15' })).toBe(false);
    expect(ok({ busyUntil: null })).toBe(false);
    expect(ok({ availabilityStatus: 'AWAY' })).toBe(false);
    expect(ok({ availabilityStatus: 'NOT_LOOKING', busyUntil: null })).toBe(true);
  });

  test('delta 1: the lists are not nullable; [] clears a list (B3a: a null status stores OPEN)', () => {
    expect(ok({ availabilityStatus: null })).toBe(true);
    expect(ok({ training: null })).toBe(false);
    expect(ok({ recentBrands: null })).toBe(false);
    expect(ok({ notOpenTo: null })).toBe(false);
    expect(ok({ training: [], recentBrands: [], notOpenTo: [] })).toBe(true);
  });

  test('delta 1: the shared schema is lenient by +3h; the exact helpers are not', () => {
    expect(PLATFORM_DAY_LENIENCY_MS).toBe(3 * 60 * 60 * 1000);
    try {
      // 23:30 on Dec 18 in Cairo (UTC+2); +3h is already Dec 19.
      jest.setSystemTime(new Date('2026-12-18T21:30:00Z'));
      expect(isBusyUntilDay('2027-12-19')).toBe(false);
      expect(ok({ availabilityStatus: 'BUSY', busyUntil: '2027-12-19' })).toBe(true);
      expect(ok({ availabilityStatus: 'BUSY', busyUntil: '2027-12-20' })).toBe(false);
      expect(ok({ availabilityStatus: 'BUSY', busyUntil: '2026-12-18' })).toBe(true);
      // 23:30 on Nov 30 in Cairo; +3h is December.
      jest.setSystemTime(new Date('2026-11-30T21:30:00Z'));
      expect(isRecentBrandMonth('2026-12')).toBe(false);
      expect(ok({ recentBrands: [{ category: 'CARS', month: '2026-12' }] })).toBe(true);
      expect(ok({ recentBrands: [{ category: 'CARS', month: '2027-01' }] })).toBe(false);
    } finally {
      jest.setSystemTime(NOW);
    }
  });
});

describe('update and create inputs', () => {
  test('delta 1: the unrefined TalentProfileFields is what .shape/.pick/.extend use', () => {
    expect(Object.keys(TalentProfileFields.shape)).toEqual(
      expect.arrayContaining(['displayName', 'playingAgeMin', 'availabilityStatus', 'busyUntil', 'notOpenTo']),
    );
    const picked = TalentProfileFields.pick({ chestCm: true }).partial();
    expect(picked.parse({ chestCm: 98 })).toEqual({ chestCm: 98 });
  });

  test('absent keys stay absent (a PATCH touching one field)', () => {
    expect(UpdateTalentProfileInput.parse({ chestCm: 98 })).toEqual({ chestCm: 98 });
  });

  test('the create input applies the same rules', () => {
    const base = {
      displayName: 'Omar Hassan',
      dob: '1999-01-01T00:00:00.000Z',
      gender: 'MALE',
      governorate: 'Alexandria',
      categories: ['ACTOR'],
    };
    expect(CreateTalentProfileInput.safeParse(base).success).toBe(true);
    expect(CreateTalentProfileInput.safeParse({ ...base, playingAgeMin: 22 }).success).toBe(false);
    expect(CreateTalentProfileInput.safeParse({ ...base, playingAgeMin: 22, playingAgeMax: 30 }).success).toBe(true);
  });
});

// -----------------------------------------------------------------------------
// Read side
// -----------------------------------------------------------------------------

const PROFILE = {
  id: 't1',
  displayName: 'Omar Hassan',
  stageName: null,
  slug: null,
  bio: null,
  categories: ['ACTOR'],
  skills: [],
  skillsDetailed: [],
  languages: [],
  dialects: [],
  heightCm: null,
  governorate: 'Alexandria',
  city: null,
  age: 26,
  ageBucket: '25-34',
  primaryPhotoUrl: null,
  verified: false,
  idVerifiedAt: null,
  verifiedCount: 0,
  completeness: 40,
  lastActiveBucket: 'today',
  openToTravel: false,
  ratingAvg: null,
  ratingCount: 0,
  recommendPct: null,
  media: [],
  socialLinks: [],
  externalCredits: [],
  missingItems: [],
  weightKg: null,
  skinTone: null,
  clothingSize: null,
  shoeSizeEu: null,
  hairColor: null,
  hairTexture: null,
  hairLength: null,
  eyeColor: null,
  hasTattoo: null,
  tattooLocation: null,
  eyewear: null,
  hasBraces: null,
  isUnionMember: null,
  hasPassport: null,
  travelReadiness: null,
  fears: [],
  lookChanges: [],
  scars: null,
};

describe('TalentPublicView', () => {
  test('an older server: none of the new keys, and the four private keys still sent as null', () => {
    const parsed = TalentPublicView.parse({
      ...PROFILE,
      bloodType: null,
      maritalStatus: null,
      educationLevel: null,
      allergies: null,
    });
    expect(parsed.playingAgeMin).toBeUndefined();
    expect(parsed.availabilityStatus).toBeUndefined();
    expect(parsed.readiness).toBeUndefined();
    expect(parsed.saved).toBeUndefined();
    expect(parsed.shareable).toBeUndefined();
  });

  test('B2: a producer payload without the four private keys parses', () => {
    const parsed = TalentPublicView.parse(PROFILE);
    expect('bloodType' in parsed).toBe(false);
    expect('allergies' in parsed).toBe(false);
  });

  test('the owner view with every new field', () => {
    const parsed = TalentPublicView.parse({
      ...PROFILE,
      playingAgeMin: 22,
      playingAgeMax: 30,
      training: [{ title: 'Workshop', place: null, year: null }],
      notOpenTo: ['مايوه'],
      recentBrands: [{ category: 'TELECOM', month: '2026-08', brand: 'Brand', showBrand: false }],
      chestCm: 98,
      waistCm: null,
      hipsCm: null,
      availabilityStatus: 'BUSY',
      busyUntil: '2027-01-15',
      readiness: [
        {
          tab: 'ACTING',
          ready: false,
          done: 3,
          total: 4,
          items: [
            { key: 'playing_age', done: true },
            { key: 'showreel', done: true },
            { key: 'credit', done: true },
            { key: 'training', done: false },
          ],
        },
      ],
      sectionsSavedAt: { lookChanges: '2026-12-01T10:00:00.000Z' },
    });
    expect(parsed.readiness?.[0]).toMatchObject({ tab: 'ACTING', done: 3, total: 4 });
    expect(parsed.recentBrands?.[0].showBrand).toBe(false);
  });

  test('the producer view: brand null without showBrand, tabReady and saved', () => {
    const parsed = TalentPublicView.parse({
      ...PROFILE,
      recentBrands: [{ category: 'TELECOM', month: '2026-08', brand: null }],
      tabReady: { ACTING: true },
      saved: true,
    });
    expect(parsed.recentBrands?.[0]).toEqual({ category: 'TELECOM', month: '2026-08', brand: null });
    expect(parsed.tabReady).toEqual({ ACTING: true });
    expect(parsed.saved).toBe(true);
  });

  test('the producer view: shareable, true or false; anything else is refused', () => {
    expect(TalentPublicView.parse({ ...PROFILE, shareable: true }).shareable).toBe(true);
    expect(TalentPublicView.parse({ ...PROFILE, shareable: false }).shareable).toBe(false);
    expect(TalentPublicView.safeParse({ ...PROFILE, shareable: 'yes' }).success).toBe(false);
  });

  test('an unknown readiness item key does not fail the profile', () => {
    expect(
      TalentPublicView.safeParse({
        ...PROFILE,
        readiness: [{ tab: 'ACTING', ready: false, done: 0, total: 5, items: [{ key: 'future_item', done: false }] }],
      }).success,
    ).toBe(true);
  });

  test('refuses an unknown status or brand category', () => {
    expect(TalentPublicView.safeParse({ ...PROFILE, availabilityStatus: 'AWAY' }).success).toBe(false);
    expect(
      TalentPublicView.safeParse({ ...PROFILE, recentBrands: [{ category: 'SPORTS', month: '2026-08', brand: null }] })
        .success,
    ).toBe(false);
  });
});

describe('media', () => {
  const ASSET = {
    id: 'm1',
    kind: 'VIDEO',
    url: 'https://cdn.example.com/v.mp4',
    thumbUrl: null,
    durationMs: 42_000,
    sizeBytes: null,
    mimeType: null,
    isPrimary: false,
    isShowreel: false,
    shotType: null,
    capturedAt: null,
    createdAt: '2026-11-01T10:00:00.000Z',
  };

  test('isIntro is optional on the view', () => {
    expect(MediaAssetView.parse(ASSET).isIntro).toBeUndefined();
    expect(MediaAssetView.parse({ ...ASSET, isIntro: true }).isIntro).toBe(true);
  });

  test('register: isIntro only with a VIDEO', () => {
    expect(RegisterMediaInput.safeParse({ key: 'k', kind: 'VIDEO', isIntro: true }).success).toBe(true);
    expect(RegisterMediaInput.safeParse({ key: 'k', kind: 'IMAGE', isIntro: true }).success).toBe(false);
    expect(RegisterMediaInput.safeParse({ key: 'k', kind: 'IMAGE', isIntro: false }).success).toBe(true);
    expect(RegisterMediaInput.safeParse({ key: 'k', kind: 'IMAGE', shotType: 'NATURAL' }).success).toBe(true);
  });

  test('relabel: shot type and capture date, each optional or null', () => {
    expect(RelabelMediaInput.safeParse({ shotType: 'NATURAL' }).success).toBe(true);
    expect(RelabelMediaInput.safeParse({ shotType: null, capturedAt: null }).success).toBe(true);
    expect(RelabelMediaInput.safeParse({ capturedAt: '2026-11-01T00:00:00.000Z' }).success).toBe(true);
    expect(RelabelMediaInput.safeParse({ capturedAt: '2026-11' }).success).toBe(false);
    expect(RelabelMediaInput.safeParse({ shotType: 'SELFIE' }).success).toBe(false);
  });
});

describe('B5 saved talent', () => {
  const ROW = {
    id: 't1',
    displayName: 'Omar Hassan',
    primaryPhotoUrl: null,
    categories: ['ACTOR'],
    ageBucket: null,
    governorate: 'Alexandria',
    city: null,
    heightCm: null,
    lastActiveBucket: 'today',
    verified: false,
    ratingAvg: null,
    ratingCount: 0,
  };

  test('search rows take tabReady, optionally', () => {
    expect(TalentSearchRow.parse(ROW).tabReady).toBeUndefined();
    expect(TalentSearchRow.parse({ ...ROW, tabReady: { ACTING: false } }).tabReady).toEqual({ ACTING: false });
  });

  test('a saved row is a search row plus savedAt', () => {
    expect(SavedTalentRow.safeParse(ROW).success).toBe(false);
    expect(SavedTalentRow.parse({ ...ROW, savedAt: '2026-12-19T08:00:00.000Z' }).savedAt).toBe(
      '2026-12-19T08:00:00.000Z',
    );
    expect(
      SavedTalentResult.safeParse({ items: [{ ...ROW, savedAt: '2026-12-19T08:00:00.000Z' }], nextCursor: null })
        .success,
    ).toBe(true);
  });

  test('save answers and the list query', () => {
    expect(SaveTalentResult.parse({ saved: true, savedAt: '2026-12-19T08:00:00.000Z' }).saved).toBe(true);
    expect(SaveTalentResult.parse({ saved: false })).toEqual({ saved: false });
    expect(SavedTalentQuery.parse({})).toEqual({ limit: 20 });
    expect(SavedTalentQuery.safeParse({ limit: 51 }).success).toBe(false);
    expect(SavedTalentQuery.safeParse({ limit: 0 }).success).toBe(false);
  });
});

describe('B2 booking allergies', () => {
  test('talentAllergies is optional and nullable', () => {
    expect(BookingView.shape.talentAllergies.safeParse(undefined).success).toBe(true);
    expect(BookingView.shape.talentAllergies.safeParse(null).success).toBe(true);
    expect(BookingView.shape.talentAllergies.safeParse('Peanuts').success).toBe(true);
    // B3b: the producer's phone, the talent's side, optional and nullable too.
    expect(BookingView.shape.producerPhone.safeParse(undefined).success).toBe(true);
    expect(BookingView.shape.producerPhone.safeParse(null).success).toBe(true);
    expect(BookingView.shape.producerPhone.safeParse('+201001234567').success).toBe(true);
  });
});
