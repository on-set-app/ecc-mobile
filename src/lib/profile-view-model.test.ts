import type { MediaAssetView } from '../shared/dto/media';
import type { TalentPublicView } from '../shared/dto/talent';

import {
  appearanceRows,
  asProducerSees,
  availabilityOf,
  availabilityRows,
  availabilityTone,
  COVER_ONLY_PHOTO_ID,
  digitalsPhotos,
  experienceRows,
  heroLabelText,
  heroPhotos,
  introVideoOf,
  isProducerLayout,
  knowsProfilePhase,
  measurementRows,
  naturalPhotos,
  otherVideos,
  photosFromDate,
  playingAgeRange,
  PRODUCER_HIDDEN_FIELDS,
  recentBrandRows,
  recentBrandsAsProducerSees,
  shownAge,
  showreelOf,
  stageNameOf,
  statCells,
  stepPhotoIndex,
  tabSections,
  trainingParts,
  trustRows,
  typeLine,
  typeLineCategories,
  visibleTabs,
  voiceSampleOf,
  withoutProducerHiddenFields,
} from './profile-view-model';

const CREATED = '2026-10-01T10:00:00.000Z';

function media(id: string, over: Partial<MediaAssetView> = {}): MediaAssetView {
  return {
    id,
    kind: 'IMAGE',
    url: `https://cdn.example/${id}.jpg`,
    thumbUrl: null,
    durationMs: null,
    sizeBytes: null,
    mimeType: null,
    isPrimary: false,
    isShowreel: false,
    shotType: null,
    capturedAt: null,
    createdAt: CREATED,
    ...over,
  };
}

function profile(over: Partial<TalentPublicView> = {}): TalentPublicView {
  return {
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
    governorate: 'ALEXANDRIA',
    city: 'Smouha',
    age: 26,
    ageBucket: '25-29',
    primaryPhotoUrl: null,
    verified: false,
    idVerifiedAt: null,
    verifiedCount: 2,
    completeness: 80,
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
    bloodType: null,
    maritalStatus: null,
    educationLevel: null,
    allergies: null,
    scars: null,
    ...over,
  };
}

const shot = (slot: string) => ({ HEADSHOT: 'Headshot', FULL_BODY: 'Full body' })[slot] ?? slot;

describe('modes', () => {
  test('preview uses the producer layout', () => {
    expect(isProducerLayout('owner')).toBe(false);
    expect(isProducerLayout('producer')).toBe(true);
    expect(isProducerLayout('preview')).toBe(true);
  });
});

describe('privacy (decision 2)', () => {
  const secret = profile({
    bloodType: 'O_POS',
    maritalStatus: 'SINGLE',
    educationLevel: 'BACHELORS',
    allergies: 'Peanuts',
  });

  test('the producer copy drops every hidden field', () => {
    const clean = withoutProducerHiddenFields(secret);
    // B2: the keys go, as the server leaves them out.
    for (const field of PRODUCER_HIDDEN_FIELDS) expect(field in clean).toBe(false);
    // The input is not changed.
    expect(secret.allergies).toBe('Peanuts');
  });

  test('no producer row ever carries a hidden value', () => {
    const rows = JSON.stringify([
      appearanceRows(secret),
      availabilityRows(secret),
      measurementRows(secret),
      trustRows(secret),
      statCells(secret),
    ]);
    for (const value of ['O_POS', 'SINGLE', 'BACHELORS', 'Peanuts']) expect(rows).not.toContain(value);
  });

  test('the preview hides the age when the talent hides it, and when a minor', () => {
    expect(asProducerSees(profile({ hideAge: true })).age).toBeNull();
    expect(asProducerSees(profile({ hideAge: true })).ageBucket).toBeNull();
    expect(asProducerSees(profile({ ageAlwaysHidden: true })).age).toBeNull();
    expect(asProducerSees(profile({ hideAge: false })).age).toBe(26);
  });

  test("the preview takes the age switches from the owner's own profile", () => {
    // The public read carries no switch; the owner's own profile hides the age.
    expect(asProducerSees(profile({ hideAge: undefined }), { hideAge: true }).age).toBeNull();
    expect(asProducerSees(profile({}), { ageAlwaysHidden: true }).ageBucket).toBeNull();
    // The owner's own "show" wins over a stale public flag.
    expect(asProducerSees(profile({ hideAge: true }), { hideAge: false }).age).toBe(26);
  });

  test('the preview shows the governorate only when the talent chose that', () => {
    expect(asProducerSees(profile({ locationPrecision: 'GOVERNORATE' })).city).toBeNull();
    expect(asProducerSees(profile({ locationPrecision: 'CITY' })).city).toBe('Smouha');
  });

  test('the preview drops private and owner-only fields', () => {
    const seen = asProducerSees({ ...secret, visibility: 'PUBLIC', blockedProducerIds: ['p1'] });
    expect('allergies' in seen).toBe(false);
    expect(seen.visibility).toBeUndefined();
    expect(seen.blockedProducerIds).toBeUndefined();
  });
});

