import { Redirect, useLocalSearchParams, useRouter } from 'expo-router';
import { useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { KeyboardAvoidingView, Platform, ScrollView, View, type ScrollViewInstance } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import FunnelHeader from '@/src/components/FunnelHeader';
import { Button, FormMessage, Stack, Text } from '@/src/design/components';
import { WithPageIllustration } from '@/src/design/illustrations/PageIllustration';
import { useTheme } from '@/src/design/theme';
import { space } from '@/src/design/tokens';
import { useFormErrors } from '@/src/design/use-form-errors';
import { AUTH_ROUTES, SIGNED_OUT_ENTRY_ROUTE } from '@/src/lib/auth-routes';
import { joinRoleParam, signupRoleFromParam } from '@/src/lib/post-auth';
import { joinSignupReferralCode, referralDraftValue } from '@/src/lib/referral-signup';
import { safeBack } from '@/src/lib/safe-back';
import { Roles } from '@/src/shared/enums';
import { patchFunnel } from '@/src/store/funnel';
import { LegalLine } from '@/src/screens/auth/LegalLine';
import { ReferralCodeField } from '@/src/screens/auth/ReferralCodeField';
import { SocialButtons, useSocialAvailability, type SocialProvider } from '@/src/screens/auth/SocialButtons';
import { useReferralField } from '@/src/screens/auth/useReferralField';
import { useSocialSignIn } from '@/src/screens/auth/useSocialSignIn';

// =============================================================================
// Join as talent / Join as producer (2026-12-17) — one screen, `role` param.
// -----------------------------------------------------------------------------
// Back, the title, for talent the Referral code field (pre-filled from a
// pending invite link; optional unless the server switch requires it), then
// Continue with Apple, Continue with Google and Continue with email, and the
// line "By continuing, you agree to the Terms and Privacy Policy". Continuing
// is the consent: every sign-up carries the current LEGAL_DOC_VERSIONS.
//   * Apple / Google sign up here (useSocialSignIn); an existing account is
//     signed in instead and goes into the app.
//   * Email opens Sign up with email; the referral code travels in the
//     sign-up draft.
// A refused referral code is said under the field; anything else above the
// buttons. Errors are never toasts.
// =============================================================================

const NO_FIELDS: readonly never[] = [];

export default function JoinScreen() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language === 'en' ? 'en' : 'ar';
  const theme = useTheme(lang);
  const router = useRouter();
  const params = useLocalSearchParams<{ role?: string }>();
  const role = signupRoleFromParam(params.role);
  const isTalent = role === Roles.TALENT;
  const available = useSocialAvailability();
  const social = useSocialSignIn({ intent: 'signup', role: role ?? undefined });
  const referral = useReferralField({
    isTalent,
    lang,
    persistToDraft: true,
    alwaysForTalent: true,
  });
  const scrollRef = useRef<ScrollViewInstance>(null);
  // No fields of its own (the referral field says its own line): only the
  // message above the buttons, scrolled into view when it appears.
  const form = useFormErrors<never>({ order: NO_FIELDS, errors: {}, values: {}, scrollRef });
  const setMessage = form.setMessage;
  const opening = useRef(false);

  if (!role) return <Redirect href={SIGNED_OUT_ENTRY_ROUTE as never} />;

  const busy = social.busy !== null;

  const onSocial = async (provider: SocialProvider) => {
    setMessage(null);
    if (!referral.validateForSubmit()) return;
    const failure = await social.run(provider, { referralCode: joinSignupReferralCode({ role, fieldCode: referral.code }) });
    if (!failure) return;
    if (failure.kind === 'referral') {
      const note = referral.applyFailure(failure.failure);
      if (note.tone === 'form' && 'key' in note) setMessage(t(note.key));
      return;
    }
    setMessage(t(failure.key));
  };

  const onEmail = async () => {
    if (opening.current || busy) return;
    setMessage(null);
    if (!referral.validateForSubmit()) return;
    opening.current = true;
    try {
      // The next screen reads it from the draft (and only there: a cleared
      // field sends no code); written now, not after the debounce.
      await patchFunnel({
        referralCode: isTalent ? referralDraftValue(referral.value, referral.edited()) : undefined,
      });
      router.push({
        pathname: AUTH_ROUTES.EmailSignup,
        params: { role: joinRoleParam(role) },
      } as never);
    } finally {
      opening.current = false;
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <SafeAreaView style={{ flex: 1 }}>
        <FunnelHeader onBack={() => safeBack(router, SIGNED_OUT_ENTRY_ROUTE as never)} />
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={{ flex: 1 }}
        >
          <ScrollView
            ref={scrollRef}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{
              paddingHorizontal: space[4],
              paddingTop: space[5],
              paddingBottom: space[6],
              gap: space[6],
            }}
          >
            <WithPageIllustration kind="stage-door">
              <Text variant="title1" accessibilityRole="header">
                {isTalent ? t('auth.join.titleTalent') : t('auth.join.titleProducer')}
              </Text>
            </WithPageIllustration>

            {isTalent ? <ReferralCodeField field={referral} disabled={busy} /> : null}

            <Stack gap={3}>
              <FormMessage ref={form.messageRef()} message={form.message} />
              <SocialButtons
                available={available}
                busy={social.busy}
                onPress={(provider) => void onSocial(provider)}
              />
              <Button
                label={t('auth.social.email')}
                variant="secondary"
                size="lg"
                fullWidth
                disabled={busy}
                onPress={() => void onEmail()}
              />
              <LegalLine />
            </Stack>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </View>
  );
}
