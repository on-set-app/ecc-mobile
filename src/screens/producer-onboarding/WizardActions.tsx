import { useTranslation } from 'react-i18next';
import { ActivityIndicator, View } from 'react-native';

import { BottomBar, Button, FormMessage, Text } from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { space } from '@/src/design/tokens';
import type { FormErrors } from '@/src/design/use-form-errors';
import type {
  ProducerOnboardingChoice,
  ProducerOnboardingStep,
} from '@/src/lib/producer-onboarding-flow';
import type { ProducerProfileField } from '@/src/lib/producer-profile-form';

// =============================================================================
// The producer sign-up wizard's bottom bar — one primary action per step
// (Continue, Create my profile, or Start verification + Later) — and the
// state shown while a resumed verification step reads the saved profile.
// The screen is app/producer-onboarding.tsx.
// =============================================================================

export function WizardActions({
  step,
  formErrors,
  canLeaveGroup,
  checking,
  typePicked,
  submitting,
  verificationReady,
  onLeaveGroup,
  onLeaveType,
  onSubmitProfile,
  onFinish,
}: {
  step: ProducerOnboardingStep;
  formErrors: FormErrors<ProducerProfileField>;
  canLeaveGroup: boolean;
  /** Waiting for the account-type list's first answer. */
  checking: boolean;
  typePicked: boolean;
  submitting: boolean;
  /** The verification step knows what to list. */
  verificationReady: boolean;
  onLeaveGroup: () => void;
  onLeaveType: () => void;
  onSubmitProfile: () => void;
  onFinish: (choice: ProducerOnboardingChoice) => void;
}) {
  const { t } = useTranslation();
  return (
    <BottomBar style={{ gap: space[2] }}>
      {step === 'profile' ? <FormMessage ref={formErrors.messageRef()} message={formErrors.message} /> : null}
      {step === 'group' ? (
        <Button
          label={t('common.continue')}
          variant="primary"
          size="lg"
          fullWidth
          disabled={!canLeaveGroup}
          loading={checking}
          onPress={onLeaveGroup}
        />
      ) : null}
      {step === 'type' ? (
        <Button
          label={t('common.continue')}
          variant="primary"
          size="lg"
          fullWidth
          disabled={!typePicked}
          onPress={onLeaveType}
        />
      ) : null}
      {step === 'profile' ? (
        <Button
          label={t('producerWizard.profile.submit')}
          variant="primary"
          size="lg"
          fullWidth
          loading={submitting}
          onPress={onSubmitProfile}
        />
      ) : null}
      {step === 'verification' && verificationReady ? (
        <>
          <Button
            label={t('producerWizard.verification.start')}
            variant="primary"
            size="lg"
            fullWidth
            onPress={() => onFinish('start')}
          />
          <Button
            label={t('producerWizard.verification.later')}
            variant="ghost"
            size="lg"
            fullWidth
            onPress={() => onFinish('later')}
          />
        </>
      ) : null}
    </BottomBar>
  );
}

/** Resumed on the verification step: reading the profile, or a retry. */
export function ResumeState({ failed, onRetry }: { failed: boolean; onRetry: () => void }) {
  const { t } = useTranslation();
  const theme = useTheme();
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: space[4] }}>
      {failed ? (
        <>
          <Text variant="callout" tone="secondary" align="center">
            {t('common.errorGeneric')}
          </Text>
          <Button label={t('common.retry')} variant="secondary" size="md" onPress={onRetry} />
        </>
      ) : (
        <ActivityIndicator color={theme.text.secondary} accessibilityLabel={t('common.loading')} />
      )}
    </View>
  );
}