describe('identity line', () => {
  test('age shows unless hidden or a minor', () => {
    expect(shownAge({ age: 26 })).toBe(26);
    expect(shownAge({ age: 26, hideAge: true })).toBeNull();
    expect(shownAge({ age: 16, ageAlwaysHidden: true })).toBeNull();
    expect(shownAge({ age: null })).toBeNull();
  });

  test('type line joins the labels in the talent order', () => {
    const label = (c: string) => c.toLowerCase();
    expect(typeLine(['ACTOR', 'COMMERCIAL_TALENT', 'FASHION_MODEL'], label)).toBe(
      'actor · commercial_talent · model',
    );
  });

  test('type line keeps content creators and voice acting (they have no tab)', () => {
    expect(typeLineCategories(['CONTENT_CREATOR', 'VOICE_OVER'])).toEqual([
      'CONTENT_CREATOR',
      'VOICE_OVER',
    ]);
  });

  test('type line folds to the design\'s 5: one Model for every modeling value, EXTRA as Actor', () => {
    expect(typeLineCategories(['MODEL', 'FITNESS_MODEL'])).toEqual(['MODEL']);
    expect(typeLineCategories(['FASHION_MODEL', 'BEAUTY_MODEL'])).toEqual(['MODEL']);
    expect(typeLineCategories(['MODEL'])).toEqual(['MODEL']);
    expect(typeLineCategories(['EXTRA', 'ACTOR', 'VOICE_OVER'])).toEqual(['ACTOR', 'VOICE_OVER']);
  });
});

describe('stats card', () => {
  test('height, age fallback and rating: three cells', () => {
    expect(statCells(profile({ heightCm: 181, ratingAvg: 4.8, ratingCount: 6 }))).toEqual([
      { kind: 'height', cm: 181 },
      { kind: 'age', years: 26 },
      { kind: 'rating', average: 4.8, count: 6 },
    ]);
  });

  test('no reviews: the rating cell goes (two cells)', () => {
    expect(statCells(profile({ heightCm: 181 })).map((c) => c.kind)).toEqual(['height', 'age']);
  });

  test('a hidden age leaves no age cell', () => {
    expect(statCells(profile({ heightCm: 181, hideAge: true })).map((c) => c.kind)).toEqual(['height']);
    expect(statCells(profile({ heightCm: 181, age: null })).map((c) => c.kind)).toEqual(['height']);
  });

  test('a rating average without a count stays hidden', () => {
    expect(statCells(profile({ ratingAvg: 4, ratingCount: 0 })).map((c) => c.kind)).toEqual(['age']);
  });
});

