import type { MediaAssetView } from '../shared/dto/media';
import type { TalentPublicView } from '../shared/dto/talent';

import {
  asProducerSees,
  availabilityRows,
  COVER_ONLY_PHOTO_ID,
  digitalsTiles,
  heroLabelText,
  heroPhotos,
  isProducerLayout,
  lookRows,
  measurementRows,
  photosFromDate,
  PRODUCER_HIDDEN_FIELDS,
  shownAge,
  statCells,
  stepPhotoIndex,
  otherVideos,
  tabSections,
  typeLine,
  typeLineCategories,
  visibleTabs,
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
    for (const field of PRODUCER_HIDDEN_FIELDS) expect(clean[field]).toBeNull();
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
    expect(seen.allergies).toBeNull();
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
      'actor · commercial_talent · fashion_model',
    );
  });

  test('type line keeps content creators and voice acting (they have no tab)', () => {
    expect(typeLineCategories(['CONTENT_CREATOR', 'VOICE_OVER'])).toEqual([
      'CONTENT_CREATOR',
      'VOICE_OVER',
    ]);
  });

  test('type line drops "any modeling" once a model kind is set', () => {
    expect(typeLineCategories(['MODEL', 'FITNESS_MODEL'])).toEqual(['FITNESS_MODEL']);
    expect(typeLineCategories(['MODEL'])).toEqual(['MODEL']);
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
  });

  test('availability: readiness wins over the old switch; passport either way', () => {
    expect(availabilityRows(profile({ travelReadiness: 'ALL_EGYPT', openToTravel: true, hasPassport: false }))).toEqual([
      { key: 'travel', readiness: 'ALL_EGYPT' },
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

});

describe('digitals', () => {
  const one = profile({ media: [media('d1', { shotType: 'DIGITALS' }), media('h', { shotType: 'HEADSHOT' })] });

  test('today the slot holds one: the owner gets "Add" only while it is empty', () => {
    expect(digitalsTiles(profile(), 'owner')).toEqual([{ kind: 'add' }]);
    expect(digitalsTiles(one, 'owner').map((t) => t.kind)).toEqual(['photo']);
  });

  test('a producer never gets an "Add" tile', () => {
    expect(digitalsTiles(profile(), 'producer')).toEqual([]);
    expect(digitalsTiles(one, 'preview').map((t) => t.kind)).toEqual(['photo']);
  });

  test('with room for four, the owner gets one "Add" tile after the photos', () => {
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
