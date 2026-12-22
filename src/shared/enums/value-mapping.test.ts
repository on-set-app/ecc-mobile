import {
  AvailabilityStatusInputValues,
  AvailabilityStatusValues,
  BodyBuildValues,
  EyeColorValues,
  GenderIdentityValues,
  GenderValues,
  HairColorValues,
  MediaKindValues,
  ProfileVisibilityInputValues,
  ProfileVisibilityValues,
  StoredGenderValues,
  TravelReadinessInputValues,
  TravelReadinessValues,
} from './index';
import {
  coerceProfileVisibility,
  coerceTravelReadiness,
  effectiveAvailability,
  genderIdentityOf,
  genderOf,
  legacyAvailability,
  legacyProfileVisibility,
  legacyTravelReadiness,
  shiftCalendarDay,
  viewGenderIdentity,
} from './value-mapping';

// UX phase B3a (ecc-backend PR #58): the new lists, and how every old value
// reads — the contract's "Old → new mapping" table, row by row.

const TODAY = '2026-12-21';

describe('the value lists', () => {
  test('list the values in picker order and keep the old values apart', () => {
    expect(GenderValues).toEqual(['MALE', 'FEMALE', 'OTHER']);
    expect(GenderIdentityValues).toEqual(['FEMALE', 'MALE', 'NON_BINARY', 'PREFER_NOT_TO_SAY']);
    expect([...StoredGenderValues].sort()).toEqual(
      [...new Set([...GenderValues, ...GenderIdentityValues])].sort(),
    );
    expect(AvailabilityStatusValues).toEqual(['OPEN', 'LIMITED', 'NOT_AVAILABLE']);
    expect(AvailabilityStatusInputValues).toEqual(['OPEN', 'LIMITED', 'NOT_AVAILABLE', 'BUSY', 'NOT_LOOKING']);
    expect(TravelReadinessValues).toEqual(['ALL_EGYPT', 'OWN_GOVERNORATE', 'SELECTED_GOVERNORATES']);
    expect(TravelReadinessInputValues).toContain('INTERNATIONAL');
    expect(ProfileVisibilityValues).toEqual(['PUBLIC', 'VERIFIED_PRODUCERS', 'HIDDEN']);
    expect(ProfileVisibilityInputValues).toContain('APPLICATIONS_ONLY');
    expect(EyeColorValues).toEqual(['BROWN', 'HAZEL', 'GREEN', 'BLUE', 'GREY', 'BLACK']);
    expect(HairColorValues).toEqual(['BLACK', 'DARK_BROWN', 'BROWN', 'BLONDE', 'RED', 'GREY', 'BALD']);
    expect(BodyBuildValues).toEqual(['SLIM', 'AVERAGE', 'ATHLETIC', 'BROAD']);
    expect(MediaKindValues).toEqual(['IMAGE', 'VIDEO', 'AUDIO']);
  });
});

describe('gender', () => {
  test('OTHER reads as prefer not to say; the finer answers read OTHER on the gender key', () => {
    expect(genderIdentityOf('OTHER')).toBe('PREFER_NOT_TO_SAY');
    expect(genderIdentityOf('MALE')).toBe('MALE');
    expect(genderIdentityOf('NON_BINARY')).toBe('NON_BINARY');
    expect(genderIdentityOf('SOMETHING_NEW')).toBeNull();
    expect(genderIdentityOf(undefined)).toBeNull();
    expect(genderOf('NON_BINARY')).toBe('OTHER');
    expect(genderOf('PREFER_NOT_TO_SAY')).toBe('OTHER');
    expect(genderOf('FEMALE')).toBe('FEMALE');
  });

  test('a profile reads genderIdentity first, then gender', () => {
    expect(viewGenderIdentity({ gender: 'OTHER', genderIdentity: 'NON_BINARY' })).toBe('NON_BINARY');
    expect(viewGenderIdentity({ gender: 'OTHER' })).toBe('PREFER_NOT_TO_SAY');
    expect(viewGenderIdentity({ gender: 'FEMALE', genderIdentity: null })).toBe('FEMALE');
    expect(viewGenderIdentity({})).toBeNull();
  });
});