describe('hero photos', () => {
  test('cover first, then the gallery photos in order; videos, digitals and naturals out', () => {
    const p = profile({
      primaryPhotoUrl: 'https://cdn.example/c.jpg',
      media: [
        media('a', { shotType: 'FULL_BODY' }),
        media('v', { kind: 'VIDEO', isShowreel: true }),
        media('c', { shotType: 'HEADSHOT' }),
        media('d', { shotType: 'DIGITALS' }),
        media('n', { shotType: 'NATURAL' }),
        media('b'),
      ],
    });
    const photos = heroPhotos(p);
    expect(photos.map((x) => x.id)).toEqual(['c', 'a', 'b']);
    expect(photos.map((x) => x.mediaIndex)).toEqual([2, 0, 5]);
  });

  test('isPrimary marks the cover too', () => {
    const photos = heroPhotos(profile({ media: [media('a'), media('b', { isPrimary: true })] }));
    expect(photos.map((x) => x.id)).toEqual(['b', 'a']);
  });

  test('digitals and naturals page only when there is nothing else', () => {
    expect(heroPhotos(profile({ media: [media('d', { shotType: 'DIGITALS' })] })).map((x) => x.id)).toEqual(['d']);
    expect(
      heroPhotos(profile({ media: [media('d', { shotType: 'DIGITALS' }), media('a')] })).map((x) => x.id),
    ).toEqual(['a']);
  });

  test('the cover leads even when it is a digitals shot', () => {
    const p = profile({ media: [media('a'), media('d', { shotType: 'DIGITALS', isPrimary: true })] });
    expect(heroPhotos(p).map((x) => x.id)).toEqual(['d', 'a']);
  });

  test('a cover that is not in the gallery still shows, first', () => {
    const photos = heroPhotos(profile({ primaryPhotoUrl: 'https://cdn.example/avatar.jpg', media: [media('a')] }));
    expect(photos.map((x) => x.id)).toEqual([COVER_ONLY_PHOTO_ID, 'a']);
    expect(photos[0].mediaIndex).toBeNull();
  });

  test('no photos at all', () => {
    expect(heroPhotos(profile())).toEqual([]);
  });

  test('one chip: "label · n/N", either part alone, or nothing', () => {
    expect(heroLabelText({ shotType: 'HEADSHOT' }, { index: 0, total: 4 }, shot)).toBe('Headshot · 1/4');
    expect(heroLabelText({ shotType: 'FULL_BODY' }, { index: 0, total: 1 }, shot)).toBe('Full body');
    expect(heroLabelText({ shotType: null }, { index: 2, total: 3 }, shot)).toBe('3/3');
    // A portfolio shot has no slot name; a single one has no chip.
    expect(heroLabelText({ shotType: 'OTHER' }, { index: 0, total: 1 }, shot)).toBeNull();
    expect(heroLabelText({ shotType: 'NATURAL' }, { index: 0, total: 1 }, (s) => s)).toBe('NATURAL');
  });

  test('the oldest capture month', () => {
    expect(
      photosFromDate([
        { capturedAt: '2026-11-01T00:00:00.000Z' },
        { capturedAt: null },
        { capturedAt: '2026-03-01T00:00:00.000Z' },
      ]),
    ).toBe('2026-03-01T00:00:00.000Z');
    expect(photosFromDate([{ capturedAt: null }])).toBeNull();
    expect(photosFromDate([{ capturedAt: 'not a date' }])).toBeNull();
  });

  test('previous / next clamp at the ends', () => {
    expect(stepPhotoIndex(0, -1, 4)).toBe(0);
    expect(stepPhotoIndex(3, 1, 4)).toBe(3);
    expect(stepPhotoIndex(1, 1, 4)).toBe(2);
    expect(stepPhotoIndex(0, 1, 0)).toBe(0);
  });
});

