import type { MediaAssetView } from '../shared/dto/media';
import type { TalentPublicView } from '../shared/dto/talent';
import { READINESS_ITEM_KEYS } from '../shared/taxonomy/profile';

import {
  answeredNone,
  asProducerSees,
  availabilityOf,
  availabilityRows,
  availabilityTone,
  COVER_ONLY_PHOTO_ID,
  digitalsCapacity,
  digitalsTiles,
  heroLabelText,
  heroPhotos,
  introVideoOf,
  isProducerLayout,
  knowsProfilePhase,
  lookRows,
  measurementRows,
  naturalPhotos,
  otherVideos,
  photosFromDate,
  playingAgeRange,
  PRODUCER_HIDDEN_FIELDS,
  READINESS_EDIT_TARGET,
  readinessCard,
  recentBrandRows,
  recentBrandsAsProducerSees,
  shownAge,
  showreelOf,
  statCells,
  stepPhotoIndex,
  tabSections,
  trainingParts,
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

const words = {
  shot: (slot: string) => ({ HEADSHOT: 'Headshot', FULL_BODY: 'Full body' })[slot] ?? slot,
  month: (iso: string) => `M(${iso.slice(0, 7)})`,
};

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
      lookRows(secret),
      availabilityRows(secret),
      measurementRows(secret, 'producer'),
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
  test('cover first, then the gallery photos in order; videos and digitals out', () => {
    const p = profile({
      categories: ['ACTOR', 'MODEL'],
      primaryPhotoUrl: 'https://cdn.example/c.jpg',
      media: [
        media('a', { shotType: 'FULL_BODY' }),
        media('v', { kind: 'VIDEO', isShowreel: true }),
        media('c', { shotType: 'HEADSHOT' }),
        media('d', { shotType: 'DIGITALS' }),
        media('b'),
      ],
    });
    const photos = heroPhotos(p);
    expect(photos.map((x) => x.id)).toEqual(['c', 'a', 'b']);
    expect(photos.map((x) => x.mediaIndex)).toEqual([2, 0, 4]);
  });

  test('isPrimary marks the cover too', () => {
    const photos = heroPhotos(profile({ media: [media('a'), media('b', { isPrimary: true })] }));
    expect(photos.map((x) => x.id)).toEqual(['b', 'a']);
  });

  test('with a Modeling tab, digitals page only when there is nothing else', () => {
    const model = { categories: ['MODEL' as const] };
    expect(
      heroPhotos(profile({ ...model, media: [media('d', { shotType: 'DIGITALS' })] })).map((x) => x.id),
    ).toEqual(['d']);
    expect(
      heroPhotos(profile({ ...model, media: [media('d', { shotType: 'DIGITALS' }), media('a')] })).map((x) => x.id),
    ).toEqual(['a']);
  });

  test('without a Modeling tab, digitals join the hero after the other photos', () => {
    const p = profile({
      categories: ['ACTOR'],
      media: [media('d', { shotType: 'DIGITALS' }), media('a'), media('b', { shotType: 'HEADSHOT' })],
    });
    expect(heroPhotos(p).map((x) => x.id)).toEqual(['a', 'b', 'd']);
  });

  test('the cover leads even when it is a digitals shot', () => {
    const p = profile({
      categories: ['MODEL'],
      media: [media('a'), media('d', { shotType: 'DIGITALS', isPrimary: true })],
    });
    expect(heroPhotos(p).map((x) => x.id)).toEqual(['d', 'a']);
    const actor = profile({
      categories: ['ACTOR'],
      media: [media('a'), media('d', { shotType: 'DIGITALS', isPrimary: true })],
    });
    expect(heroPhotos(actor).map((x) => x.id)).toEqual(['d', 'a']);
  });

  test('a cover that is not in the gallery still shows, first', () => {
    const photos = heroPhotos(
      profile({ primaryPhotoUrl: 'https://cdn.example/avatar.jpg', media: [media('a')] }),
    );
    expect(photos.map((x) => x.id)).toEqual([COVER_ONLY_PHOTO_ID, 'a']);
    expect(photos[0].mediaIndex).toBeNull();
  });

  test('no photos at all', () => {
    expect(heroPhotos(profile())).toEqual([]);
  });

  test('label: shot type and capture month, either alone, or nothing', () => {
    expect(heroLabelText({ shotType: 'HEADSHOT', capturedAt: '2026-11-01T00:00:00.000Z' }, words)).toBe(
      'Headshot · M(2026-11)',
    );
    expect(heroLabelText({ shotType: 'FULL_BODY', capturedAt: null }, words)).toBe('Full body');
    expect(heroLabelText({ shotType: null, capturedAt: '2026-11-01T00:00:00.000Z' }, words)).toBe(
      'M(2026-11)',
    );
    // A portfolio shot has no slot name.
    expect(heroLabelText({ shotType: 'OTHER', capturedAt: null }, words)).toBeNull();
  });

  test('"Photos from" is the oldest capture month', () => {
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

describe('rows', () => {
  test('look rows pair what is filled and skip what is not', () => {
    expect(
      lookRows(
        profile({ weightKg: 74, clothingSize: 'M', hairColor: 'BLACK', hairTexture: 'CURLY', skinTone: null }),
      ),
    ).toEqual([
      { key: 'weight', parts: [{ field: 'weightKg', value: 74 }] },
      { key: 'clothingShoe', parts: [{ field: 'clothingSize', value: 'M' }] },
      {
        key: 'hair',
        parts: [
          { field: 'hairColor', value: 'BLACK' },
          { field: 'hairTexture', value: 'CURLY' },
        ],
      },
    ]);
    expect(lookRows(profile())).toEqual([]);
    // B3b: the top size sits with the clothing size, for every producer.
    expect(lookRows(profile({ clothingSize: 'M', topSize: 'L' }))).toEqual([
      {
        key: 'clothingShoe',
        parts: [
          { field: 'clothingSize', value: 'M' },
          { field: 'topSize', value: 'L' },
        ],
      },
    ]);
    expect(lookRows(profile({ weightKg: 74, build: 'ATHLETIC' }))).toEqual([
      {
        key: 'weight',
        parts: [
          { field: 'weightKg', value: 74 },
          { field: 'build', value: 'ATHLETIC' },
        ],
      },
    ]);
  });

  test('availability: readiness wins over the old switch; passport either way', () => {
    expect(availabilityRows(profile({ travelReadiness: 'ALL_EGYPT', openToTravel: true, hasPassport: false }))).toEqual([
      { key: 'travel', readiness: 'ALL_EGYPT', governorates: [] },
      { key: 'passport', hasPassport: false },
    ]);
    expect(availabilityRows(profile({ openToTravel: true }))).toEqual([{ key: 'travelOpen' }]);
    expect(availabilityRows(profile())).toEqual([]);
  });

  test('measurements: the owner sees every row, a producer only filled ones', () => {
    const p = profile({ heightCm: 181, shoeSizeEu: 43 });
    expect(measurementRows(p, 'owner').map((r) => r.key)).toEqual(['height', 'clothing', 'shoe']);
    expect(measurementRows(p, 'producer').map((r) => r.key)).toEqual(['height', 'shoe']);
  });

  test('voice sample (B3b): an AUDIO asset with a URL, after the videos on Overview', () => {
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
    expect(tabSections('OVERVIEW', 'producer', profile({ voiceSample: sample }))).toContain('voiceSample');
    expect(tabSections('OVERVIEW', 'producer', profile())).not.toContain('voiceSample');
    // The owner on a server with the voice sample gets the section empty, to add one.
    expect(tabSections('OVERVIEW', 'owner', profile({ inseamCm: null }))).toContain('voiceSample');
    expect(tabSections('OVERVIEW', 'owner', profile())).not.toContain('voiceSample');
    expect(tabSections('OVERVIEW', 'producer', profile({ inseamCm: null }))).not.toContain('voiceSample');
  });

  test('measurements (B3b): inseam, shoulders and top size once the server sends them', () => {
    const p = profile({ heightCm: 181, inseamCm: 82, shouldersCm: null, topSize: 'L' });
    expect(measurementRows(p, 'owner').map((r) => r.key)).toEqual([
      'height',
      'inseam',
      'shoulders',
      'clothing',
      'topSize',
      'shoe',
    ]);
    expect(measurementRows(p, 'producer').map((r) => r.key)).toEqual(['height', 'inseam', 'topSize']);
  });

});

describe('digitals', () => {
  const one = profile({ media: [media('d1', { shotType: 'DIGITALS' }), media('h', { shotType: 'HEADSHOT' })] });

  test('a server before the phase keeps one: the owner gets "Add" only while it is empty', () => {
    expect(digitalsTiles(profile(), 'owner')).toEqual([{ kind: 'add' }]);
    expect(digitalsTiles(one, 'owner').map((t) => t.kind)).toEqual(['photo']);
  });

  test('a producer never gets an "Add" tile', () => {
    expect(digitalsTiles(profile(), 'producer')).toEqual([]);
    expect(digitalsTiles(one, 'preview').map((t) => t.kind)).toEqual(['photo']);
  });

  test('with room for four, the owner gets "Add" until there are four', () => {
    expect(digitalsTiles(profile(), 'owner', 4)).toEqual([{ kind: 'add' }]);
    expect(digitalsTiles(one, 'owner', 4).map((t) => t.kind)).toEqual(['photo', 'add']);
  });
});

describe('otherVideos', () => {
  test('non-showreel videos with their media index, photos and the showreel left out', () => {
    const input = profile({
      media: [
        media('p1'),
        media('reel', { kind: 'VIDEO', isShowreel: true }),
        media('clip', { kind: 'VIDEO', thumbUrl: 'https://cdn/clip.jpg', durationMs: 12000 }),
      ],
    });
    expect(otherVideos(input)).toEqual([
      { id: 'clip', posterUrl: 'https://cdn/clip.jpg', durationMs: 12000, mediaIndex: 2 },
    ]);
  });
});

describe('sections per tab and mode', () => {
  test('owner overview: About, Skills (empty states), Manage, Reviews & credits', () => {
    expect(tabSections('OVERVIEW', 'owner', profile())).toEqual(['about', 'skills', 'manage', 'reviews']);
  });

  test('producer overview: only filled sections, with Reviews & credits always', () => {
    expect(tabSections('OVERVIEW', 'producer', profile())).toEqual(['reviews']);
    const full = profile({
      bio: 'Hi',
      skills: ['Swimming'],
      languages: ['ar'],
      weightKg: 74,
      hasPassport: true,
      socialLinks: [{ platform: 'IMDB', url: 'https://imdb.com/name/nm1' }],
    });
    expect(tabSections('OVERVIEW', 'producer', full)).toEqual([
      'about',
      'skills',
      'languages',
      'look',
      'availability',
      'reviews',
      'links',
    ]);
    // The owner never gets the producer rows.
    expect(tabSections('OVERVIEW', 'owner', full)).toEqual(['about', 'skills', 'manage', 'reviews', 'links']);
  });

  test('overview: other videos after Skills, in both modes', () => {
    const withVideos = profile({
      bio: 'Hi',
      media: [media('reel', { kind: 'VIDEO', isShowreel: true }), media('clip', { kind: 'VIDEO' })],
    });
    expect(tabSections('OVERVIEW', 'owner', withVideos)).toEqual(['about', 'skills', 'videos', 'manage', 'reviews']);
    expect(tabSections('OVERVIEW', 'producer', withVideos)).toEqual(['about', 'videos', 'reviews']);
    // The showreel alone is not a "Videos" section; it lives in Acting.
    const reelOnly = profile({ media: [media('reel', { kind: 'VIDEO', isShowreel: true })] });
    expect(tabSections('OVERVIEW', 'producer', reelOnly)).toEqual(['reviews']);
  });

  test('no Acting tab: the showreel and credits move to Overview, when there are any', () => {
    const reel = media('reel', { kind: 'VIDEO', isShowreel: true });
    const credit = { id: 'x1', title: 'Ad', url: null, year: 2025, client: null, note: null };
    const model = profile({ categories: ['MODEL'], media: [reel], externalCredits: [credit] });
    expect(tabSections('OVERVIEW', 'producer', model)).toEqual(['showreel', 'credits', 'reviews']);
    expect(tabSections('OVERVIEW', 'owner', model)).toEqual(['about', 'skills', 'showreel', 'manage', 'credits', 'reviews']);
    // ON-SET work alone counts too.
    expect(tabSections('OVERVIEW', 'producer', { ...profile({ categories: ['MODEL'] }), onSetCreditCount: 1 })).toEqual([
      'credits',
      'reviews',
    ]);
    // Nothing to show: no empty sections, not even for the owner.
    expect(tabSections('OVERVIEW', 'owner', profile({ categories: ['MODEL'] }))).toEqual([
      'about',
      'skills',
      'manage',
      'reviews',
    ]);
    // With an Acting tab they stay there.
    const actor = profile({ categories: ['ACTOR'], media: [reel], externalCredits: [credit] });
    expect(tabSections('OVERVIEW', 'producer', actor)).toEqual(['reviews']);
  });

  test('acting: showreel and credits', () => {
    expect(tabSections('ACTING', 'owner', profile())).toEqual(['showreel', 'credits']);
    expect(tabSections('ACTING', 'producer', profile())).toEqual([]);
    const withReel = profile({ media: [media('v', { kind: 'VIDEO', isShowreel: true })] });
    expect(tabSections('ACTING', 'producer', withReel)).toEqual(['showreel']);
    expect(tabSections('ACTING', 'producer', { ...profile(), onSetCreditCount: 2 })).toEqual(['credits']);
  });

  test('commercial: look changes', () => {
    expect(tabSections('COMMERCIAL', 'owner', profile())).toEqual(['lookChanges']);
    expect(tabSections('COMMERCIAL', 'producer', profile())).toEqual([]);
    expect(tabSections('COMMERCIAL', 'producer', profile({ lookChanges: ['قص الشعر'] }))).toEqual([
      'lookChanges',
    ]);
  });

  test('modeling: kinds, digitals and measurements', () => {
    const model = profile({ categories: ['FASHION_MODEL'] });
    expect(tabSections('MODELING', 'owner', model)).toEqual(['modelKinds', 'digitals', 'measurements']);
    expect(tabSections('MODELING', 'producer', model)).toEqual(['modelKinds']);
  });

  test('a producer never gets an empty tab; the owner keeps it', () => {
    const p = profile({ categories: ['ACTOR', 'COMMERCIAL_TALENT', 'VOICE_OVER'] });
    expect(visibleTabs('owner', p)).toEqual(['OVERVIEW', 'ACTING', 'COMMERCIAL']);
    expect(visibleTabs('producer', p)).toEqual(['OVERVIEW']);
    expect(visibleTabs('preview', { ...p, lookChanges: ['قص الشعر'] })).toEqual(['OVERVIEW', 'COMMERCIAL']);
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
    // Shown even when the real age is hidden.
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
    expect(availabilityRows(newer).some((row) => row.key === 'status')).toBe(false);
  });

  test('tones: open green, limited amber, not available neutral', () => {
    expect(availabilityTone('OPEN')).toBe('success');
    expect(availabilityTone('LIMITED')).toBe('warning');
    expect(availabilityTone('NOT_AVAILABLE')).toBe('neutral');
  });

  test('the status row leads "Availability & travel"', () => {
    expect(availabilityRows(phaseProfile({ hasPassport: true }), NOW)).toEqual([
      { key: 'status', availability: { status: 'OPEN', availableFrom: null } },
      { key: 'passport', hasPassport: true },
    ]);
  });

  test('travel: the chosen governorates only with SELECTED_GOVERNORATES; INTERNATIONAL reads ALL_EGYPT', () => {
    expect(
      availabilityRows(
        profile({ travelReadiness: 'SELECTED_GOVERNORATES', travelGovernorates: ['Cairo', 'Giza'] }),
      ),
    ).toEqual([{ key: 'travel', readiness: 'SELECTED_GOVERNORATES', governorates: ['Cairo', 'Giza'] }]);
    expect(availabilityRows(profile({ travelReadiness: 'INTERNATIONAL', travelGovernorates: [] }))).toEqual([
      { key: 'travel', readiness: 'ALL_EGYPT', governorates: [] },
    ]);
  });
});

describe('profile phase: readiness', () => {
  const readiness: TalentPublicView['readiness'] = [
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
    {
      tab: 'COMMERCIAL',
      ready: true,
      done: 4,
      total: 4,
      items: [
        { key: 'natural_photos', done: true },
        { key: 'look_changes', done: true },
        { key: 'recent_brands', done: true },
        { key: 'not_open_to', done: true },
      ],
    },
  ];
  const p = phaseProfile({ categories: ['ACTOR', 'COMMERCIAL_TALENT'], readiness });

  test('the owner card: n of 4 and the next item', () => {
    expect(readinessCard(p, 'ACTING', 'owner')).toEqual({
      tab: 'ACTING',
      done: 3,
      total: 4,
      ready: false,
      next: 'training',
      nextTarget: 'training',
    });
    expect(readinessCard(p, 'COMMERCIAL', 'owner')).toEqual({
      tab: 'COMMERCIAL',
      done: 4,
      total: 4,
      ready: true,
      next: null,
      nextTarget: null,
    });
  });

  test('"Add 4 digitals" leads to the gallery until there are four', () => {
    const modeling = (digitals: number) =>
      phaseProfile({
        categories: ['FASHION_MODEL'],
        media: Array.from({ length: digitals }, (_, i) => media(`d${i}`, { shotType: 'DIGITALS' })),
        readiness: [
          { tab: 'MODELING', ready: false, done: 2, total: 4, items: [{ key: 'digitals', done: false }] },
        ],
      });
    expect(readinessCard(modeling(0), 'MODELING', 'owner')).toMatchObject({ next: 'digitals', nextTarget: 'digitals' });
    expect(readinessCard(modeling(1), 'MODELING', 'owner')).toMatchObject({ next: 'digitals', nextTarget: 'digitals' });
    expect(digitalsTiles(modeling(2), 'owner').map((t) => t.kind)).toEqual(['photo', 'photo', 'add']);
  });

  test('never for producers, the preview, Overview or a tab without a checklist', () => {
    expect(readinessCard(p, 'ACTING', 'producer')).toBeNull();
    expect(readinessCard(p, 'ACTING', 'preview')).toBeNull();
    expect(readinessCard(p, 'OVERVIEW', 'owner')).toBeNull();
    expect(readinessCard(p, 'MODELING', 'owner')).toBeNull();
    expect(readinessCard(profile(), 'ACTING', 'owner')).toBeNull();
  });

  test('an item key this build does not know is skipped', () => {
    const odd = phaseProfile({
      readiness: [
        {
          tab: 'ACTING',
          ready: false,
          done: 0,
          total: 2,
          items: [
            { key: 'future_item', done: false },
            { key: 'training', done: false },
          ],
        },
      ],
    });
    expect(readinessCard(odd, 'ACTING', 'owner')?.next).toBe('training');
  });

  test('the card leads the tab for the owner only', () => {
    expect(tabSections('ACTING', 'owner', p)[0]).toBe('readiness');
    expect(tabSections('ACTING', 'producer', p)).not.toContain('readiness');
  });

  test('every checklist item opens an editor', () => {
    expect(Object.keys(READINESS_EDIT_TARGET).sort()).toEqual([...READINESS_ITEM_KEYS].sort());
  });
});

describe('profile phase: videos', () => {
  const intro = media('intro', { kind: 'VIDEO', isIntro: true });
  const reel = media('reel', { kind: 'VIDEO', isShowreel: true });
  const clip = media('clip', { kind: 'VIDEO' });

  test('the intro is its own video: never the showreel, never in "Videos"', () => {
    const p = phaseProfile({ media: [intro, reel, clip] });
    expect(introVideoOf(p)?.id).toBe('intro');
    expect(showreelOf(p)?.id).toBe('reel');
    expect(otherVideos(p).map((v) => v.id)).toEqual(['clip']);
    // Even a row flagged both ways (it can't be) does not play as the reel.
    expect(showreelOf(phaseProfile({ media: [media('both', { kind: 'VIDEO', isShowreel: true, isIntro: true })] }))).toBeNull();
  });

  test('Overview leads with the intro: owner always (once the server knows it), producer when set', () => {
    expect(tabSections('OVERVIEW', 'owner', phaseProfile())[0]).toBe('introVideo');
    expect(tabSections('OVERVIEW', 'owner', profile())).not.toContain('introVideo');
    expect(tabSections('OVERVIEW', 'producer', phaseProfile())).not.toContain('introVideo');
    expect(tabSections('OVERVIEW', 'producer', phaseProfile({ media: [intro] }))[0]).toBe('introVideo');
  });
});

describe('profile phase: acting', () => {
  test('owner: playing age, showreel, training and credits, each with its empty state', () => {
    expect(tabSections('ACTING', 'owner', phaseProfile())).toEqual(['playingAge', 'showreel', 'training', 'credits']);
    // A server before the phase: the old two.
    expect(tabSections('ACTING', 'owner', profile())).toEqual(['showreel', 'credits']);
  });

  test('producer: only what is filled in', () => {
    expect(tabSections('ACTING', 'producer', phaseProfile())).toEqual([]);
    const filled = phaseProfile({
      playingAgeMin: 22,
      playingAgeMax: 30,
      training: [{ title: 'Workshop', place: 'Cairo', year: 2024 }],
    });
    expect(tabSections('ACTING', 'producer', filled)).toEqual(['playingAge', 'training']);
  });

  test('training: title · place · year, the parts that are there', () => {
    expect(trainingParts({ title: 'Workshop', place: 'Cairo', year: 2024 })).toEqual(['Workshop', 'Cairo', '2024']);
    expect(trainingParts({ title: 'Drama school', place: null, year: null })).toEqual(['Drama school']);
  });
});

describe('profile phase: commercial', () => {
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

  test('natural photos: their own grid, up to 6', () => {
    const naturals = Array.from({ length: 7 }, (_, i) => media(`n${i}`, { shotType: 'NATURAL' }));
    expect(naturalPhotos(phaseProfile({ media: naturals }))).toHaveLength(6);
  });

  test('owner sections, and "none" once answered', () => {
    expect(tabSections('COMMERCIAL', 'owner', phaseProfile())).toEqual([
      'naturalPhotos',
      'recentBrands',
      'lookChanges',
      'notOpenTo',
    ]);
    expect(tabSections('COMMERCIAL', 'owner', profile())).toEqual(['lookChanges']);
    const saved = phaseProfile({ sectionsSavedAt: { recentBrands: '2026-12-01T00:00:00.000Z' } });
    expect(answeredNone(saved, 'recentBrands', [])).toBe(true);
    expect(answeredNone(saved, 'notOpenTo', [])).toBe(false);
    expect(answeredNone(saved, 'recentBrands', [{}])).toBe(false);
    const noLookChanges = phaseProfile({ sectionsSavedAt: { lookChanges: '2026-12-01T00:00:00.000Z' }, lookChanges: [] });
    expect(answeredNone(noLookChanges, 'lookChanges', noLookChanges.lookChanges)).toBe(true);
    expect(answeredNone(phaseProfile({ lookChanges: [] }), 'lookChanges', [])).toBe(false);
  });

  test('producer sections: only what is filled in', () => {
    expect(tabSections('COMMERCIAL', 'producer', phaseProfile())).toEqual([]);
    const filled = phaseProfile({
      media: [media('n1', { shotType: 'NATURAL' })],
      notOpenTo: ['مايوه'],
    });
    expect(tabSections('COMMERCIAL', 'producer', filled)).toEqual(['naturalPhotos', 'notOpenTo']);
  });

  test('the hero leaves natural photos to the Commercial tab', () => {
    const p = phaseProfile({
      categories: ['COMMERCIAL_TALENT'],
      media: [media('h', { shotType: 'HEADSHOT' }), media('n1', { shotType: 'NATURAL' })],
    });
    expect(heroPhotos(p).map((ph) => ph.id)).toEqual(['h']);
    // Without the tab they join the hero, labelled.
    const actor = { ...p, categories: ['ACTOR' as const] };
    expect(heroPhotos(actor).map((ph) => ph.id)).toEqual(['h', 'n1']);
    expect(heroLabelText({ shotType: 'NATURAL', capturedAt: null }, { ...words, shot: (s: string) => s })).toBe('NATURAL');
  });
});

describe('profile phase: modeling', () => {
  test('digitals hold 4 once the server knows the phase', () => {
    expect(digitalsCapacity(profile())).toBe(1);
    expect(digitalsCapacity(phaseProfile())).toBe(4);
    const three = phaseProfile({ media: ['a', 'b', 'c'].map((id) => media(id, { shotType: 'DIGITALS' })) });
    expect(digitalsTiles(three, 'owner').map((t) => t.kind)).toEqual(['photo', 'photo', 'photo', 'add']);
    const four = phaseProfile({ media: ['a', 'b', 'c', 'd'].map((id) => media(id, { shotType: 'DIGITALS' })) });
    expect(digitalsTiles(four, 'owner').map((t) => t.kind)).toEqual(['photo', 'photo', 'photo', 'photo']);
  });

  test('measurements: chest, waist and hips after height', () => {
    const p = phaseProfile({ heightCm: 181, chestCm: 98, shoeSizeEu: 43 });
    expect(measurementRows(p, 'owner').map((r) => r.key)).toEqual(['height', 'chest', 'waist', 'hips', 'clothing', 'shoe']);
    expect(measurementRows(p, 'producer').map((r) => r.key)).toEqual(['height', 'chest', 'shoe']);
    // An unverified viewer is sent null: no rows.
    expect(measurementRows(phaseProfile({ heightCm: 181 }), 'producer').map((r) => r.key)).toEqual(['height']);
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
