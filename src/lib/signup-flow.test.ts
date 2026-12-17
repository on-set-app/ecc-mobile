import { Roles } from '../shared/enums';

import { TALENT_FUNNEL_ROUTES } from './auth-routes';
import {
  accountChoiceFromRole,
  roleFromAccountChoice,
  talentOnboardingEntryRoute,
  talentSignupStepIndex,
} from './signup-flow';

describe('account choice and role', () => {
  it('maps both ways', () => {
    expect(roleFromAccountChoice('adult')).toBe(Roles.TALENT);
    expect(roleFromAccountChoice('agent')).toBe(Roles.PRODUCER);
    expect(accountChoiceFromRole(Roles.TALENT)).toBe('adult');
    expect(accountChoiceFromRole(Roles.PRODUCER)).toBe('agent');
  });
});

describe('talent onboarding entry', () => {
  it('sends a new talent through categories first', () => {
    expect(talentOnboardingEntryRoute({ profileExists: false, categoryCount: 0 })).toBe(
      TALENT_FUNNEL_ROUTES.Cats,
    );
  });

  it('lets the wizard open once categories are picked, or a profile exists', () => {
    expect(talentOnboardingEntryRoute({ profileExists: false, categoryCount: 2 })).toBeNull();
    expect(talentOnboardingEntryRoute({ profileExists: true, categoryCount: 0 })).toBeNull();
  });

  it('orders the step bar: account, what you do, skills, profile', () => {
    expect(
      (['account', 'cats', 'skills', 'profile'] as const).map((key) => talentSignupStepIndex(key)),
    ).toEqual([0, 1, 2, 3]);
  });
});