describe('Overview rows: only those with data', () => {
  test('appearance: gender, eyes, hair parts, skin, build, height', () => {
    expect(
      appearanceRows(
        profile({
          gender: 'MALE',
          eyeColor: 'BROWN',
          hairColor: 'BLACK',
          hairTexture: 'CURLY',
          hairLength: 'SHORT',
          build: 'ATHLETIC',
          heightCm: 181,
        }),
      ),
    ).toEqual([
      { key: 'gender', value: 'MALE' },
      { key: 'eyes', value: 'BROWN' },
      {
        key: 'hair',
        parts: [
          { field: 'hairColor', value: 'BLACK' },
          { field: 'hairTexture', value: 'CURLY' },
          { field: 'hairLength', value: 'SHORT' },
        ],
      },
      { key: 'build', value: 'ATHLETIC' },
      { key: 'height', cm: 181 },
    ]);
    expect(appearanceRows(profile())).toEqual([]);
    // "Prefer not to say" is no answer to show.
    expect(appearanceRows(profile({ genderIdentity: 'PREFER_NOT_TO_SAY' }))).toEqual([]);
  });

  test('availability: based in, travel (readiness over the old switch), passport', () => {
    expect(
      availabilityRows(profile({ travelReadiness: 'ALL_EGYPT', openToTravel: true, hasPassport: false })),
    ).toEqual([
      { key: 'basedIn', governorate: 'ALEXANDRIA', city: 'Smouha' },
      { key: 'travel', readiness: 'ALL_EGYPT', governorates: [] },
      { key: 'passport', hasPassport: false },
    ]);
    expect(availabilityRows(profile({ governorate: '', openToTravel: true }))).toEqual([{ key: 'travelOpen' }]);
    expect(availabilityRows(profile({ governorate: '' }))).toEqual([]);
  });

  test('travel: the chosen governorates only with SELECTED_GOVERNORATES; INTERNATIONAL reads ALL_EGYPT', () => {
    const away = { governorate: '' };
    expect(
      availabilityRows(
        profile({ ...away, travelReadiness: 'SELECTED_GOVERNORATES', travelGovernorates: ['Cairo', 'Giza'] }),
      ),
    ).toEqual([{ key: 'travel', readiness: 'SELECTED_GOVERNORATES', governorates: ['Cairo', 'Giza'] }]);
    expect(availabilityRows(profile({ ...away, travelReadiness: 'INTERNATIONAL', travelGovernorates: [] }))).toEqual([
      { key: 'travel', readiness: 'ALL_EGYPT', governorates: [] },
    ]);
  });

  test('experience: the completed bookings, once there is one', () => {
    expect(experienceRows({ onSetCreditCount: 0 })).toEqual([]);
    expect(experienceRows({ onSetCreditCount: 3 })).toEqual([{ key: 'completedBookings', count: 3 }]);
  });

  test('reviews & trust: the ID check always, the rating with a review, the photo age with a dated photo', () => {
    expect(trustRows(profile(), NOW)).toEqual([{ key: 'identity', verified: false }]);
    const rated = profile({
      idVerifiedAt: '2026-10-01T00:00:00.000Z',
      ratingAvg: 4.8,
      ratingCount: 12,
      media: [media('h', { shotType: 'HEADSHOT', capturedAt: '2026-11-01T00:00:00.000Z' })],
    });
    expect(trustRows(rated, NOW)).toEqual([
      { key: 'identity', verified: true },
      { key: 'reviews', average: 4.8, count: 12 },
      { key: 'photos', recent: true, oldest: '2026-11-01T00:00:00.000Z' },
    ]);
  });

  test('links: the stage name only when it differs from the name', () => {
    expect(stageNameOf(profile())).toBeNull();
    expect(stageNameOf(profile({ stageName: ' Omar Hassan ' }))).toBeNull();
    expect(stageNameOf(profile({ stageName: 'O.H.' }))).toBe('O.H.');
  });

  test('voice sample (B3b): an AUDIO asset with a URL, in the Languages panel', () => {
    const sample = {
      id: 'a1',
      kind: 'AUDIO',
      url: 'https://cdn.example/a1.m4a',
      durationMs: 24000,
    } as unknown as NonNullable<TalentPublicView['voiceSample']>;
    expect(voiceSampleOf(profile())).toBeNull();
    expect(voiceSampleOf(profile({ voiceSample: null }))).toBeNull();
    expect(voiceSampleOf(profile({ voiceSample: { ...sample, kind: 'VIDEO' } }))).toBeNull();
    expect(voiceSampleOf(profile({ voiceSample: sample }))).toBe(sample);
    expect(tabSections('OVERVIEW', profile({ voiceSample: sample }))).toContain('languages');
  });
});

describe('measurements', () => {
  test("filled cells only, in the design's order", () => {
    const p = phaseProfile({
      heightCm: 181,
      chestCm: 98,
      shoeSizeEu: 43,
      weightKg: 74,
      clothingSize: 'M',
      topSize: 'L',
      inseamCm: 82,
      shouldersCm: null,
    });
    expect(measurementRows(p).map((r) => r.key)).toEqual([
      'height',
      'chest',
      'clothing',
      'topSize',
      'shoe',
      'weight',
      'inseam',
    ]);
    expect(measurementRows(profile())).toEqual([]);
  });
});

