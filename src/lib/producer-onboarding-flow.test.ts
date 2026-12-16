import {
  CREATE_PROJECT_ROUTE,
  PRODUCER_GROUP_ORDER,
  PRODUCER_ONBOARDING_STEPS,
  PRODUCER_PROJECTS_ROUTE,
  editableProducerGroups,
  isCompanyTypeRequiredError,
  isProducerProfileExistsError,
  nextProducerStep,
  previousProducerStep,
  producerCreateMode,
  producerOnboardingEntryStep,
  producerWizardMode,
  settledProducerWizardMode,
  producerWizardSteps,
  producerOnboardingLanding,
  resumesProducerOnboarding,
} from './producer-onboarding-flow';
import { VERIFY_PRODUCER_ROUTE } from './verification-routes';

describe('producer onboarding steps', () => {
  it('group, type, profile, then verification', () => {
    expect(PRODUCER_ONBOARDING_STEPS).toEqual(['group', 'type', 'profile', 'verification']);
  });

  it('shows the type step only when the group has a choice (set 3)', () => {
    expect(producerWizardSteps({ mode: 'current', typeChoice: true })).toEqual([
      'group',
      'type',
      'profile',
      'verification',
    ]);
    expect(producerWizardSteps({ mode: 'current', typeChoice: false })).toEqual([
      'group',
      'profile',
      'verification',
    ]);
  });

  it('a server without the account-type list gets the set-2 wizard', () => {
    expect(producerWizardSteps({ mode: 'legacy', typeChoice: true })).toEqual([
      'group',
      'profile',
      'verification',
    ]);
  });

  it('walks forward and back through the steps it shows', () => {
    const steps = producerWizardSteps({ mode: 'current', typeChoice: false });
    expect(nextProducerStep(steps, 'group')).toBe('profile');
    expect(previousProducerStep(steps, 'profile')).toBe('group');
    expect(previousProducerStep(steps, 'group')).toBeNull();
    expect(nextProducerStep(steps, 'verification')).toBe('verification');
    const withType = producerWizardSteps({ mode: 'current', typeChoice: true });
    expect(nextProducerStep(withType, 'group')).toBe('type');
    expect(previousProducerStep(withType, 'profile')).toBe('type');
  });

  it('goes back to the group from a step no longer shown', () => {
    const steps = producerWizardSteps({ mode: 'current', typeChoice: false });
    expect(previousProducerStep(steps, 'type')).toBe('group');
  });

  it('settles nothing on the group step while support is unknown', () => {
    expect(settledProducerWizardMode('unknown')).toBeNull();
    expect(settledProducerWizardMode('unsupported')).toBe('legacy');
    expect(settledProducerWizardMode('supported')).toBe('current');
  });

  it('the create switches to set 2 on a later 404, and never upgrades a settled set 2', () => {
    expect(producerCreateMode('current', 'unsupported')).toBe('legacy');
    expect(producerCreateMode(null, 'unsupported')).toBe('legacy');
    expect(producerCreateMode(null, 'unknown')).toBe('current');
    expect(producerCreateMode('current', 'supported')).toBe('current');
    expect(producerCreateMode('legacy', 'supported')).toBe('legacy');
  });

  it('recognises a set-2 server asking for companyType', () => {
    const refusal = (path: unknown[]) => ({
      code: 'VALIDATION_FAILED',
      params: { issues: [{ path, message: 'Required' }] },
    });
    expect(isCompanyTypeRequiredError(refusal(['companyType']))).toBe(true);
    expect(isCompanyTypeRequiredError(refusal(['companyName']))).toBe(false);
    expect(isCompanyTypeRequiredError({ code: 'PRODUCER_ACCOUNT_TYPE_INVALID' })).toBe(false);
    expect(isCompanyTypeRequiredError(null)).toBe(false);
  });

  it('falls back to set 2 only on a 404 for the list, never on "not heard yet"', () => {
    expect(producerWizardMode('unsupported')).toBe('legacy');
    expect(producerWizardMode('supported')).toBe('current');
    expect(producerWizardMode('unknown')).toBe('current');
  });

  it('offers the four groups, the independent professional last', () => {
    expect(PRODUCER_GROUP_ORDER).toEqual(['studio', 'brand', 'agency', 'freelance']);
  });
});

describe('producerOnboardingLanding', () => {
  it('"Later" lands on Create project, with the projects tab under it', () => {
    expect(producerOnboardingLanding('later')).toEqual({
      replace: PRODUCER_PROJECTS_ROUTE,
      push: [CREATE_PROJECT_ROUTE],
    });
  });

  it('"Start" opens the verification page over Create project, so Back lands there', () => {
    expect(producerOnboardingLanding('start')).toEqual({
      replace: PRODUCER_PROJECTS_ROUTE,
      push: [CREATE_PROJECT_ROUTE, VERIFY_PRODUCER_ROUTE],
    });
  });
});

describe('editableProducerGroups (profile edit)', () => {
  it('a company can move between the company groups only', () => {
    expect(editableProducerGroups('COMPANY')).toEqual(['studio', 'brand', 'agency']);
  });

  it('an individual stays an independent professional', () => {
    expect(editableProducerGroups('INDIVIDUAL')).toEqual(['freelance']);
  });

  it('an old server that sends no entity type: every group, as before', () => {
    expect(editableProducerGroups(null)).toEqual(['studio', 'brand', 'agency', 'freelance']);
  });
});

describe('resumesProducerOnboarding (the root gate)', () => {
  it('a producer who left on the verification step is sent back to the wizard', () => {
    expect(resumesProducerOnboarding({ role: 'PRODUCER', pending: true })).toBe(true);
  });

  it('a producer who answered Start or Later goes home', () => {
    expect(resumesProducerOnboarding({ role: 'PRODUCER', pending: false })).toBe(false);
  });

  it.each([['TALENT'], ['ADMIN']] as const)('never a %s, whatever is stored', (role) => {
    expect(resumesProducerOnboarding({ role, pending: true })).toBe(false);
  });
});

describe('producerOnboardingEntryStep', () => {
  it('a new producer starts at the group', () => {
    expect(producerOnboardingEntryStep({ profilePresent: false, pending: false })).toBe('group');
  });

  it('the profile exists and the last step was never answered: the verification step', () => {
    expect(producerOnboardingEntryStep({ profilePresent: true, pending: true })).toBe('verification');
  });

  it('the marker alone can never stand in for a profile', () => {
    expect(producerOnboardingEntryStep({ profilePresent: false, pending: true })).toBe('group');
  });

  it('a profile with nothing pending starts at the group (the create answers "exists")', () => {
    expect(producerOnboardingEntryStep({ profilePresent: true, pending: false })).toBe('group');
  });
});

describe('isProducerProfileExistsError', () => {
  it('reads the code of a retried create', () => {
    expect(isProducerProfileExistsError({ code: 'PRODUCER_PROFILE_EXISTS' })).toBe(true);
  });

  it.each([[{ code: 'VALIDATION_FAILED' }], [{}], [null], [undefined], ['PRODUCER_PROFILE_EXISTS'], [new Error('x')]])(
    'is false for %j',
    (err) => {
      expect(isProducerProfileExistsError(err)).toBe(false);
    },
  );
});
