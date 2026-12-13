import {
  CREATE_PROJECT_ROUTE,
  PRODUCER_GROUP_ORDER,
  PRODUCER_ONBOARDING_STEPS,
  PRODUCER_PROJECTS_ROUTE,
  editableProducerGroups,
  producerOnboardingLanding,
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