describe('videos', () => {
  const intro = media('intro', { kind: 'VIDEO', isIntro: true });
  const reel = media('reel', { kind: 'VIDEO', isShowreel: true });
  const clip = media('clip', { kind: 'VIDEO', thumbUrl: 'https://cdn/clip.jpg', durationMs: 12000 });

  test('the intro is its own video: never the showreel, never a performance sample', () => {
    const p = phaseProfile({ media: [intro, reel, clip] });
    expect(introVideoOf(p)?.id).toBe('intro');
    expect(showreelOf(p)?.id).toBe('reel');
    expect(otherVideos(p)).toEqual([{ id: 'clip', posterUrl: 'https://cdn/clip.jpg', durationMs: 12000, mediaIndex: 2 }]);
    expect(
      showreelOf(phaseProfile({ media: [media('both', { kind: 'VIDEO', isShowreel: true, isIntro: true })] })),
    ).toBeNull();
  });

  test('Overview leads with the intro when there is one', () => {
    expect(tabSections('OVERVIEW', phaseProfile({ media: [intro] }))[0]).toBe('introVideo');
    expect(tabSections('OVERVIEW', phaseProfile())).not.toContain('introVideo');
  });
});

describe('sections per tab: the same in every mode, filled ones only', () => {
  test('a sparse profile: Overview has only what is there, and is the only tab', () => {
    const sparse = profile({ governorate: '', categories: ['ACTOR', 'COMMERCIAL_TALENT', 'FASHION_MODEL'] });
    expect(tabSections('OVERVIEW', sparse, NOW)).toEqual(['reviews']);
    expect(tabSections('ACTING', sparse, NOW)).toEqual([]);
    expect(tabSections('COMMERCIAL', sparse, NOW)).toEqual([]);
    expect(visibleTabs({ ...sparse, categories: ['ACTOR'] }, NOW)).toEqual(['OVERVIEW']);
    // Model kinds alone open Modeling (Modeling preferences).
    expect(visibleTabs(sparse, NOW)).toEqual(['OVERVIEW', 'MODELING']);
  });

  test('Overview in order', () => {
    const full = phaseProfile({
      bio: 'Actor from Alexandria.',
      languages: ['ar'],
      skills: ['Horse riding'],
      heightCm: 181,
      stageName: 'O.H.',
      media: [media('intro', { kind: 'VIDEO', isIntro: true })],
    });
    expect(tabSections('OVERVIEW', { ...full, onSetCreditCount: 2 }, NOW)).toEqual([
      'introVideo',
      'about',
      'languages',
      'skills',
      'appearance',
      'availability',
      'experience',
      'reviews',
      'links',
    ]);
  });

  test('acting: showreel, facts, performance samples and credits', () => {
    expect(tabSections('ACTING', phaseProfile())).toEqual([]);
    const filled = phaseProfile({
      playingAgeMin: 22,
      playingAgeMax: 30,
      media: [media('reel', { kind: 'VIDEO', isShowreel: true }), media('clip', { kind: 'VIDEO' })],
    });
    expect(tabSections('ACTING', { ...filled, onSetCreditCount: 1 })).toEqual([
      'showreel',
      'actingFacts',
      'performanceSamples',
      'credits',
    ]);
    expect(tabSections('ACTING', phaseProfile({ training: [{ title: 'Workshop', place: null, year: null }] }))).toEqual([
      'actingFacts',
    ]);
  });

  test('commercial: natural photos, details; measurements only beside something of its own', () => {
    expect(tabSections('COMMERCIAL', phaseProfile({ heightCm: 181 }))).toEqual([]);
    const filled = phaseProfile({ heightCm: 181, media: [media('n1', { shotType: 'NATURAL' })], notOpenTo: ['مايوه'] });
    expect(tabSections('COMMERCIAL', filled)).toEqual(['naturalPhotos', 'commercialDetails', 'measurements']);
    expect(tabSections('COMMERCIAL', phaseProfile({ lookChanges: ['قص الشعر'] }))).toEqual(['commercialDetails']);
  });

  test('modeling: digitals, preferences, measurements', () => {
    const model = phaseProfile({
      categories: ['FASHION_MODEL'],
      heightCm: 181,
      media: [media('d1', { shotType: 'DIGITALS' })],
    });
    expect(tabSections('MODELING', model)).toEqual(['digitals', 'modelingPreferences', 'measurements']);
    expect(tabSections('MODELING', phaseProfile({ heightCm: 181 }))).toEqual([]);
  });

  test("the tabs keep the design's order", () => {
    const p = phaseProfile({
      categories: ['FASHION_MODEL'],
      lookChanges: ['قص الشعر'],
      playingAgeMin: 20,
      playingAgeMax: 25,
    });
    expect(visibleTabs(p, NOW)).toEqual(['OVERVIEW', 'ACTING', 'COMMERCIAL', 'MODELING']);
  });
});

