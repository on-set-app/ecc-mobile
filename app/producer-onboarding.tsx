import { useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import FunnelHeader from '@/src/components/FunnelHeader';
import { Button, Stack, Text, useToast } from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { space } from '@/src/design/tokens';
import { ApiError } from '@/src/lib/api';
import { setPhone } from '@/src/lib/auth-client';
import { AUTH_ERROR_CODES, isAuthError } from '@/src/lib/auth-error-codes';
import { phoneInputToE164 } from '@/src/lib/phone-input';
import { createProducerProfile, getOwnProducerProfile } from '@/src/lib/producer-client';
import {
  PRODUCER_ONBOARDING_STEPS,
  isProducerProfileExistsError,
  producerOnboardingEntryStep,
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
import {
  clearProducerOnboarding,
  isProducerOnboardingPending,
  markProducerOnboardingPending,
} from '@/src/store/producer-onboarding';
import { markProfilePresent, useSession } from '@/src/store/session';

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
//
// Because the profile exists before the last step, that step is remembered
// (src/store/producer-onboarding) from the moment the profile is created
// until Start or Later is pressed. An app closed on it opens on it again:
// the root gate sends the account back here, and the wizard opens on the
// verification step with the profile read from the server.
// =============================================================================

const STEPS = PRODUCER_ONBOARDING_STEPS;

export default function ProducerOnboardingScreen() {
  const { t, i18n } = useTranslation();
  const theme = useTheme(i18n.language === 'en' ? 'en' : 'ar');
  const router = useRouter();

  const session = useSession();
  const userId = session.status === 'signed-in' ? session.pair.user.id : null;
  const profilePresent = session.status === 'signed-in' && session.profileStatus === 'present';

  // Opens on the verification step when it was left unanswered (see above).
  const [stepIdx, setStepIdx] = useState(() =>
    STEPS.indexOf(producerOnboardingEntryStep({ profilePresent, pending: isProducerOnboardingPending() })),
  );
  const [form, setForm] = useState<ProducerOnboardingForm>(INITIAL_PRODUCER_FORM);
  const [submitting, setSubmitting] = useState(false);
  const [errors, setErrors] = useState<ProducerProfileErrors>({});
  // Set once the profile exists: what the verification step lists.
  const [entityType, setEntityType] = useState<ProducerEntityType | null>(null);
  // Resuming on the verification step: the profile could not be read.
  const [resumeFailed, setResumeFailed] = useState(false);
  const finishedRef = useRef(false);
  const toast = useToast();

  const step: ProducerOnboardingStep = STEPS[stepIdx];

  /** Resumed on the verification step: read what the saved profile needs. */
  const loadEntityType = useCallback(() => {
    getOwnProducerProfile()
      .then((profile) => {
        setEntityType(producerEntityType(profile));
        setResumeFailed(false);
      })
      .catch(() => setResumeFailed(true));
  }, []);

  const resuming = step === 'verification' && entityType === null;
  useEffect(() => {
    if (resuming) loadEntityType();
  }, [resuming, loadEntityType]);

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
    // Once: a second press (Start then Later, or a double tap) would stack
    // the landing twice.
    if (finishedRef.current) return;
    finishedRef.current = true;
    // Answered: a relaunch goes home, not back to this step.
    clearProducerOnboarding();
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
      let profile;
      try {
        profile = await createProducerProfile(parsed.data);
      } catch (err) {
        // A create retried after its answer was lost: the profile is there.
        // Read it and carry on to the verification step, as on a success.
        if (!isProducerProfileExistsError(err)) throw err;
        profile = await getOwnProducerProfile();
      }
      // Remembered before the gate can see a profile: closing the app on
      // the next step must open on it again.
      if (userId) markProducerOnboardingPending(userId);
      markProfilePresent();
      setEntityType(producerEntityType(profile));
      setStepIdx(STEPS.indexOf('verification'));
    } catch (err) {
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
            {resuming ? (
              <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: space[4] }}>
                {resumeFailed ? (
                  <>
                    <Text variant="callout" tone="secondary" align="center">
                      {t('common.errorGeneric')}
                    </Text>
                    <Button
                      label={t('common.retry')}
                      variant="secondary"
                      size="md"
                      onPress={() => {
                        setResumeFailed(false);
                        loadEntityType();
                      }}
                    />
                  </>
                ) : (
                  <ActivityIndicator color={theme.text.secondary} accessibilityLabel={t('common.loading')} />
                )}
              </View>
            ) : null}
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
                label={t('producerWizard.profile.submit')}
                variant="primary"
                size="lg"
                fullWidth
                loading={submitting}
                onPress={() => void createProfile()}
              />
            ) : null}
            {step === 'verification' && entityType ? (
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
