import type { TalentPublicView } from '../shared/dto/talent';

import {
  actingPreferences,
  appearanceRows,
  asAudienceSees,
  asProducerSees,
  availabilityRows,
  commercialSkills,
  experienceRows,
  modelingDetails,
  tabSections,
  visibleTabs,
} from './profile-view-model';

// The design profile fields (UX phase B9) on the profile: a row only with
// data, nothing from an older server, and nationality never for the public.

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
    city: null,
    age: 26,
    ageBucket: '25-29',
    primaryPhotoUrl: null,
    verified: false,
    idVerifiedAt: null,
    verifiedCount: 0,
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

const FILLED: Partial<TalentPublicView> = {
  nationality: 'EG',
  facialHair: 'SHORT_BEARD',
  remoteWork: true,
  workSchedule: 'FLEXIBLE',
  actingExperience: 'INTERMEDIATE',
  commercialExperience: 'ADVANCED',
  modelingExperience: 'BEGINNER',
  specializations: ['FILM_TV', 'COMMERCIAL_ACTING', 'PRODUCT_DEMO'],
  actingGenres: ['DRAMA', 'COMEDY'],
  rolePreferences: ['LEAD', 'SUPPORTING'],
  modelingPreferences: ['LOOKBOOK'],
  onCameraSpeaking: false,
  preferredIndustries: ['RETAIL', 'HOSPITALITY'],
  contentTypes: ['UGC'],
};

describe('absent fields: an older server sends none of the keys', () => {
  const old = profile();

  test('no B9 rows anywhere, and nothing throws', () => {
    expect(appearanceRows(old).map((row) => row.key)).not.toEqual(
      expect.arrayContaining(['nationality', 'facialHair']),
    );
    expect(availabilityRows(old).map((row) => row.key)).toEqual(['basedIn']);
    expect(experienceRows(old)).toEqual([]);
    expect(actingPreferences(old)).toEqual({ specializations: [], experience: null, genres: [], rolePreferences: [] });
    expect(commercialSkills(old)).toEqual({
      specializations: [],
      experience: null,
      onCameraSpeaking: null,
      industries: [],
      contentTypes: [],
    });
    expect(modelingDetails(old)).toEqual({ preferences: [], experience: null });
  });

  test('the tabs are as before: none opens for B9 fields that are not there', () => {
    expect(visibleTabs(old)).toEqual(['OVERVIEW']);
    expect(tabSections('COMMERCIAL', old)).toEqual([]);
  });

  test('a B9 server with nothing answered ([] and null) shows nothing either', () => {
    const blank = profile({
      nationality: null,
      facialHair: null,
      remoteWork: null,
      workSchedule: null,
      actingExperience: null,
      commercialExperience: null,
      modelingExperience: null,
      specializations: [],
      actingGenres: [],
      rolePreferences: [],
      modelingPreferences: [],
      onCameraSpeaking: null,
      preferredIndustries: [],
      contentTypes: [],
    });
    expect(visibleTabs(blank)).toEqual(['OVERVIEW']);
    expect(appearanceRows(blank)).toEqual([]);
    expect(experienceRows(blank)).toEqual([]);
  });

  test('values this build does not know are left out (a newer server)', () => {
    const newer = profile({ facialHair: 'SIDEBURNS' as never, actingGenres: ['WESTERN' as never] });
    expect(appearanceRows(newer)).toEqual([]);
    expect(actingPreferences(newer).genres).toEqual([]);
  });
});

describe('rows in the design\u2019s places, only with data', () => {
  const filled = profile({ ...FILLED, eyeColor: 'BROWN', heightCm: 180, categories: ['ACTOR'] });

  test('Appearance: Gender, Nationality, Eyes, Hair, Facial hair … Height', () => {
    expect(appearanceRows(filled).map((row) => row.key)).toEqual(['nationality', 'eyes', 'facialHair', 'height']);
  });

  test('Availability & travel: Remote work and Schedule after where they travel', () => {
    expect(availabilityRows(filled)).toEqual([
      { key: 'basedIn', governorate: 'ALEXANDRIA', city: null },
      { key: 'remoteWork', available: true },
      { key: 'schedule', value: 'FLEXIBLE' },
    ]);
  });

  test('a "no" is an answer: remote work false still shows', () => {
    expect(availabilityRows(profile({ remoteWork: false })).map((row) => row.key)).toContain('remoteWork');
  });

  test('Professional experience: Acting, Modeling, Commercial, then completed bookings', () => {
    expect(experienceRows({ ...filled, onSetCreditCount: 6 })).toEqual([
      { key: 'acting', level: 'INTERMEDIATE' },
      { key: 'modeling', level: 'BEGINNER' },
      { key: 'commercial', level: 'ADVANCED' },
      { key: 'completedBookings', count: 6 },
    ]);
  });

  test('specializations split between Acting and Commercial skills', () => {
    expect(actingPreferences(filled).specializations).toEqual(['FILM_TV']);
    expect(commercialSkills(filled).specializations).toEqual(['COMMERCIAL_ACTING', 'PRODUCT_DEMO']);
  });

  test('the B9 answers open their tabs', () => {
    expect(tabSections('ACTING', filled)).toEqual(['actingFacts']);
    // Measurements join a tab that has something of its own (the height here).
    expect(tabSections('COMMERCIAL', filled)).toEqual(['commercialSkills', 'measurements']);
    expect(tabSections('MODELING', filled)).toEqual(['modelingPreferences', 'measurements']);
  });
});

describe('nationality never on the public view', () => {
  const sent = profile({ ...FILLED });

  test('the public audience gets no nationality, so no row', () => {
    const shown = asAudienceSees(sent, 'public');
    expect(shown.nationality).toBeNull();
    expect(appearanceRows(shown).map((row) => row.key)).not.toContain('nationality');
  });

  test('casting viewers (owner, producers, admins) keep it', () => {
    expect(appearanceRows(asAudienceSees(sent, 'casting')).map((row) => row.key)).toContain('nationality');
  });

  test('the other B9 fields reach every audience', () => {
    const shown = asAudienceSees(sent, 'public');
    expect(appearanceRows(shown).map((row) => row.key)).toContain('facialHair');
    expect(experienceRows(shown)).toHaveLength(3);
  });

  test('the owner\u2019s producer preview shows what producers get: nationality included', () => {
    expect(asProducerSees(sent).nationality).toBe('EG');
  });

  test('a server null (the public read) shows no row', () => {
    expect(appearanceRows(profile({ ...FILLED, nationality: null })).map((row) => row.key)).not.toContain(
      'nationality',
    );
  });
});
