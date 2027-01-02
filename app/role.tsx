import { useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AccessibilityInfo, ActivityIndicator, Platform } from 'react-native';

import type { IconSymbolName } from '@/components/ui/icon-symbol';
import { Button, FormMessage, ListGroup, ListRow, Tag } from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { refreshSessionNow } from '@/src/lib/api';
import { chooseAccountType } from '@/src/lib/auth-client';
import { accountTypeChoices, accountTypeOutcome } from '@/src/lib/code-auth';
import { accountTypeReferralCode } from '@/src/lib/referral-signup';
import { signOutToWelcome } from '@/src/lib/sign-out';
import { ReferralCodeField } from '@/src/screens/auth/ReferralCodeField';
import { AUTH_FINISH_ERROR_KEY } from '@/src/screens/auth/useAuthFinish';
import { useReferralField } from '@/src/screens/auth/useReferralField';
import { SetupScreen } from '@/src/screens/setup/SetupParts';
import type { AccountTypeChoice } from '@/src/shared/dto/auth';
import { clearFunnel } from '@/src/store/funnel';
import { markGuardianMinorsOff, refreshPublicFeatures, useGuardianMinors } from '@/src/store/public-features';

// =============================================================================
// Choose your account (B1; the design's chooseRole) — /role. Every account
// picks its type once, right after sign-up (the gate sends a signed-in
// account whose type is not confirmed here, and a 403 ACCOUNT_TYPE_REQUIRED
// from any call does too).
//   * One list: Talent, Producer, and Parent / guardian, each with its line.
//     A tap chooses and goes on (POST /auth/account-type); there is no
//     separate Continue. Parent / guardian opens only while the server's
//     guardian switch is on (B7, GET /public/features); off, it is drawn
//     disabled with "Coming soon" and never sent, as before. A 403
//     ACCOUNT_TYPE_UNAVAILABLE (the switch went off) closes it again, reads
//     the switches afresh and says so calmly.
//   * The answer is a new session, stored at once; then the gate decides
//     (Verify your email, then the role's setup).
//   * A talent's referral code from an invite link rides along unseen. The
//     Referral code field stays hidden here: it appears under the list only
//     when the server refuses Talent (REFERRAL_CODE_REQUIRED or _INVALID,
//     with the referral switch on), saying why, and the next Talent tap
//     sends it. A producer never sends one. Talents type a code as the last
//     field of their setup's basics step instead.
//   * 409 ACCOUNT_TYPE_ALREADY_SET (chosen on another device): refresh the
//     session to read the type and let the gate go on.
// Sign out is the only way out: there is no Back here.
// =============================================================================

const ROW_ICONS: Readonly<Record<AccountTypeChoice, IconSymbolName>> = {
  TALENT: 'person.fill',
  PRODUCER: 'film',
  GUARDIAN: 'person.2',
};

export default function ChooseAccountTypeScreen() {
  const { t, i18n } = useTranslation();
  const router = useRouter();
  const theme = useTheme();
  const guardianMinors = useGuardianMinors();
  const choices = accountTypeChoices(guardianMinors);
  // The row being sent: its spinner shows, every row waits.
  const [sending, setSending] = useState<AccountTypeChoice | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const inFlight = useRef(false);
  const referral = useReferralField({
    // Shown when a code is required or a refusal revealed it; only a
    // Talent tap sends it.
    isTalent: true,
    lang: i18n.language === 'en' ? 'en' : 'ar',
    persistToDraft: true,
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

  async function choose(selected: AccountTypeChoice) {
    // Until the referral field has read the sign-up draft, a talent's code
    // would be missing from the call.
    if (!referral.ready || inFlight.current) return;
    if (selected === 'TALENT' && referral.visible && !referral.validateForSubmit()) return;
    inFlight.current = true;
    setSubmitting(true);
    setSending(selected);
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
      setSending(null);
    }
  }

  return (
    <SetupScreen
      title={t('auth.accountType.title')}
      actions={
        <Button
          variant="secondary"
          size="sm"
          label={t('common.signOut')}
          onPress={() => void signOutToWelcome(router)}
        />
      }
    >
      <ListGroup>
        {choices.map(({ type, available }) => {
          const title = t(`auth.accountType.${type}.title`);
          return (
            <ListRow
              key={type}
              icon={ROW_ICONS[type]}
              title={title}
              subtitle={t(`auth.accountType.${type}.sub`)}
              disabled={!available || submitting}
              trailing={
                sending === type ? (
                  <ActivityIndicator color={theme.text.secondary} />
                ) : available ? undefined : (
                  <Tag label={t('auth.accountType.comingSoon')} />
                )
              }
              chevron={available && sending !== type}
              onPress={() => void choose(type)}
              accessibilityLabel={
                available ? undefined : `${title}, ${t('auth.accountType.comingSoon')}`
              }
            />
          );
        })}
      </ListGroup>
      <ReferralCodeField field={referral} disabled={submitting} />
      <FormMessage message={message} />
    </SetupScreen>
  );
}
