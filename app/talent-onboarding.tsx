import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { KeyboardAvoidingView, Platform, Pressable, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ProgressBar, Text } from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { space } from '@/src/design/tokens';
import { BasicsStep } from '@/src/screens/talent-wizard/BasicsStep';
import {
  EMPTY_PHOTO_SLOTS,
  PhotosStep,
  type PhotoSlots,
} from '@/src/screens/talent-wizard/PhotosStep';
import { VerifyChecklistStep } from '@/src/screens/talent-wizard/VerifyChecklistStep';
import { clearFunnel } from '@/src/store/funnel';

// =============================================================================
// Talent onboarding — ON-SET Phase 3 rebuild (funnel step 4/4).
// -----------------------------------------------------------------------------
// Thin 3-step shell: basics → photos → get-verified checklist. The step
// components live in src/screens/talent-wizard/.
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
  const { t, i18n } = useTranslation();
  const theme = useTheme(i18n.language === 'en' ? 'en' : 'ar');
  const router = useRouter();

  const [stepIdx, setStepIdx] = useState(0);
  // Owned here (not in PhotosStep) so uploads survive back-then-forward.
  const [photoSlots, setPhotoSlots] = useState<PhotoSlots>(EMPTY_PHOTO_SLOTS);
  const step: Step = STEPS[stepIdx];

  const goBack = () => {
    if (stepIdx > 0) {
      setStepIdx(stepIdx - 1);
      return;
    }
    // No in-wizard previous step: return to the welcome funnel, keeping
    // the session intact (see header comment).
    router.replace('/welcome');
  };

  // Post-create exit that bypasses the remaining optional steps. The funnel
  // store is spent once the profile exists — clear it here too so a skipped
  // checklist doesn't leave stale pre-auth state behind.
  const skipToTabs = async () => {
    await clearFunnel();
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
          <View style={{ paddingHorizontal: space[5], paddingTop: space[3], gap: space[3] }}>
            <View
              style={{
                flexDirection: 'row',
                justifyContent: 'space-between',
                alignItems: 'center',
              }}
            >
              <Pressable
                onPress={goBack}
                hitSlop={12}
                accessibilityRole="button"
                accessibilityLabel={t('common.back')}
              >
                <Text variant="label" tone="secondary">
                  {t('common.back')}
                </Text>
              </Pressable>
              <Text variant="caption" tone="tertiary">
                {t('wizard.step', { current: stepIdx + 1, total: STEPS.length })}
              </Text>
            </View>
            <ProgressBar value={stepIdx + 1} max={STEPS.length} />
          </View>

          {step === 'basics' ? <BasicsStep onDone={() => setStepIdx(1)} /> : null}
          {step === 'photos' ? (
            <PhotosStep
              slots={photoSlots}
              onSlotsChange={setPhotoSlots}
              onContinue={() => setStepIdx(2)}
              onSkip={() => void skipToTabs()}
            />
          ) : null}
          {step === 'verify' ? <VerifyChecklistStep /> : null}
        </KeyboardAvoidingView>
      </SafeAreaView>
    </View>
  );
}
