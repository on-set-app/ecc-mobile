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
import { initialTalentOnboardingStep } from '@/src/lib/onboarding-progress';
import FunnelHeader from '@/src/components/FunnelHeader';
import { useTheme } from '@/src/design/theme';
import { BasicsStep } from '@/src/screens/talent-wizard/BasicsStep';
import {
  EMPTY_PHOTO_SLOTS,
  PhotosStep,
  type PhotoSlots,
} from '@/src/screens/talent-wizard/PhotosStep';
import { VerifyChecklistStep } from '@/src/screens/talent-wizard/VerifyChecklistStep';
import { clearFunnel } from '@/src/store/funnel';
import { useSession } from '@/src/store/session';
import {
  clearTalentOnboarding,
  getTalentOnboarding,
  saveTalentOnboarding,
} from '@/src/store/onboarding';

// =============================================================================
// Talent onboarding — ON-SET Phase 3 rebuild (funnel step 4/4).
// -----------------------------------------------------------------------------
// Thin 3-step shell: basics → photos → get-verified checklist (pilot A-09 to
// A-12; the phone of A-10 lives in Basics). The step components live in
// src/screens/talent-wizard/.
//
// SEQUENCING PIN: the profile is CREATED at the end of BasicsStep (its
// Continue press) — media register resolves talentId from the authed user
// and requires an existing profile. Photos + checklist run post-create and
// are individually skippable straight to tabs.
//
// Back at step 1 exits to /welcome WITHOUT clearing the session — an
// intentional change from the old sign-out-on-back (plan §6.9): a signed-in
// user should never be logged out by a back swipe.
// =============================================================================

const STEPS = ['basics', 'photos', 'verify'] as const;
type Step = (typeof STEPS)[number];

export default function TalentOnboardingScreen() {
  const session = useSession();
  if (session.status === 'loading') return <ProfileCheckState />;
  if (session.status === 'signed-out') return <Redirect href="/welcome" />;
  if (!session.pair.user.roleConfirmed || session.pair.user.role !== 'TALENT') return <Redirect href="/" />;
  if (session.profileStatus === 'loading') return <ProfileCheckState />;
  if (session.profileStatus === 'error') return <ProfileCheckState failed />;
  return <TalentWizard key={session.pair.user.id} userId={session.pair.user.id} profileExists={session.profileStatus === 'present'} />;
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
    // No in-wizard previous step: return to the welcome funnel, keeping
    // the session intact (see header comment). Leaving from the first step
    // is leaving, so the saved progress goes with it.
    clearTalentOnboarding();
    router.replace('/welcome');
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
      <SafeAreaView style={{ flex: 1 }}>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={{ flex: 1 }}
        >
          {/* Wizard chrome (pilot A-09…A-12): Cancel on the first step —
              it leaves the wizard — and Back after it; never both. One
              labelled step bar; no "Step n of 3" caption. */}
          <FunnelHeader
            onCancel={stepIdx === 0 ? goBack : undefined}
            onBack={stepIdx > 0 ? goBack : undefined}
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
