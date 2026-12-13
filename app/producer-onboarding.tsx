import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import FunnelHeader from '@/src/components/FunnelHeader';
import { Button, Stack, useToast } from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { space } from '@/src/design/tokens';
import { ApiError } from '@/src/lib/api';
import { setPhone } from '@/src/lib/auth-client';
import { AUTH_ERROR_CODES, isAuthError } from '@/src/lib/auth-error-codes';
import { phoneInputToE164 } from '@/src/lib/phone-input';
import { createProducerProfile } from '@/src/lib/producer-client';
import {
  PRODUCER_ONBOARDING_STEPS,
  producerOnboardingLanding,
  type ProducerOnboardingChoice,
  type ProducerOnboardingStep,
} from '@/src/lib/producer-onboarding-flow';
import { producerEntityType } from '@/src/lib/producer-verification';
import { signOutToWelcome } from '@/src/lib/sign-out';
import { formatZodIssues } from '@/src/lib/zod-i18n';
import {
  INITIAL_PRODUCER_FORM,
  PROFILE_ERROR_FOR_KEY,
  type PatchProducerForm,
  type ProducerOnboardingForm,
  type ProducerProfileErrors,
} from '@/src/screens/producer-onboarding/form';
import {
  GroupStep,
  ProfileStep,
  VerificationStep,
} from '@/src/screens/producer-onboarding/ProducerOnboardingSteps';
import { CreateProducerProfileInput } from '@/src/shared/dto/producer';
import type { ProducerEntityType } from '@/src/shared/enums';
import { markProfilePresent } from '@/src/store/session';

// =============================================================================
// Producer sign-up (round 4 set 2, PLAN decision 4): group → profile →
// verification. The order and where the wizard ends are
// src/lib/producer-onboarding-flow; the steps are
// src/screens/producer-onboarding.
//
// The profile is created when the profile step is finished, not at the end:
// a verification can only be filed by an account that has a profile. So the
// verification step has no Back — the answers behind it are saved, and are
// edited from Edit profile. It ends on Create project either way.
//
// `entityType` is not sent: the server derives it from the group, and the
// step reads it back from the profile it returns.
// =============================================================================

const STEPS = PRODUCER_ONBOARDING_STEPS;

