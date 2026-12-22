import { useLocalSearchParams, useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View, type ScrollViewInstance } from 'react-native';

import { Button, FormMessage, Input, Stack, Text } from '@/src/design/components';
import { WithPageIllustration } from '@/src/design/illustrations/PageIllustration';
import { useFormErrors } from '@/src/design/use-form-errors';
import { passwordSignIn } from '@/src/lib/auth-client';
import { AUTH_NOTICES, AUTH_ROUTES, SIGNED_OUT_ENTRY_ROUTE } from '@/src/lib/auth-routes';
import {
  EMAIL_PASSWORD_FIELDS,
  parsedEmail,
  signInErrorMessageKey,
  signInFormIssues,
  type EmailPasswordField,
} from '@/src/lib/password-auth';
import { AUTH_NOTICE_COPY, authNoticeFromParam, socialFailureLine } from '@/src/lib/post-auth';
import { safeBack } from '@/src/lib/safe-back';
import { LOGIN_EMAIL_MAX_LENGTH } from '@/src/shared/dto/auth';
import { AuthScreen } from '@/src/screens/auth/AuthScreen';
import { OrDivider } from '@/src/screens/auth/OrDivider';
import { PasswordInput } from '@/src/screens/auth/PasswordInput';
import { SocialButtons, useSocialAvailability, type SocialProvider } from '@/src/screens/auth/SocialButtons';
import { AUTH_FINISH_ERROR_KEY, useAuthFinish } from '@/src/screens/auth/useAuthFinish';
import { useLocalizedIssues } from '@/src/screens/auth/use-localized-issues';
import { useSocialSignIn } from '@/src/screens/auth/useSocialSignIn';

// =============================================================================
// Sign in (B1; 2026-12-17). Back, "Sign in", "Welcome back to ON-SET.",
// Continue with Apple / Google, an "or" divider, email and password (Show /
// Hide), "Forgot password?" and Sign in; under it "New to ON-SET?" and
// Create account.
//   * Wrong email or password: one form message that never says which part
//     (INVALID_CREDENTIALS). The server says the same for an account with
//     no password (Apple / Google / old email-code), so the line also points
//     to Apple, Google and Forgot password.
//   * Apple / Google with no account: Create account, saying so
//     (useSocialSignIn).
//   * Forgot password? opens Forgot password with the typed address.
// `notice` param: "use email and a password" after an Apple / Google
// sign-up the provider could not vouch for. `email` param: an address an
// old /auth/login link carried.
// The email-code sign-in went with the 2026-12-17 redesign; there is none to
// keep here.
// =============================================================================

const SIGN_IN_NOTICES = [AUTH_NOTICES.SocialEmailUnverified, AUTH_NOTICES.SocialEmailInUse] as const;

export default function SignInScreen() {
  const { t } = useTranslation();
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
  const inFlight = useRef(false);
  const [notice, setNotice] = useState(opening ? t(AUTH_NOTICE_COPY[opening].key) : null);

  const errors = useLocalizedIssues(signInFormIssues({ email, password }));
  const form = useFormErrors<EmailPasswordField>({
    order: EMAIL_PASSWORD_FIELDS,
    errors,
    values: { email, password },
    scrollRef,
  });

  const anySocial = available.apple || available.google;

  const onSocial = async (provider: SocialProvider) => {
    setNotice(null);
    form.setMessage(null);
    const failure = await social.run(provider);
    if (failure) form.setMessage(socialFailureLine(t(failure.key), failure.reference));
  };

  async function onSubmit() {
    if (inFlight.current) return;
    if (!hasPending() && !form.validate()) return;
    inFlight.current = true;
    setSubmitting(true);
    setNotice(null);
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

  const onForgot = () => {
    const address = parsedEmail(email);
    router.push({ pathname: AUTH_ROUTES.Forgot, params: address ? { email: address } : {} } as never);
  };

  return (
    <AuthScreen
      title={t('auth.signIn.title')}
      onBack={() => safeBack(router, SIGNED_OUT_ENTRY_ROUTE as never)}
      scrollRef={scrollRef}
      footer={
        <>
          <Button
            label={t('auth.signIn.cta')}
            variant="primary"
            size="lg"
            fullWidth
            loading={submitting}
            disabled={social.busy !== null}
            onPress={() => void onSubmit()}
          />
          <Stack gap={1} style={{ alignItems: 'center' }}>
            <Text variant="footnote" tone="secondary" align="center">
              {t('auth.signIn.newHere')}
            </Text>
            <Button
              label={t('auth.form.createAccount')}
              variant="ghost"
              size="sm"
              onPress={() => router.replace(AUTH_ROUTES.SignUp as never)}
            />
          </Stack>
        </>
      }
    >
      <WithPageIllustration kind="stage-door">
        <Text variant="callout" tone="secondary">
          {t('auth.signIn.lead')}
        </Text>
      </WithPageIllustration>

      {anySocial ? (
        <Stack gap={4}>
          <SocialButtons
            available={available}
            busy={social.busy}
            disabled={submitting}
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
          // Addresses are LTR even inside the Arabic layout.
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
          <View style={{ alignItems: 'flex-start' }}>
            <Button
              label={t('auth.signIn.forgot')}
              variant="ghost"
              size="sm"
              disabled={submitting}
              onPress={onForgot}
            />
          </View>
        </Stack>
        <FormMessage message={notice} tone="notice" />
        <FormMessage ref={form.messageRef()} message={form.message} />
      </Stack>
    </AuthScreen>
  );
}
