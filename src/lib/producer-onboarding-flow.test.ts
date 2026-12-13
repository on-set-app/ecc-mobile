import {
  CREATE_PROJECT_ROUTE,
  PRODUCER_GROUP_ORDER,
  PRODUCER_ONBOARDING_STEPS,
  PRODUCER_PROJECTS_ROUTE,
  editableProducerGroups,
  isProducerProfileExistsError,
  producerOnboardingEntryStep,
  producerOnboardingLanding,
  resumesProducerOnboarding,
} from './producer-onboarding-flow';
import { VERIFY_PRODUCER_ROUTE } from './verification-routes';

describe('producer onboarding steps', () => {
  it('group, profile, then verification', () => {
    expect(PRODUCER_ONBOARDING_STEPS).toEqual(['group', 'profile', 'verification']);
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
