import ar from '../i18n/locales/ar.json';
import en from '../i18n/locales/en.json';
import { GuardianConsentStatusValues, GUARDIAN_CONSENT_KIND, GUARDIAN_CONSENT_VERSION } from '../shared/dto/guardian';

import { accountTypeChoices } from './code-auth';
import { GUARDIAN_SETUP_ROUTE, TALENT_ONBOARDING_ROUTE } from './auth-routes';
import {
  applicantMarks,
  counterpartyGuardianName,
  guardianConsentView,
  isGuardianAccount,
  isGuardianSetupRequired,
  isGuardianUnavailable,
  roleAgeGroupOptions,
  showsGuardianMark,
  talentProfileSetupRoute,
} from './guardian-minors';
import { submitGuardianSetup } from './guardian-setup';
import {
  checkRoleForm,
  makeInitialRoleForm,
  roleCreateBody,
  roleIsForMinors,
  roleUpdateBody,
  type RoleFormState,
} from './role-form';

const t = ((key: string) => key) as never;

const lookup = (dict: unknown, key: string): unknown =>
  key.split('.').reduce<unknown>((node, part) => (node as Record<string, unknown> | undefined)?.[part], dict);

const guardianUser = { role: 'TALENT', guardian: true };
const childProfile = { guardianManaged: true, guardianName: 'Mona Adel', isMinor: true, ageYears: 9 };
const setupBody = {
  guardianName: 'Mona Adel',
  displayName: 'Yassin',
  dob: '2016-05-01T00:00:00.000Z',
  gender: 'MALE' as const,
  governorate: 'Giza' as const,
  consents: [{ kind: GUARDIAN_CONSENT_KIND, version: GUARDIAN_CONSENT_VERSION } as const],
};

const kidRoleForm = (): RoleFormState => ({
  ...makeInitialRoleForm(),
  title: 'Young Omar',
  category: 'ACTOR',
  gender: 'MALE',
  ageMin: '8',
  ageMax: '11',
  ageGroup: 'KID',
  description: 'A curious boy in a family drama.',
});

// The switch is off in production until a safety and legal check. Off, the
// app must behave exactly as it did before guardian-managed minors existed.
describe('with the guardian switch off, nothing new renders or is called', () => {
  const OFF = false;

  it('offers no Parent / guardian choice: the row stays "Coming soon"', () => {
    expect(accountTypeChoices(OFF)).toEqual([
      { type: 'TALENT', available: true },
      { type: 'PRODUCER', available: true },
      { type: 'GUARDIAN', available: false },
    ]);
  });

  it('never routes to guardian setup, even for a session that says guardian', () => {
    expect(isGuardianAccount(guardianUser, OFF)).toBe(false);
    expect(talentProfileSetupRoute(guardianUser, OFF)).toBe(TALENT_ONBOARDING_ROUTE);
  });

  it('never sends guardian setup', async () => {
    const send = jest.fn();
    await expect(submitGuardianSetup({ guardianMinors: OFF, body: setupBody, send })).resolves.toEqual({
      kind: 'unavailable',
    });
    expect(send).not.toHaveBeenCalled();
  });

  it('offers no KID role, and a role saved as KID before goes out as ADULT', () => {
    expect(roleAgeGroupOptions(OFF)).toEqual([]);
    const check = checkRoleForm({ ...kidRoleForm(), ageMin: '20', ageMax: '30' }, t, OFF);
    expect(check.ok && check.patch.ageGroup).toBe('ADULT');
    // The adult floor applies, as before.
    const minors = checkRoleForm(kidRoleForm(), t, OFF);
    expect(minors.ok).toBe(false);
    expect(!minors.ok && minors.errors.ageMin).toBe('projects.role.errors.adultAgeFloor');
  });

  it('saves byte for byte the same role, whatever age group the form holds', () => {
    // A legacy KID row opens in the redesigned builder holding KID; off, it
    // is no role for minors and its create and update bodies are an adult
    // role's, as the builder sent them before.
    const adultAges = { ageMin: '20', ageMax: '30' };
    const kid = checkRoleForm({ ...kidRoleForm(), ...adultAges }, t, OFF);
    const adult = checkRoleForm({ ...kidRoleForm(), ...adultAges, ageGroup: 'ADULT' }, t, OFF);
    const unswitched = checkRoleForm({ ...kidRoleForm(), ...adultAges }, t);
    expect(roleIsForMinors(kidRoleForm(), OFF)).toBe(false);
    expect(kid.ok && adult.ok && unswitched.ok).toBe(true);
    if (!kid.ok || !adult.ok || !unswitched.ok) return;
    for (const build of [roleCreateBody, roleUpdateBody]) {
      const sent = JSON.stringify(build(kid.patch, t));
      expect(sent).toBe(JSON.stringify(build(adult.patch, t)));
      expect(sent).toBe(JSON.stringify(build(unswitched.patch, t)));
    }
  });

  it('draws none of the new marks', () => {
    expect(showsGuardianMark(childProfile, OFF)).toBe(false);
    expect(counterpartyGuardianName(childProfile, OFF)).toBeNull();
    // A minor applicant keeps the "Minor" warning it had before.
    expect(applicantMarks(childProfile, 'KID', OFF)).toEqual({ minorWarning: true, guardianMark: false });
  });
});