export default function ProducerOnboardingScreen() {
  const { t, i18n } = useTranslation();
  const theme = useTheme(i18n.language === 'en' ? 'en' : 'ar');
  const router = useRouter();

  const [stepIdx, setStepIdx] = useState(0);
  const [form, setForm] = useState<ProducerOnboardingForm>(INITIAL_PRODUCER_FORM);
  const [submitting, setSubmitting] = useState(false);
  const [errors, setErrors] = useState<ProducerProfileErrors>({});
  // Set once the profile exists: what the verification step lists.
  const [entityType, setEntityType] = useState<ProducerEntityType | null>(null);
  const toast = useToast();

  const step: ProducerOnboardingStep = STEPS[stepIdx];

  const patch: PatchProducerForm = (key, value) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    const field = PROFILE_ERROR_FOR_KEY[key];
    if (field) setErrors((prev) => (prev[field] ? { ...prev, [field]: undefined } : prev));
  };

  /**
   * Every problem on the profile step, keyed by the field it belongs to —
   * shown under that field, all at once (A-14: errors under the field, not
   * toasts). The group step needs no message: Continue is disabled until a
   * group is picked.
   */
  const validateProfile = (): ProducerProfileErrors => {
    const next: ProducerProfileErrors = {};
    if (form.companyName.trim().length < 2) next.companyName = t('producerWizard.errors.companyName');
    if (!form.governorate || !form.city) next.location = t('producerWizard.errors.location');
    if (phoneInputToE164(form.phone) === null) next.phone = t('validation.phone.invalidFormat');
    if (form.website.trim().length > 0) {
      try {
        new URL(form.website.trim());
      } catch {
        next.website = t('producerWizard.errors.website');
      }
    }
    return next;
  };

  // Round 4 set 2: the account and its role exist before this wizard opens
  // and there is no account-type chooser behind it any more, so the first
  // step's way out is an explicit "Sign out" (as on /role), never a
  // back-swipe.
  const onSignOut = () => void signOutToWelcome(router);

  /** Leave the wizard: Create project, with the verification page over it for "Start". */
  const finish = (choice: ProducerOnboardingChoice) => {
    const landing = producerOnboardingLanding(choice);
    router.replace(landing.replace as never);
    for (const route of landing.push) router.push(route as never);
  };

  const createProfile = async () => {
    if (submitting) return;
    const found = validateProfile();
    setErrors(found);
    if (Object.keys(found).length > 0) return;

    const website = form.website.trim();
    const parsed = CreateProducerProfileInput.safeParse({
      companyName: form.companyName.trim(),
      companyType: form.companyType!,
      governorate: form.governorate!,
      city: form.city!,
      website: website.length > 0 ? website : undefined,
    });
    if (!parsed.success) {
      toast.showErrors(formatZodIssues(parsed.error.issues, t));
      return;
    }
    setSubmitting(true);
    try {
      // Before the profile: a taken number must be fixable on this step.
      try {
        await setPhone({ phone: phoneInputToE164(form.phone)! });
      } catch (err) {
        const message = isAuthError(err, AUTH_ERROR_CODES.PhoneInUse)
          ? t('auth.phoneInUse')
          : t('auth.phoneSaveFailed');
        setErrors({ phone: message });
        return;
      }
      const profile = await createProducerProfile(parsed.data);
      markProfilePresent();
      setEntityType(producerEntityType(profile));
      setStepIdx(STEPS.indexOf('verification'));
    } catch (err) {
      if (err instanceof ApiError && err.code === 'PRODUCER_PROFILE_EXISTS') {
        // Returning user with profile somehow ended up here. Mark present
        // and route home — the form they're staring at would 409 on every
        // submit otherwise.
        markProfilePresent();
        router.replace('/(tabs)');
        return;
      }
      toast.showServerError(
        err instanceof ApiError ? err.message : t('producerWizard.errors.submit'),
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <SafeAreaView style={{ flex: 1 }}>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={{ flex: 1 }}
        >
          {/* Wizard chrome: Sign out on the first step (nothing is behind
              it), Back on the second, neither on the third (the profile is
              saved); one labelled step bar. */}
          <FunnelHeader
            onSignOut={step === 'group' ? onSignOut : undefined}
            onBack={step === 'profile' ? () => setStepIdx(STEPS.indexOf('group')) : undefined}
            steps={{
              label: t('producerWizard.steps.label'),
              value: stepIdx,
              items: [
                t('producerWizard.steps.type'),
                t('producerWizard.steps.about'),
                t('producerWizard.steps.verify'),
              ],
            }}
          />

          <ScrollView
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{
              flexGrow: 1,
              paddingHorizontal: space[4],
              paddingTop: space[5],
              paddingBottom: space[6],
            }}
          >
            {step === 'group' ? <GroupStep form={form} patch={patch} /> : null}
            {step === 'profile' ? <ProfileStep form={form} patch={patch} errors={errors} /> : null}
            {step === 'verification' && entityType ? <VerificationStep entityType={entityType} /> : null}
          </ScrollView>

          <Stack gap={2} style={{ paddingHorizontal: space[4], paddingBottom: space[4], paddingTop: space[3] }}>
            {step === 'group' ? (
              <Button
                label={t('common.continue')}
                variant="primary"
                size="lg"
                fullWidth
                disabled={!form.companyType}
                onPress={() => setStepIdx(STEPS.indexOf('profile'))}
              />
            ) : null}
            {step === 'profile' ? (
              <Button
                label={t('producerWizard.review.submit')}
                variant="primary"
                size="lg"
                fullWidth
                loading={submitting}
                onPress={() => void createProfile()}
              />
            ) : null}
            {step === 'verification' ? (
              <>
                <Button
                  label={t('producerWizard.verification.start')}
                  variant="primary"
                  size="lg"
                  fullWidth
                  onPress={() => finish('start')}
                />
                <Button
                  label={t('producerWizard.verification.later')}
                  variant="ghost"
                  size="lg"
                  fullWidth
                  onPress={() => finish('later')}
                />
              </>
            ) : null}
          </Stack>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </View>
  );
}
