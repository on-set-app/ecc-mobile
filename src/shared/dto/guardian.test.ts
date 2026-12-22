import { TokenPair } from './auth';
import { ApplicationTalentPreview } from './application';
import {
  GUARDIAN_CONSENT_KIND,
  GUARDIAN_CONSENT_VERSION,
  GuardianSetupInput,
  PUBLIC_FEATURES_OFF,
  isChildDob,
  readPublicFeatures,
} from './guardian';
import { ThreadParticipantPreview } from './messaging';
import { TalentSearchRow } from './talent';

const NOW = new Date('2026-12-22T10:00:00.000Z');

describe('readPublicFeatures', () => {
  it('reads the switch on only from a clear true', () => {
    expect(readPublicFeatures({ guardianMinors: true })).toEqual({ guardianMinors: true });
  });

  it.each([
    ['off', { guardianMinors: false }],
    ['an older server (no key)', {}],
    ['another type', { guardianMinors: 'true' }],
    ['no body', null],
    ['not an object', 'on'],
  ])('reads %s as off', (_label, body) => {
    expect(readPublicFeatures(body)).toEqual(PUBLIC_FEATURES_OFF);
  });
});

describe('isChildDob', () => {
  it('takes a child under 18', () => {
    expect(isChildDob('2016-05-01T00:00:00.000Z', NOW)).toBe(true);
  });

  it('takes a baby born today', () => {
    expect(isChildDob('2026-12-22T00:00:00.000Z', NOW)).toBe(true);
  });

  it('refuses an 18th birthday that has come', () => {
    expect(isChildDob('2008-12-22T00:00:00.000Z', NOW)).toBe(false);
    expect(isChildDob('2008-12-23T00:00:00.000Z', NOW)).toBe(true);
  });

  it('refuses a date in the future and a date that is not one', () => {
    expect(isChildDob('2026-12-23T00:00:00.000Z', NOW)).toBe(false);
    expect(isChildDob('not a date', NOW)).toBe(false);
  });
});

describe('GuardianSetupInput', () => {
  const body = {
    guardianName: 'Mona Adel',
    displayName: 'Yassin',
    dob: '2016-05-01T00:00:00.000Z',
    gender: 'MALE',
    governorate: 'Giza',
    consents: [{ kind: GUARDIAN_CONSENT_KIND, version: GUARDIAN_CONSENT_VERSION }],
  };

  it('parses the contract body', () => {
    expect(GuardianSetupInput.safeParse(body).success).toBe(true);
  });

  it('needs the consent tick', () => {
    expect(GuardianSetupInput.safeParse({ ...body, consents: [] }).success).toBe(false);
    expect(
      GuardianSetupInput.safeParse({ ...body, consents: [{ kind: 'TERMS', version: '1' }] }).success,
    ).toBe(false);
  });

  it('refuses an adult and the gender the setup does not offer', () => {
    expect(GuardianSetupInput.safeParse({ ...body, dob: '1990-01-01T00:00:00.000Z' }).success).toBe(false);
    expect(GuardianSetupInput.safeParse({ ...body, gender: 'OTHER' }).success).toBe(false);
  });
});

// Every key B7 adds to a view is optional: an older server (or the switch
// off) sends none, and those answers must still parse.
describe('B7 view keys are optional', () => {
  const user = { id: 'u1', role: 'TALENT', roleConfirmed: true, locale: 'ar' };

  it('TokenPair.user.guardian', () => {
    const pair = { accessToken: 'a', refreshToken: 'r', expiresIn: 900, user };
    expect(TokenPair.parse(pair).user.guardian).toBeUndefined();
    expect(TokenPair.parse({ ...pair, user: { ...user, guardian: true } }).user.guardian).toBe(true);
  });

  it('search rows', () => {
    const row = {
      id: 't1', displayName: 'Nour', primaryPhotoUrl: null, categories: ['ACTOR'], ageBucket: null,
      governorate: 'Cairo', city: null, heightCm: null, lastActiveBucket: 'today', verified: false,
      ratingAvg: null, ratingCount: 0,
    };
    expect(TalentSearchRow.parse(row).guardianManaged).toBeUndefined();
    expect(TalentSearchRow.parse({ ...row, guardianManaged: true }).guardianManaged).toBe(true);
  });

  it('applicant previews', () => {
    const talent = {
      id: 't1', displayName: 'Nour', primaryPhotoUrl: null, city: '', governorate: 'Cairo',
      ageYears: null, gender: null, categories: [], highlightSkills: [], isMinor: true, verifiedAt: null,
    };
    expect(ApplicationTalentPreview.parse(talent).guardianManaged).toBeUndefined();
    expect(ApplicationTalentPreview.parse({ ...talent, guardianManaged: true }).guardianManaged).toBe(true);
  });

  it('thread counterparties', () => {
    const counterparty = { displayName: 'Nour', avatarUrl: null, role: 'TALENT', verified: false };
    expect(ThreadParticipantPreview.parse(counterparty).guardianName).toBeUndefined();
    expect(
      ThreadParticipantPreview.parse({ ...counterparty, guardianManaged: true, guardianName: 'Mona' })
        .guardianName,
    ).toBe('Mona');
  });
});
