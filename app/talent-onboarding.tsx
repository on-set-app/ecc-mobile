import { Redirect, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  KeyboardAvoidingView,
  Platform,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ProfileCheckState } from '@/src/components/ProfileCheckState';
import { SIGNED_OUT_ENTRY_ROUTE, TALENT_FUNNEL_ROUTES } from '@/src/lib/auth-routes';
import { initialTalentOnboardingStep } from '@/src/lib/onboarding-progress';
import { talentOnboardingEntryRoute } from '@/src/lib/signup-flow';
import FunnelHeader from '@/src/components/FunnelHeader';
import { SCREEN_EDGES_ABOVE_BOTTOM_BAR } from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { BasicsStep } from '@/src/screens/talent-wizard/BasicsStep';
import {
  EMPTY_PHOTO_SLOTS,
  PhotosStep,
  type PhotoSlots,
} from '@/src/screens/talent-wizard/PhotosStep';
import { VerifyChecklistStep } from '@/src/screens/talent-wizard/VerifyChecklistStep';
import { clearFunnel, getFunnel } from '@/src/store/funnel';
import { useSession } from '@/src/store/session';
import {
  clearTalentOnboarding,
  getTalentOnboarding,
  saveTalentOnboarding,
} from '@/src/store/onboarding';

// =============================================================================
// Talent onboarding — ON-SET Phase 3 rebuild (sign-up step 4/4).
// -----------------------------------------------------------------------------
// Round 4 set 2 (email-first sign-up): the account now exists before the
// talent picks categories and skills, so this route is where the root gate
// sends a new talent first. With no profile and no category picked yet it
// hands over to /funnel/cats (→ skills → back here); the profile cannot be
// created without a category.
//
// Thin 3-step shell: basics → photos → get-verified checklist (pilot A-09 to
// A-12; the phone of A-10 lives in Basics). The step components live in
// src/screens/talent-wizard/.
//
// SEQUENCING PIN: the profile is CREATED at the end of BasicsStep (its
// Continue press) — media register resolves talentId from the authed user
// and requires an existing profile. Photos + checklist run post-create and
// are individually skippable straight to tabs.
//
// Back at step 1 returns to the skills step (the one before it in the
// sign-up bar), keeping the session: a signed-in user is never logged out
// by a back swipe (plan §6.9).
// =============================================================================

const STEPS = ['basics', 'photos', 'verify'] as const;
type Step = (typeof STEPS)[number];

export default function TalentOnboardingScreen() {
  const session = useSession();
  if (session.status === 'loading') return <ProfileCheckState />;
  if (session.status === 'signed-out') return <Redirect href={SIGNED_OUT_ENTRY_ROUTE as never} />;
  if (!session.pair.user.roleConfirmed || session.pair.user.role !== 'TALENT') return <Redirect href="/" />;
  if (session.profileStatus === 'loading') return <ProfileCheckState />;
  if (session.profileStatus === 'error') return <ProfileCheckState failed />;
  return (
    <CategoriesGate
      key={session.pair.user.id}
      userId={session.pair.user.id}
      profileExists={session.profileStatus === 'present'}
    />
  );
}

/**
 * Categories first: a talent with no profile and no category in the sign-up
 * draft goes to the picker before the wizard opens, instead of filling Basics
 * and being sent back at Continue.
 */
function CategoriesGate({ userId, profileExists }: { userId: string; profileExists: boolean }) {
  // `undefined` while the draft is read; a profile needs no read at all.
  const [categoryCount, setCategoryCount] = useState<number | undefined>(
    profileExists ? 0 : undefined,
  );
  useEffect(() => {
    if (profileExists) return;
    let cancelled = false;
    void getFunnel().then((draft) => {
      if (!cancelled) setCategoryCount(draft.categories.length);
    });
    return () => {
      cancelled = true;
    };
  }, [profileExists]);

  if (categoryCount === undefined) return <ProfileCheckState />;
  const detour = talentOnboardingEntryRoute({ profileExists, categoryCount });
  if (detour) return <Redirect href={detour} />;
  return <TalentWizard userId={userId} profileExists={profileExists} />;
}

function TalentWizard({ userId, profileExists }: { userId: string; profileExists: boolean }) {
  const { t, i18n } = useTranslation();
  const theme = useTheme(i18n.language === 'en' ? 'en' : 'ar');
  const router = useRouter();

  const [requestedStep, setStepIdx] = useState(() =>
    initialTalentOnboardingStep(profileExists, getTalentOnboarding()),
  );
  // Even a stale Photos/Verify draft cannot bypass required profile creation.
  const stepIdx = profileExists ? requestedStep : 0;

  // Persist every step change, so a refresh on Photos comes back to Photos
  // instead of to Home with the rest of onboarding silently skipped.
  useEffect(() => {
    saveTalentOnboarding({ userId, step: stepIdx });
  }, [stepIdx, userId]);
  // Owned here (not in PhotosStep) so uploads survive back-then-forward.
  const [photoSlots, setPhotoSlots] = useState<PhotoSlots>(EMPTY_PHOTO_SLOTS);
  const step: Step = STEPS[stepIdx];

  const goBack = () => {
    if (stepIdx > 0) {
      setStepIdx(stepIdx - 1);
      return;
    }
    // No in-wizard previous step: back to the skills step, keeping the
    // session intact (see header comment). The Basics draft stays, so
    // coming forward again restores what was typed.
    router.replace(TALENT_FUNNEL_ROUTES.Skills);
  };

  // Post-create exit that bypasses the remaining optional steps. The funnel
  // store is spent once the profile exists — clear it here too so a skipped
  // checklist doesn't leave stale pre-auth state behind.
  const skipToTabs = async () => {
    await clearFunnel();
    // Nothing left to resume — without this, `app/index.tsx` would keep
    // pulling the user back into the wizard they just chose to leave.
    clearTalentOnboarding();
    // Home, not Me: Phase 8 made the Hub the talent's landing screen, and a
    // new profile is exactly the case its empty states were designed for.
    router.replace('/(tabs)/hub');
  };

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <SafeAreaView edges={SCREEN_EDGES_ABOVE_BOTTOM_BAR} style={{ flex: 1 }}>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={{ flex: 1 }}
        >
          {/* Wizard chrome (pilot A-09…A-12): Back on every step — from
              the first it returns to the skills step. One labelled step
              bar; no "Step n of 3" caption. */}
          <FunnelHeader
            onBack={goBack}
            steps={{
              label: t('wizard.stepsLabel'),
              value: stepIdx,
              items: [
                t('wizard.stepLabels.basics'),
                t('wizard.stepLabels.photos'),
                t('wizard.stepLabels.trust'),
              ],
            }}
          />

          {step === 'basics' ? <BasicsStep onDone={() => setStepIdx(1)} /> : null}
          {step === 'photos' ? (
            <PhotosStep
              slots={photoSlots}
              onSlotsChange={setPhotoSlots}
              onContinue={() => setStepIdx(2)}
              onSkip={() => void skipToTabs()}
            />
          ) : null}
          {step === 'verify' ? <VerifyChecklistStep onDone={clearTalentOnboarding} /> : null}
        </KeyboardAvoidingView>
      </SafeAreaView>
    </View>
  );
}
