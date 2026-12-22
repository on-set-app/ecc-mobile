import { useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AccessibilityInfo, Platform } from 'react-native';

import { Button, FormMessage, HeaderTextButton, OptionRow, Stack, Tag, Text } from '@/src/design/components';
import { WithPageIllustration } from '@/src/design/illustrations/PageIllustration';
import { refreshSessionNow } from '@/src/lib/api';
import { chooseAccountType } from '@/src/lib/auth-client';
import { accountTypeChoices, accountTypeOutcome } from '@/src/lib/code-auth';
import { accountTypeReferralCode } from '@/src/lib/referral-signup';
import { signOutToWelcome } from '@/src/lib/sign-out';
import { AuthScreen } from '@/src/screens/auth/AuthScreen';
import { ReferralCodeField } from '@/src/screens/auth/ReferralCodeField';
import { AUTH_FINISH_ERROR_KEY } from '@/src/screens/auth/useAuthFinish';
import { useReferralField } from '@/src/screens/auth/useReferralField';
import type { AccountTypeChoice } from '@/src/shared/dto/auth';
import { clearFunnel } from '@/src/store/funnel';
import { markGuardianMinorsOff, refreshPublicFeatures, useGuardianMinors } from '@/src/store/public-features';

// =============================================================================
// Choose your account (B1) — /role. Every account picks its type once, right
// after sign-up (the gate sends a signed-in account whose type is not
// confirmed here, and a 403 ACCOUNT_TYPE_REQUIRED from any call does too).
//   * Talent, Producer, and Parent / guardian. Parent / guardian opens only
//     while the server's guardian switch is on (B7, GET /public/features);
//     off, it is drawn disabled with "Coming soon" and never sent, as
//     before. A 403 ACCOUNT_TYPE_UNAVAILABLE (the switch went off) closes
//     it again, reads the switches afresh and says so calmly.
//   * Continue: POST /auth/account-type. The answer is a new session, stored
//     at once; then the gate decides (Verify your email, profile setup).
//   * Talent shows the Referral code field (optional unless sign-ups need a
//     code), pre-filled from an invite link; the code goes with Continue.
//     When the server refuses it, the field says why.
//   * 409 ACCOUNT_TYPE_ALREADY_SET (chosen on another device): refresh the
//     session to read the type and let the gate go on.
// Sign out trailing is the only way out: there is no Back here.
// =============================================================================

export default function ChooseAccountTypeScreen() {
  const { t, i18n } = useTranslation();
  const router = useRouter();
  const guardianMinors = useGuardianMinors();
  const choices = accountTypeChoices(guardianMinors);
  const [picked, setPicked] = useState<AccountTypeChoice | null>(null);
  // A pick of a type that closed meanwhile (the switch went off) is no pick.
  const selected = choices.some((row) => row.type === picked && row.available) ? picked : null;
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const inFlight = useRef(false);
  const referral = useReferralField({
    isTalent: selected === 'TALENT',
    lang: i18n.language === 'en' ? 'en' : 'ar',
    persistToDraft: true,
    // A talent always sees the code here (it left Create account on 2026-12-22).
    alwaysForTalent: true,
  });

  // VoiceOver does not read a new message by itself (use-form-errors does
  // the same); Android's live regions do.
  function say(line: string | null) {
    setMessage(line);
    if (line && Platform.OS === 'ios') AccessibilityInfo.announceForAccessibility(line);
  }

  async function readTypeAgain() {
    // The deduped refresh (api.ts): never the same refresh token twice at once.
    if (await refreshSessionNow()) router.replace('/');
    else say(t(AUTH_FINISH_ERROR_KEY));
  }

  async function onContinue() {
    if (!selected || !referral.ready || inFlight.current) return;
    if (referral.visible && !referral.validateForSubmit()) return;
    inFlight.current = true;
    setSubmitting(true);
    setMessage(null);
    try {
      const referralCode = accountTypeReferralCode({ type: selected, fieldCode: referral.code });
      try {
        await chooseAccountType({ type: selected, ...(referralCode ? { referralCode } : {}) });
      } catch (error) {
        const outcome = accountTypeOutcome(error, selected);
        if (outcome.kind === 'alreadySet') {
          await readTypeAgain();
        } else if (outcome.kind === 'unavailable') {
          // The guardian switch went off: the row closes at once.
          markGuardianMinorsOff();
          void refreshPublicFeatures({ force: true });
          say(t(outcome.key));
        } else if (outcome.kind === 'referral') {
          const note = referral.applyFailure(outcome.failure);
          const line = 'key' in note ? t(note.key, note.params) : note.text;
          if (note.tone === 'form') say(line);
          else if (Platform.OS === 'ios') AccessibilityInfo.announceForAccessibility(line);
        } else {
          say(t(outcome.key));
        }
        return;
      }
      // A producer's or a guardian's sign-up draft (name, referral code) has
      // done its job; a talent's carries on into the profile wizard.
      if (selected !== 'TALENT') await clearFunnel();
      router.replace('/');
    } catch {
      say(t(AUTH_FINISH_ERROR_KEY));
    } finally {
      inFlight.current = false;
      setSubmitting(false);
    }
  }

  return (
    <AuthScreen
      title={t('auth.accountType.title')}
      actions={<HeaderTextButton label={t('common.signOut')} onPress={() => void signOutToWelcome(router)} />}
      footer={
        <Button
          label={t('common.continue')}
          variant="primary"
          size="lg"
          fullWidth
          // Until the referral field has read the sign-up draft, a talent's
          // code would be missing from the call.
          disabled={!selected || !referral.ready}
          loading={submitting}
          onPress={() => void onContinue()}
        />
      }
    >
      <WithPageIllustration kind="two-passes">
        <Text variant="callout" tone="secondary">
          {t('auth.accountType.subtitle')}
        </Text>
      </WithPageIllustration>
      <Stack gap={3} accessibilityRole="radiogroup">
        {choices.map(({ type, available }) => (
          <OptionRow
            key={type}
            title={t(`auth.accountType.${type}.title`)}
            subtitle={t(`auth.accountType.${type}.sub`)}
            selected={selected === type}
            disabled={!available || submitting}
            trailing={available ? undefined : <Tag label={t('auth.accountType.comingSoon')} />}
            onPress={() => {
              setPicked(type);
              setMessage(null);
            }}
          />
        ))}
      </Stack>
      {/* Moved here from Create account (2026-12-22), beside the Parent / guardian choice. */}
      <Text variant="footnote" tone="secondary">
        {t('auth.accountType.childNote')}
      </Text>
      <ReferralCodeField field={referral} disabled={submitting} />
      <FormMessage message={message} />
    </AuthScreen>
  );
}
