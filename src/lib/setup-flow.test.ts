import { TALENT_ONBOARDING_ROUTE } from './auth-routes';
import {
  RETIRED_TALENT_SETUP_REDIRECTS,
  SETUP_DONE_ROUTE,
  TALENT_SETUP_STEPS,
  talentSetupEntryStep,
  talentSetupPreviousStep,
  talentSetupStepIndex,
} from './setup-flow';

describe('the talent setup order', () => {
  it('is basics, categories, portfolio, then Account ready', () => {
    expect(TALENT_SETUP_STEPS).toEqual(['basics', 'categories', 'portfolio', 'done']);
    expect(talentSetupStepIndex('basics')).toBe(0);
    expect(talentSetupStepIndex('done')).toBe(3);
  });

  it('has no skills or verification step', () => {
    expect(TALENT_SETUP_STEPS).not.toContain('skills');
    expect(TALENT_SETUP_STEPS).not.toContain('verify');
  });

  it('ends on Account ready', () => {
    expect(SETUP_DONE_ROUTE).toBe('/setup-done');
  });
});

describe('talentSetupEntryStep', () => {
  it('opens on Basics for a new account', () => {
    expect(talentSetupEntryStep({ profileExists: false, savedStep: null, basicsReady: false })).toBe('basics');
  });

  it('returns to the categories once Basics were filled in and left', () => {
    expect(talentSetupEntryStep({ profileExists: false, savedStep: 1, basicsReady: true })).toBe('categories');
  });

  it('sends an incomplete Basics back to Basics, whatever step was stored', () => {
    expect(talentSetupEntryStep({ profileExists: false, savedStep: 1, basicsReady: false })).toBe('basics');
  });

  it('never trusts a stored later step without a profile', () => {
    expect(talentSetupEntryStep({ profileExists: false, savedStep: 2, basicsReady: true })).toBe('categories');
    expect(talentSetupEntryStep({ profileExists: false, savedStep: 3, basicsReady: true })).toBe('categories');
  });

  it('opens on the portfolio once the profile exists', () => {
    expect(talentSetupEntryStep({ profileExists: true, savedStep: null, basicsReady: false })).toBe('portfolio');
    expect(talentSetupEntryStep({ profileExists: true, savedStep: 2, basicsReady: true })).toBe('portfolio');
  });

  it('resumes an older build\'s Photos or Trust step on the portfolio', () => {
    // Old order: basics 0, photos 1, verify 2.
    expect(talentSetupEntryStep({ profileExists: true, savedStep: 1, basicsReady: false })).toBe('portfolio');
    expect(talentSetupEntryStep({ profileExists: true, savedStep: 2, basicsReady: false })).toBe('portfolio');
  });

  it('goes to Account ready once the portfolio was finished or skipped', () => {
    expect(talentSetupEntryStep({ profileExists: true, savedStep: 3, basicsReady: true })).toBe('done');
  });
});

describe('talentSetupPreviousStep', () => {
  it('goes back from the categories to Basics only', () => {
    expect(talentSetupPreviousStep('categories')).toBe('basics');
    expect(talentSetupPreviousStep('basics')).toBeNull();
    // The profile is saved by then: its answers are edited from the profile.
    expect(talentSetupPreviousStep('portfolio')).toBeNull();
    expect(talentSetupPreviousStep('done')).toBeNull();
  });
});

describe('retired sign-up routes', () => {
  it('redirect the old categories and skills steps into the setup', () => {
    expect(RETIRED_TALENT_SETUP_REDIRECTS).toEqual({
      '/funnel/cats': TALENT_ONBOARDING_ROUTE,
      '/funnel/skills': TALENT_ONBOARDING_ROUTE,
    });
  });
});