describe('photo grids', () => {
  test('digitals and natural photos keep to their limits', () => {
    const naturals = Array.from({ length: 7 }, (_, i) => media(`n${i}`, { shotType: 'NATURAL' }));
    expect(naturalPhotos(phaseProfile({ media: naturals }))).toHaveLength(6);
    const digitals = Array.from({ length: 6 }, (_, i) => media(`d${i}`, { shotType: 'DIGITALS' }));
    expect(digitalsPhotos(phaseProfile({ media: digitals }))).toHaveLength(4);
  });
});

// =============================================================================
// Talent profile phase (backend contract draft 1)
// =============================================================================

/** A profile from a server that knows the phase: every new key at its default. */
function phaseProfile(over: Partial<TalentPublicView> = {}): TalentPublicView {
  return profile({
    playingAgeMin: null,
    playingAgeMax: null,
    training: [],
    notOpenTo: [],
    recentBrands: [],
    chestCm: null,
    waistCm: null,
    hipsCm: null,
    availabilityStatus: 'OPEN',
    busyUntil: null,
    ...over,
  });
}

const NOW = new Date('2026-12-19T08:00:00Z');

describe('profile phase: stats card', () => {
  test('the playing age takes the age cell, in every audience', () => {
    expect(statCells(phaseProfile({ heightCm: 181, playingAgeMin: 22, playingAgeMax: 30 }))).toEqual([
      { kind: 'height', cm: 181 },
      { kind: 'playingAge', min: 22, max: 30 },
    ]);
    expect(statCells(phaseProfile({ hideAge: true, playingAgeMin: 22, playingAgeMax: 30 })).map((c) => c.kind)).toEqual([
      'playingAge',
    ]);
  });

  test('without both ends the age is the fallback', () => {
    expect(statCells(phaseProfile({ playingAgeMin: 22 })).map((c) => c.kind)).toEqual(['age']);
    expect(statCells(phaseProfile()).map((c) => c.kind)).toEqual(['age']);
    expect(playingAgeRange(phaseProfile({ playingAgeMin: 22, playingAgeMax: 30 }))).toEqual({ min: 22, max: 30 });
  });
});