describe('visibility and travel', () => {
  test('old values read as their closest new value', () => {
    expect(coerceProfileVisibility('APPLICATIONS_ONLY')).toBe('HIDDEN');
    expect(coerceProfileVisibility('VERIFIED_PRODUCERS')).toBe('VERIFIED_PRODUCERS');
    expect(coerceProfileVisibility('PUBLIC')).toBe('PUBLIC');
    expect(coerceProfileVisibility('FRIENDS')).toBeNull();
    expect(coerceTravelReadiness('INTERNATIONAL')).toBe('ALL_EGYPT');
    expect(coerceTravelReadiness('SELECTED_GOVERNORATES')).toBe('SELECTED_GOVERNORATES');
    expect(coerceTravelReadiness(null)).toBeNull();
  });

  test('a server before B3a gets the old value with the same meaning, or nothing', () => {
    expect(legacyProfileVisibility('HIDDEN')).toBe('APPLICATIONS_ONLY');
    expect(legacyProfileVisibility('PUBLIC')).toBe('PUBLIC');
    expect(legacyProfileVisibility('VERIFIED_PRODUCERS')).toBeNull();
    expect(legacyTravelReadiness('ALL_EGYPT')).toBe('ALL_EGYPT');
    expect(legacyTravelReadiness('SELECTED_GOVERNORATES')).toBeNull();
  });
});

describe('availability', () => {
  test('busy through a day today or later is not available from the next day', () => {
    expect(effectiveAvailability({ availabilityStatus: 'BUSY', busyUntil: TODAY }, TODAY)).toEqual({
      status: 'NOT_AVAILABLE',
      availableFrom: '2026-12-22',
    });
    expect(effectiveAvailability({ availabilityStatus: 'BUSY', busyUntil: '2026-12-31' }, TODAY)).toEqual({
      status: 'NOT_AVAILABLE',
      availableFrom: '2027-01-01',
    });
  });

  test('busy through a past day, or with no day, is open', () => {
    expect(effectiveAvailability({ availabilityStatus: 'BUSY', busyUntil: '2026-12-20' }, TODAY)).toEqual({
      status: 'OPEN',
      availableFrom: null,
    });
    expect(effectiveAvailability({ availabilityStatus: 'BUSY', busyUntil: null }, TODAY)?.status).toBe('OPEN');
  });

  test('not looking is not available with no date invented', () => {
    expect(effectiveAvailability({ availabilityStatus: 'NOT_LOOKING' }, TODAY)).toEqual({
      status: 'NOT_AVAILABLE',
      availableFrom: null,
    });
  });

  test('new values pass through until their date comes', () => {
    expect(effectiveAvailability({ availabilityStatus: 'LIMITED', availableFrom: '2027-01-05' }, TODAY)).toEqual({
      status: 'LIMITED',
      availableFrom: '2027-01-05',
    });
    expect(effectiveAvailability({ availabilityStatus: 'NOT_AVAILABLE', availableFrom: TODAY }, TODAY)).toEqual({
      status: 'OPEN',
      availableFrom: null,
    });
    expect(effectiveAvailability({ availabilityStatus: 'LIMITED' }, TODAY)).toEqual({
      status: 'LIMITED',
      availableFrom: null,
    });
  });

  test('absent or unknown is unknown', () => {
    expect(effectiveAvailability({}, TODAY)).toBeNull();
    expect(effectiveAvailability({ availabilityStatus: 'ON_HOLD' }, TODAY)).toBeNull();
  });

  test('writing to a server before B3a inverts the busy mapping exactly', () => {
    expect(legacyAvailability({ status: 'NOT_AVAILABLE', availableFrom: '2027-01-01' })).toEqual({
      availabilityStatus: 'BUSY',
      busyUntil: '2026-12-31',
    });
    expect(legacyAvailability({ status: 'NOT_AVAILABLE', availableFrom: null })).toEqual({
      availabilityStatus: 'NOT_LOOKING',
    });
    expect(legacyAvailability({ status: 'OPEN', availableFrom: null })).toEqual({ availabilityStatus: 'OPEN' });
    expect(legacyAvailability({ status: 'LIMITED', availableFrom: null })).toBeNull();
    // Round trip: what was written reads back as what was chosen.
    const busy = legacyAvailability({ status: 'NOT_AVAILABLE', availableFrom: '2027-03-01' });
    expect(effectiveAvailability({ ...busy }, TODAY)).toEqual({ status: 'NOT_AVAILABLE', availableFrom: '2027-03-01' });
  });

  test('day shifts cross months and years', () => {
    expect(shiftCalendarDay('2026-12-31', 1)).toBe('2027-01-01');
    expect(shiftCalendarDay('2027-03-01', -1)).toBe('2027-02-28');
  });
});
