import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  Button,
  FormMessage,
  HeaderTextButton,
  OptionRow,
  Stack,
  Text,
  useToast,
} from '@/src/design/components';
import { WithPageIllustration } from '@/src/design/illustrations/PageIllustration';
import { useTheme } from '@/src/design/theme';
import { MIN_TOUCH_TARGET, space } from '@/src/design/tokens';
import { apiErrorCopy } from '@/src/lib/api-error-copy';
import { setRole as setRoleApi } from '@/src/lib/auth-client';
import { referralFailureFromError, roleCallReferralCode } from '@/src/lib/referral-signup';
import { signOutToWelcome } from '@/src/lib/sign-out';
import { ReferralCodeField } from '@/src/screens/auth/ReferralCodeField';
import { useReferralField } from '@/src/screens/auth/useReferralField';
import { Roles } from '@/src/shared/enums';
import { getPrelaunchRole } from '@/src/store/prelaunchRole';
import { clearPendingInvite } from '@/src/store/referral';
import { markRoleConfirmed } from '@/src/store/session';

// =============================================================================
// Confirm account type (A-08) — a signed-in user whose account type is not
// confirmed yet picks talent or producer/agent once.
// -----------------------------------------------------------------------------
// ON-SET 2: wizard chrome (Sign out leading, plain text — the only way out,
// since every route sends an unconfirmed user back here), a title1 heading,
// the two choices as radio OptionRows (ink selects, never amber), and one
// Continue at the bottom, disabled until a choice is made.
// Talent referral program: an account that left sign-up before its role was
// confirmed lands here. Talent shows the same Referral code field as the
// sign-up form (required while the server switch is on, or once the server
// asked for it); its refusals are said under the field, not in a toast.
// =============================================================================

type SelectableRole = typeof Roles.TALENT | typeof Roles.PRODUCER;

export default function RoleScreen() {
  const { t, i18n } = useTranslation();
  const theme = useTheme(i18n.language === 'en' ? 'en' : 'ar');
  const router = useRouter();
  const [selected, setSelected] = useState<SelectableRole | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [preSelectedFromSplash, setPreSelectedFromSplash] = useState(false);
  const toast = useToast();
  const [formError, setFormError] = useState<string | null>(null);
  const referral = useReferralField({
    isTalent: selected === Roles.TALENT,
    lang: i18n.language === 'en' ? 'en' : 'ar',
    persistToDraft: false,
  });

  useEffect(() => {
    void (async () => {
      const saved = await getPrelaunchRole();
      if (saved === Roles.TALENT || saved === Roles.PRODUCER) {
        setSelected(saved);
        setPreSelectedFromSplash(true);
      }
    })();
  }, []);

  const onSignOut = async () => {
    await signOutToWelcome(router);
  };

  const onContinue = async () => {
    if (!selected || submitting) return;
    if (!referral.validateForSubmit()) return;
    setSubmitting(true);
    setFormError(null);
    try {
      // Phase 3: accountType is derived from the role — this screen (like
      // the welcome cards) can only produce Adult talent or Agent/Client;
      // KID_TALENT stays unconfirmable until the Phase 10 guardian flow.
      // A talent's referral code rides along; a producer's call is unchanged.
      const referralCode = roleCallReferralCode({
        role: selected,
        fieldCode: referral.code,
        pendingInvite: null,
      });
      await setRoleApi({
        role: selected,
        accountType: selected === Roles.TALENT ? 'ADULT_TALENT' : 'AGENT_CLIENT',
        ...(referralCode ? { referralCode } : {}),
      });
      if (selected === Roles.TALENT) await clearPendingInvite();
      // Critical: update local session so subsequent navigation through
      // app/index.tsx sees roleConfirmed=true. Without this, the user can
      // be bounced back to /role on the next route change, and probeProfile
      // returns 'missing' (short-circuit on roleConfirmed) so a returning
      // user gets pushed through onboarding redundantly.
      markRoleConfirmed(selected);
      // Route directly to '/' so app/index.tsx can decide whether to send
      // the user to onboarding (new user) or (tabs) (returning user with
      // an existing profile). Hard-coding /talent-onboarding or
      // /producer-onboarding here forces returning users through the
      // onboarding form even when their profile already exists.
      router.replace('/');
    } catch (err) {
      const failure = selected === Roles.TALENT ? referralFailureFromError(err) : null;
      if (failure) {
        const note = referral.applyFailure(failure);
        if (note.tone === 'form' && 'key' in note) setFormError(t(note.key));
        return;
      }
      toast.showServerError(
        apiErrorCopy(err, t, { fallbackKey: 'role.errors.generic' }),
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <SafeAreaView style={{ flex: 1 }}>
        <View
          style={{
            flexDirection: 'row',
            paddingHorizontal: space[4],
            minHeight: MIN_TOUCH_TARGET,
            alignItems: 'center',
          }}
        >
          <HeaderTextButton label={t('common.signOut')} onPress={() => void onSignOut()} />
        </View>

        <ScrollView
          contentContainerStyle={{
            paddingHorizontal: space[4],
            paddingTop: space[2],
            paddingBottom: space[6],
            gap: space[6],
          }}
        >
          <WithPageIllustration kind="two-passes">
            <Stack gap={2}>
              <Text variant="title1" accessibilityRole="header">
                {preSelectedFromSplash ? t('roleSplash.confirm.title') : t('role.title')}
              </Text>
              <Text variant="callout" tone="secondary">
                {preSelectedFromSplash ? t('roleSplash.confirm.subtitle') : t('role.subtitle')}
              </Text>
            </Stack>
          </WithPageIllustration>

          {/* Same words as the account-type cards (/auth/account-type), so
              the choice reads as the same choice wherever it is offered. */}
          <Stack gap={3}>
            <OptionRow
              title={t('welcome.adult.title')}
              subtitle={t('welcome.adult.sub')}
              selected={selected === Roles.TALENT}
              onPress={() => setSelected(Roles.TALENT)}
            />
            <OptionRow
              title={t('welcome.agent.title')}
              subtitle={t('welcome.agent.sub')}
              selected={selected === Roles.PRODUCER}
              onPress={() => setSelected(Roles.PRODUCER)}
            />
          </Stack>

          <ReferralCodeField field={referral} disabled={submitting} />
          <FormMessage message={formError} />
        </ScrollView>

        <View style={{ paddingHorizontal: space[4], paddingTop: space[3], paddingBottom: space[4] }}>
          <Button
            label={t('common.continue')}
            variant="primary"
            size="lg"
            fullWidth
            disabled={!selected}
            loading={submitting}
            onPress={onContinue}
          />
        </View>
      </SafeAreaView>
    </View>
  );
}
