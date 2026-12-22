import { TALENT_ONBOARDING_ROUTE } from './auth-routes';

// =============================================================================
// Account setup after Choose your account (the design's setup flows).
// -----------------------------------------------------------------------------
// Talent:   basics → categories → portfolio → Account ready.
//           The profile is created when the categories step is left: the
//           server needs a category, and the portfolio's uploads need the
//           profile. Skills and ID verification are not part of sign-up any
//           more; they live in the profile and in Settings > Verification.
// Producer: one form (the producer's details and the company's) → Account
//           ready. Verification is offered later (Settings > Verification,
//           the Projects banner, and every refusal that needs it).
//
// Everything here is pure, so the order, the resume rules and the retired
// routes are tested without a render.
// =============================================================================

/** The talent's setup steps, in order. `done` is Account ready. */
export const TALENT_SETUP_STEPS = ['basics', 'categories', 'portfolio', 'done'] as const;
export type TalentSetupStep = (typeof TALENT_SETUP_STEPS)[number];

/** The index stored with the talent's draft (src/store/onboarding). */
export function talentSetupStepIndex(step: TalentSetupStep): number {
  return TALENT_SETUP_STEPS.indexOf(step);
}

/** Account ready: the last screen of every setup flow. */
export const SETUP_DONE_ROUTE = '/setup-done';

/**
 * The step the talent's setup opens on. Stored progress never stands in for
 * a profile the server has not confirmed:
 *   - no profile: Basics, or Categories once Basics was filled in and left;
 *   - a profile: the portfolio, or Account ready once the portfolio was
 *     finished or skipped. A draft from an older build (its Photos or Trust
 *     step) resumes on the portfolio.
 */
export function talentSetupEntryStep(input: {
  profileExists: boolean;
  savedStep: number | null;
  basicsReady: boolean;
}): TalentSetupStep {
  const saved = input.savedStep ?? 0;
  if (input.profileExists) {
    return saved >= talentSetupStepIndex('done') ? 'done' : 'portfolio';
  }
  return saved >= talentSetupStepIndex('categories') && input.basicsReady ? 'categories' : 'basics';
}

/** The step Back goes to, or null where there is none. */
export function talentSetupPreviousStep(step: TalentSetupStep): TalentSetupStep | null {
  // Once the profile exists (portfolio, done) its answers are edited from the
  // profile, so Back stops at categories.
  return step === 'categories' ? 'basics' : null;
}

/**
 * Routes of the old talent sign-up, kept as redirects so a stored link or a
 * flow left half-way in an older build lands on the setup, which opens on
 * the right step by itself (talentSetupEntryStep).
 */
export const RETIRED_TALENT_SETUP_REDIRECTS = {
  /** "What do you do?", before Basics until this build. */
  '/funnel/cats': TALENT_ONBOARDING_ROUTE,
  /** The skills accordion; skills are edited from the profile now. */
  '/funnel/skills': TALENT_ONBOARDING_ROUTE,
} as const satisfies Record<string, string>;
