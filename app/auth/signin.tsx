import { useLocalSearchParams, useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, View, type ScrollViewInstance } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import FunnelHeader from '@/src/components/FunnelHeader';
import { Button, FormMessage, Input, Stack, Text } from '@/src/design/components';
import { WithPageIllustration } from '@/src/design/illustrations/PageIllustration';
import { useTheme } from '@/src/design/theme';
import { MIN_TOUCH_TARGET, space } from '@/src/design/tokens';
import { useFormErrors } from '@/src/design/use-form-errors';
import { forgotPassword, passwordSignIn } from '@/src/lib/auth-client';
import { AUTH_NOTICES, SIGNED_OUT_ENTRY_ROUTE } from '@/src/lib/auth-routes';
import {
  EMAIL_PASSWORD_FIELDS,
  forgotPasswordResult,
  forgotPasswordStep,
  parsedEmail,
  signInErrorMessageKey,
  signInFormIssues,
  type EmailPasswordField,
} from '@/src/lib/password-auth';
import { AUTH_NOTICE_COPY, authNoticeFromParam } from '@/src/lib/post-auth';
import { safeBack } from '@/src/lib/safe-back';
import { LOGIN_EMAIL_MAX_LENGTH } from '@/src/shared/dto/auth';
import { PasswordInput } from '@/src/screens/auth/PasswordInput';
import { SocialButtons, useSocialAvailability, type SocialProvider } from '@/src/screens/auth/SocialButtons';
import { AUTH_FINISH_ERROR_KEY, useAuthFinish } from '@/src/screens/auth/useAuthFinish';
import { useLocalizedIssues } from '@/src/screens/auth/use-localized-issues';
import { useSocialSignIn } from '@/src/screens/auth/useSocialSignIn';

// =============================================================================
// Sign in (2026-12-17). Back, the title, Continue with Apple / Google, an
// "or" divider, then email, password (Show / Hide), "Forgot password?" and
// Sign in.
//   * Wrong email or password: one form message that never says which part
//     (INVALID_CREDENTIALS). The server says the same for an account with
//     no password (Apple / Google / old email-code), so the line also points
//     to Apple, Google and Forgot password.
//   * Apple / Google with no account: Welcome, saying so (useSocialSignIn).
//   * Forgot password? sends a reset link to the typed address, or asks for
//     one under the email field; the answer is neutral either way.
// `notice` param: "password saved" after a reset, or "link expired" /
// "link incomplete" from the
// reset screen. `email` param: an address an old /auth/login link carried.
// =============================================================================

const SIGN_IN_NOTICES = [
  AUTH_NOTICES.PasswordReset,
  AUTH_NOTICES.ResetLinkInvalid,
  AUTH_NOTICES.ResetLinkIncomplete,
  AUTH_NOTICES.SocialEmailUnverified,
] as const;

type Line = { text: string; tone: 'notice' | 'danger' } | null;