describe('with the guardian switch on', () => {
  const ON = true;

  it('opens Parent / guardian', () => {
    expect(accountTypeChoices(ON).find((row) => row.type === 'GUARDIAN')?.available).toBe(true);
  });

  it('sends a guardian account without a profile to guardian setup, everyone else to the wizard', () => {
    expect(talentProfileSetupRoute(guardianUser, ON)).toBe(GUARDIAN_SETUP_ROUTE);
    expect(talentProfileSetupRoute({ role: 'TALENT' }, ON)).toBe(TALENT_ONBOARDING_ROUTE);
    expect(talentProfileSetupRoute({ role: 'TALENT', guardian: false }, ON)).toBe(TALENT_ONBOARDING_ROUTE);
  });

  it('marks a guardian-managed profile, never anyone else', () => {
    expect(showsGuardianMark(childProfile, ON)).toBe(true);
    expect(showsGuardianMark({ guardianManaged: false }, ON)).toBe(false);
    expect(showsGuardianMark({}, ON)).toBe(false);
    expect(showsGuardianMark(null, ON)).toBe(false);
  });

  it('names the guardian on the thread only when the server sends the name', () => {
    expect(counterpartyGuardianName(childProfile, ON)).toBe('Mona Adel');
    expect(counterpartyGuardianName({ guardianManaged: true, guardianName: '  ' }, ON)).toBeNull();
    expect(counterpartyGuardianName({ guardianManaged: true }, ON)).toBeNull();
    expect(counterpartyGuardianName({ guardianName: 'Mona' }, ON)).toBeNull();
  });

  it('marks a guardian-managed applicant calmly instead of the "Minor" warning on a role for minors', () => {
    expect(applicantMarks(childProfile, 'KID', ON)).toEqual({ minorWarning: false, guardianMark: true });
  });

  it('keeps the "Minor" warning beside the mark on an adult role, or a role not known yet', () => {
    expect(applicantMarks(childProfile, 'ADULT', ON)).toEqual({ minorWarning: true, guardianMark: true });
    expect(applicantMarks(childProfile, null, ON)).toEqual({ minorWarning: true, guardianMark: true });
    expect(applicantMarks(childProfile, undefined, ON)).toEqual({ minorWarning: true, guardianMark: true });
  });

  it('keeps the warning for any other minor, and marks no adult', () => {
    expect(applicantMarks({ isMinor: true }, 'KID', ON)).toEqual({ minorWarning: true, guardianMark: false });
    expect(applicantMarks({ isMinor: true }, 'ADULT', ON)).toEqual({ minorWarning: true, guardianMark: false });
    expect(applicantMarks({ isMinor: false, ageYears: 30 }, 'ADULT', ON)).toEqual({
      minorWarning: false,
      guardianMark: false,
    });
  });

  it('offers Adults 18+ and Guardian-managed minors only', () => {
    expect(roleAgeGroupOptions(ON)).toEqual(['ADULT', 'KID']);
  });
});

describe('guardian refusals', () => {
  it('reads 409 GUARDIAN_SETUP_REQUIRED and 403 ACCOUNT_TYPE_UNAVAILABLE by code', () => {
    expect(isGuardianSetupRequired({ status: 409, code: 'GUARDIAN_SETUP_REQUIRED' })).toBe(true);
    expect(isGuardianSetupRequired({ status: 409, code: 'TALENT_PROFILE_EXISTS' })).toBe(false);
    expect(isGuardianSetupRequired(null)).toBe(false);
    expect(isGuardianUnavailable({ status: 403, code: 'ACCOUNT_TYPE_UNAVAILABLE' })).toBe(true);
    expect(isGuardianUnavailable(new Error('offline'))).toBe(false);
  });
});

describe('guardianConsentView', () => {
  it('says nothing without a status', () => {
    expect(guardianConsentView(undefined)).toBeNull();
  });

  it.each(GuardianConsentStatusValues)('%s has its lines in both languages', (status) => {
    const view = guardianConsentView(status);
    expect(view).not.toBeNull();
    for (const key of [view!.titleKey, view!.bodyKey]) {
      expect(typeof lookup(en, key)).toBe('string');
      expect(typeof lookup(ar, key)).toBe('string');
    }
  });

  it('points to ID verification until consent is approved', () => {
    expect(guardianConsentView('APPROVED')?.verify).toBe(false);
    expect(guardianConsentView('PENDING')?.verify).toBe(true);
    expect(guardianConsentView('REJECTED')?.verify).toBe(true);
    expect(guardianConsentView('EXPIRED')?.verify).toBe(true);
  });
});
