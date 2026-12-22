import { Redirect, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';

import { ProfileCheckState } from '@/src/components/ProfileCheckState';
import { SIGNED_OUT_ENTRY_ROUTE } from '@/src/lib/auth-routes';
import { EMPTY_BASICS_DRAFT, type TalentBasicsDraft } from '@/src/lib/onboarding-progress';
import {
  SETUP_DONE_ROUTE,
  talentSetupEntryStep,
  talentSetupPreviousStep,
  talentSetupStepIndex,
  type TalentSetupStep,
} from '@/src/lib/setup-flow';
import { signOutToWelcome } from '@/src/lib/sign-out';
import { talentBasicsReady } from '@/src/lib/talent-setup-form';
import { BasicsStep } from '@/src/screens/talent-wizard/BasicsStep';
import { CategoriesStep } from '@/src/screens/talent-wizard/CategoriesStep';
import { PortfolioStep } from '@/src/screens/talent-wizard/PortfolioStep';
import { getTalentOnboarding, saveTalentOnboarding } from '@/src/store/onboarding';
import { useSession } from '@/src/store/session';

// =============================================================================
// Talent setup (the design's flow): Your talent profile (basics) → What do
// you do? (categories) → Add your portfolio → Account ready (/setup-done).
// The order, the resume rules and the retired routes are
// src/lib/setup-flow.ts; the steps are src/screens/talent-wizard/.
//
// The root gate sends a talent here while the account has no profile, and
// while a setup left after the profile was made is unfinished (its step is
// stored for the account). Skills are added from the profile, and ID
// verification from Settings > Verification: neither is part of sign-up.
// =============================================================================

export default function TalentOnboardingScreen() {
  const session = useSession();
  if (session.status === 'loading') return <ProfileCheckState />;
  if (session.status === 'signed-out') return <Redirect href={SIGNED_OUT_ENTRY_ROUTE as never} />;
  if (!session.pair.user.roleConfirmed || session.pair.user.role !== 'TALENT') return <Redirect href="/" />;
  if (session.profileStatus === 'loading') return <ProfileCheckState />;
  if (session.profileStatus === 'error') return <ProfileCheckState failed />;
  return (
    <TalentSetup
      key={session.pair.user.id}
      userId={session.pair.user.id}
      profileExists={session.profileStatus === 'present'}
    />
  );
}

function TalentSetup({ userId, profileExists }: { userId: string; profileExists: boolean }) {
  const router = useRouter();
  const [basics, setBasics] = useState<TalentBasicsDraft>(
    () => getTalentOnboarding()?.basics ?? EMPTY_BASICS_DRAFT,
  );
  const [requested, setRequested] = useState<TalentSetupStep>(() =>
    talentSetupEntryStep({
      profileExists,
      savedStep: getTalentOnboarding()?.step ?? null,
      basicsReady: talentBasicsReady(getTalentOnboarding()?.basics ?? EMPTY_BASICS_DRAFT),
    }),
  );
  // Stored state never stands in for the profile: until the server confirms
  // one, the portfolio and Account ready are out of reach.
  const step: TalentSetupStep =
    !profileExists && (requested === 'portfolio' || requested === 'done') ? 'categories' : requested;

  // Every step and every typed answer is kept, so a relaunch comes back here.
  useEffect(() => {
    saveTalentOnboarding({ userId, step: talentSetupStepIndex(step), basics });
  }, [step, basics, userId]);

  if (step === 'done') return <Redirect href={SETUP_DONE_ROUTE as never} />;

  const back = () => {
    const previous = talentSetupPreviousStep(step);
    if (previous) setRequested(previous);
  };

  if (step === 'basics') {
    return (
      <BasicsStep
        draft={basics}
        onChange={setBasics}
        onDone={() => setRequested('categories')}
        onSignOut={() => void signOutToWelcome(router)}
      />
    );
  }
  if (step === 'categories') {
    return (
      <CategoriesStep
        basics={basics}
        onBack={back}
        onBasicsIncomplete={() => setRequested('basics')}
        onDone={() => setRequested('portfolio')}
      />
    );
  }
  return <PortfolioStep onDone={() => setRequested('done')} />;
}