export default function SignInScreen() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language === 'en' ? 'en' : 'ar';
  const theme = useTheme(lang);
  const router = useRouter();
  const params = useLocalSearchParams<{ notice?: string; email?: string }>();
  const opening = authNoticeFromParam(params.notice, SIGN_IN_NOTICES);
  const available = useSocialAvailability();
  const social = useSocialSignIn({ intent: 'signin' });
  const { finish, hasPending, retryPending } = useAuthFinish();
  const scrollRef = useRef<ScrollViewInstance>(null);

  const [email, setEmail] = useState(typeof params.email === 'string' ? params.email : '');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [sendingLink, setSendingLink] = useState(false);
  const inFlight = useRef(false);
  // A second tap before the re-render must not send a second link.
  const linkInFlight = useRef(false);
  // The neutral line (a notice, the reset link) lives beside the form's own
  // message, which is for what went wrong.
  const [line, setLine] = useState<Line>(
    opening ? { text: t(AUTH_NOTICE_COPY[opening].key), tone: AUTH_NOTICE_COPY[opening].tone } : null,
  );

  const errors = useLocalizedIssues(signInFormIssues({ email, password }));
  const form = useFormErrors<EmailPasswordField>({
    order: EMAIL_PASSWORD_FIELDS,
    errors,
    values: { email, password },
    scrollRef,
  });

  const busy = submitting || sendingLink || social.busy !== null;
  const anySocial = available.apple || available.google;

  const onSocial = async (provider: SocialProvider) => {
    setLine(null);
    form.setMessage(null);
    const failure = await social.run(provider);
    // A sign-in carries no referral code; any failure is the form message.
    if (failure && failure.kind === 'message') form.setMessage(t(failure.key));
  };

  async function onSubmit() {
    if (inFlight.current) return;
    if (!hasPending() && !form.validate()) return;
    inFlight.current = true;
    setSubmitting(true);
    setLine(null);
    form.setMessage(null);
    try {
      if (hasPending()) {
        await retryPending();
        return;
      }
      const address = parsedEmail(email);
      if (!address) return;
      let pair;
      try {
        pair = await passwordSignIn({ email: address, password });
      } catch (error) {
        form.setMessage(t(signInErrorMessageKey(error)));
        return;
      }
      await finish(pair);
    } catch {
      form.setMessage(t(AUTH_FINISH_ERROR_KEY));
    } finally {
      inFlight.current = false;
      setSubmitting(false);
    }
  }

  async function onForgot() {
    if (busy || linkInFlight.current || inFlight.current) return;
    form.setMessage(null);
    setLine(null);
    const step = forgotPasswordStep(email);
    if (step.kind === 'askEmail') {
      form.showServerErrors({ fields: { email: t(step.fieldKey) }, message: null });
      return;
    }
    linkInFlight.current = true;
    setSendingLink(true);
    let failure: unknown = null;
    try {
      await forgotPassword({ email: step.email, locale: lang });
    } catch (error) {
      failure = error;
    } finally {
      linkInFlight.current = false;
      setSendingLink(false);
    }
    const result = forgotPasswordResult(failure);
    if (result.tone === 'notice') setLine({ text: t(result.key, { email: step.email }), tone: 'notice' });
    else form.setMessage(t(result.key));
  }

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
              gap: space[5],
            }}
          >
            <WithPageIllustration kind="stage-door">
              <Text variant="title1" accessibilityRole="header">
                {t('auth.signIn.title')}
              </Text>
            </WithPageIllustration>

            {anySocial ? (
              <Stack gap={4}>
                <SocialButtons
                  available={available}
                  busy={social.busy}
                  disabled={submitting || sendingLink}
                  onPress={(provider) => void onSocial(provider)}
                />
                <OrDivider label={t('auth.signIn.or')} />
              </Stack>
            ) : null}

            <Stack gap={4}>
              <Input
                ref={form.inputRef('email')}
                label={t('auth.emailLabel')}
                value={email}
                onChangeText={setEmail}
                onBlur={() => form.blur('email')}
                placeholder={t('auth.emailPh')}
                keyboardType="email-address"
                textContentType="username"
                autoComplete="email"
                autoCapitalize="none"
                autoCorrect={false}
                returnKeyType="next"
                style={{ writingDirection: 'ltr' }}
                readOnly={submitting}
                maxLength={LOGIN_EMAIL_MAX_LENGTH}
                error={form.errorFor('email')}
              />
              <Stack gap={1}>
                <PasswordInput
                  ref={form.inputRef('password')}
                  purpose="current"
                  label={t('auth.form.password')}
                  value={password}
                  onChangeText={setPassword}
                  onBlur={() => form.blur('password')}
                  onSubmitEditing={() => void onSubmit()}
                  returnKeyType="go"
                  readOnly={submitting}
                  error={form.errorFor('password')}
                />
                <Pressable
                  onPress={() => void onForgot()}
                  disabled={busy}
                  accessibilityRole="button"
                  accessibilityLabel={t('auth.signIn.forgot')}
                  accessibilityState={{ disabled: busy, busy: sendingLink }}
                  style={{ alignSelf: 'flex-start', minHeight: MIN_TOUCH_TARGET, justifyContent: 'center' }}
                >
                  {({ pressed }) => (
                    <Text variant="label" tone={pressed || busy ? 'secondary' : 'primary'}>
                      {t('auth.signIn.forgot')}
                    </Text>
                  )}
                </Pressable>
              </Stack>
              <FormMessage message={line?.text} tone={line?.tone} />
              <FormMessage ref={form.messageRef()} message={form.message} />
            </Stack>
          </ScrollView>

          <View style={{ paddingHorizontal: space[4], paddingTop: space[3], paddingBottom: space[4] }}>
            <Button
              label={t('auth.signIn.cta')}
              variant="primary"
              size="lg"
              fullWidth
              loading={submitting}
              disabled={sendingLink || social.busy !== null}
              onPress={() => void onSubmit()}
            />
          </View>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </View>
  );
}

/** A hairline, "or", a hairline: decorative rules, the word is what is read. */
function OrDivider({ label }: { label: string }) {
  const theme = useTheme();
  const rule = { flex: 1, height: 1, backgroundColor: theme.border } as const;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[3] }}>
      <View style={rule} importantForAccessibility="no" accessibilityElementsHidden />
      <Text variant="footnote" tone="secondary">
        {label}
      </Text>
      <View style={rule} importantForAccessibility="no" accessibilityElementsHidden />
    </View>
  );
}
