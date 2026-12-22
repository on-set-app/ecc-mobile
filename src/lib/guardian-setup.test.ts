import ar from '../i18n/locales/ar.json';
import en from '../i18n/locales/en.json';
import type { TalentPublicView } from '../shared/dto/talent';

import {
  GUARDIAN_SETUP_CODES,
  GUARDIAN_SETUP_KEYS,
  childDobIso,
  guardianSetupBody,
  guardianSetupErrorKeys,
  submitGuardianSetup,
  type GuardianSetupForm,
} from './guardian-setup';

const NOW = new Date('2026-12-22T10:00:00.000Z');

const lookup = (dict: unknown, key: string): unknown =>
  key.split('.').reduce<unknown>((node, part) => (node as Record<string, unknown> | undefined)?.[part], dict);

const filled: GuardianSetupForm = {
  guardianName: 'Mona Adel',
  displayName: 'Yassin',
  dob: '2016-05-01',
  gender: 'MALE',
  governorate: 'Giza',
  consent: true,
};

describe('guardian setup checks', () => {
  it('passes a filled form and builds the contract body with the consent tick', () => {
    expect(guardianSetupErrorKeys(filled, NOW)).toEqual({});
    expect(guardianSetupBody(filled, NOW)).toEqual({
      guardianName: 'Mona Adel',
      displayName: 'Yassin',
      dob: '2016-05-01T00:00:00.000Z',
      gender: 'MALE',
      governorate: 'Giza',
      consents: [{ kind: 'GUARDIAN_CONSENT', version: '2026-12-21' }],
    });
  });

  it('waits for the consent tick before Submit', () => {
    const unticked = { ...filled, consent: false };
    expect(guardianSetupErrorKeys(unticked, NOW)).toEqual({ consent: GUARDIAN_SETUP_KEYS.consent });
    expect(guardianSetupBody(unticked, NOW)).toBeNull();
  });

  it('names every missing answer at once', () => {
    expect(
      guardianSetupErrorKeys(
        { guardianName: ' ', displayName: 'Y', dob: '', gender: null, governorate: null, consent: false },
        NOW,
      ),
    ).toEqual({
      guardianName: GUARDIAN_SETUP_KEYS.guardianName,
      displayName: GUARDIAN_SETUP_KEYS.displayName,
      dob: GUARDIAN_SETUP_KEYS.dob,
      gender: GUARDIAN_SETUP_KEYS.gender,
      governorate: GUARDIAN_SETUP_KEYS.governorate,
      consent: GUARDIAN_SETUP_KEYS.consent,
    });
  });

  it('takes a child under 18 only, never a date in the future', () => {
    expect(guardianSetupErrorKeys({ ...filled, dob: '2008-12-22' }, NOW).dob).toBe(GUARDIAN_SETUP_KEYS.dob);
    expect(guardianSetupErrorKeys({ ...filled, dob: '2008-12-23' }, NOW).dob).toBeUndefined();
    expect(guardianSetupErrorKeys({ ...filled, dob: '2026-12-23' }, NOW).dob).toBe(GUARDIAN_SETUP_KEYS.dob);
  });

  it('counts a name without its invisible characters', () => {
    expect(guardianSetupErrorKeys({ ...filled, guardianName: 'M\u200B\u202E' }, NOW).guardianName).toBe(
      GUARDIAN_SETUP_KEYS.guardianName,
    );
  });

  it('reads only a real calendar day', () => {
    expect(childDobIso('2016-02-30')).toBeNull();
    expect(childDobIso('2016-2-3')).toBeNull();
    expect(childDobIso('2016-02-03')).toBe('2016-02-03T00:00:00.000Z');
  });
});

describe('submitGuardianSetup', () => {
  const body = guardianSetupBody(filled, NOW)!;
  const profile = { id: 't1', guardianManaged: true } as TalentPublicView;

  it('counts 201 and a 200 repeat the same: done', async () => {
    const send = jest.fn().mockResolvedValue(profile);
    await expect(submitGuardianSetup({ guardianMinors: true, body, send })).resolves.toEqual({
      kind: 'done',
      profile,
    });
    await expect(submitGuardianSetup({ guardianMinors: true, body, send })).resolves.toEqual({
      kind: 'done',
      profile,
    });
    expect(send).toHaveBeenCalledWith(body);
  });

  it('reads the switch going off, and a profile already there', async () => {
    const unavailable = jest.fn().mockRejectedValue({ status: 403, code: 'ACCOUNT_TYPE_UNAVAILABLE' });
    await expect(submitGuardianSetup({ guardianMinors: true, body, send: unavailable })).resolves.toEqual({
      kind: 'unavailable',
    });
    const exists = jest.fn().mockRejectedValue({ status: 409, code: 'TALENT_PROFILE_EXISTS' });
    await expect(submitGuardianSetup({ guardianMinors: true, body, send: exists })).resolves.toEqual({
      kind: 'exists',
    });
  });

  it('hands every other refusal to the form', async () => {
    const error = { status: 400, code: 'GUARDIAN_CHILD_AGE_INVALID', params: { field: 'dob' } };
    const send = jest.fn().mockRejectedValue(error);
    await expect(submitGuardianSetup({ guardianMinors: true, body, send })).resolves.toEqual({
      kind: 'refused',
      error,
    });
  });
});

describe('guardian setup refusals', () => {
  it('puts the age and the tick under their fields, the rest above Submit', () => {
    expect(GUARDIAN_SETUP_CODES.GUARDIAN_CHILD_AGE_INVALID).toEqual({ field: 'dob', copyKey: GUARDIAN_SETUP_KEYS.dob });
    expect(GUARDIAN_SETUP_CODES.CONSENT_REQUIRED?.field).toBe('consent');
    expect(GUARDIAN_SETUP_CODES.CONSENT_VERSION_UNKNOWN?.field).toBeUndefined();
    expect(GUARDIAN_SETUP_CODES.GUARDIAN_ACCOUNT_REQUIRED?.field).toBeUndefined();
  });

  it('has every line in English and Arabic', () => {
    for (const key of Object.values(GUARDIAN_SETUP_KEYS)) {
      expect(typeof lookup(en, key)).toBe('string');
      expect(typeof lookup(ar, key)).toBe('string');
    }
  });
});