describe('profile phase: availability', () => {
  test('no pill on a server without the status', () => {
    expect(availabilityOf(profile())).toBeNull();
    expect(knowsProfilePhase(profile())).toBe(false);
    expect(knowsProfilePhase(phaseProfile())).toBe(true);
  });

  test('the B3a statuses, with the day they open from', () => {
    expect(availabilityOf(phaseProfile(), NOW)).toEqual({ status: 'OPEN', availableFrom: null });
    expect(
      availabilityOf(phaseProfile({ availabilityStatus: 'LIMITED', availableFrom: '2027-01-15' }), NOW),
    ).toEqual({ status: 'LIMITED', availableFrom: '2027-01-15' });
    expect(availabilityOf(phaseProfile({ availabilityStatus: 'NOT_AVAILABLE', availableFrom: null }), NOW)).toEqual({
      status: 'NOT_AVAILABLE',
      availableFrom: null,
    });
  });

  test('old values read through the mapping', () => {
    expect(availabilityOf(phaseProfile({ availabilityStatus: 'BUSY', busyUntil: '2027-01-15' }), NOW)).toEqual({
      status: 'NOT_AVAILABLE',
      availableFrom: '2027-01-16',
    });
    expect(availabilityOf(phaseProfile({ availabilityStatus: 'BUSY', busyUntil: null }), NOW)).toEqual({
      status: 'OPEN',
      availableFrom: null,
    });
    expect(availabilityOf(phaseProfile({ availabilityStatus: 'NOT_LOOKING' }), NOW)).toEqual({
      status: 'NOT_AVAILABLE',
      availableFrom: null,
    });
  });

  test('a status a newer server adds: neutral tone, and no pill', () => {
    const unknown = 'ON_VACATION' as unknown as 'OPEN';
    expect(availabilityTone(unknown)).toBe('neutral');
    // No raw enum on screen: an unknown status hides the pill and the row.
    const newer = phaseProfile({ availabilityStatus: unknown });
    expect(availabilityOf(newer)).toBeNull();
  });

  test('tones: open green, limited amber, not available neutral', () => {
    expect(availabilityTone('OPEN')).toBe('success');
    expect(availabilityTone('LIMITED')).toBe('warning');
    expect(availabilityTone('NOT_AVAILABLE')).toBe('neutral');
  });

});

describe('profile phase: acting and commercial details', () => {
  test('training: title · place · year, the parts that are there', () => {
    expect(trainingParts({ title: 'Workshop', place: 'Cairo', year: 2024 })).toEqual(['Workshop', 'Cairo', '2024']);
    expect(trainingParts({ title: 'Drama school', place: null, year: null })).toEqual(['Drama school']);
  });
  const brands: TalentPublicView['recentBrands'] = [
    { category: 'TELECOM', month: '2025-08', brand: 'Hidden Co', showBrand: false },
    { category: 'FOOD_DRINKS', month: '2026-01', brand: 'Juice Co', showBrand: true },
    { category: 'CARS', month: '2025-10', brand: null, showBrand: false },
  ];

  test('recent brands: the last 12 months, newest first', () => {
    jest.useFakeTimers({ now: NOW });
    try {
      expect(recentBrandRows(phaseProfile({ recentBrands: brands })).map((b) => b.month)).toEqual(['2026-01']);
    } finally {
      jest.useRealTimers();
    }
    const now = new Date('2026-08-15T10:00:00Z');
    expect(recentBrandRows(phaseProfile({ recentBrands: brands }), now).map((b) => b.month)).toEqual([
      '2026-01',
      '2025-10',
      '2025-08',
    ]);
  });

  test('a producer is sent the brand name only when shown', () => {
    expect(recentBrandsAsProducerSees(brands, new Date('2026-08-15T10:00:00Z'))).toEqual([
      { category: 'TELECOM', month: '2025-08', brand: null },
      { category: 'FOOD_DRINKS', month: '2026-01', brand: 'Juice Co' },
      { category: 'CARS', month: '2025-10', brand: null },
    ]);
  });

});

describe('profile phase: preview as a producer sees it', () => {
  test('owner-only phase fields go; recent brands are projected; measurements stay', () => {
    const own = phaseProfile({
      recentBrands: [{ category: 'TELECOM', month: '2026-08', brand: 'Hidden Co', showBrand: false }],
      chestCm: 98,
      readiness: [{ tab: 'ACTING', ready: true, done: 4, total: 4, items: [] }],
      sectionsSavedAt: { notOpenTo: '2026-12-01T00:00:00.000Z' },
      shareable: true,
    });
    const seen = asProducerSees(own, undefined, NOW);
    expect(seen.recentBrands).toEqual([{ category: 'TELECOM', month: '2026-08', brand: null }]);
    expect(seen.readiness).toBeUndefined();
    expect(seen.sectionsSavedAt).toBeUndefined();
    expect(seen.tabReady).toEqual({ ACTING: true });
    expect(seen.chestCm).toBe(98);
    expect(seen.saved).toBeUndefined();
    expect(seen.shareable).toBeUndefined();
  });
});
