import { useLocalSearchParams, useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View, type ScrollViewInstance } from 'react-native';

import { Button, FormCard, FormCardInput, FormMessage } from '@/src/design/components';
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
import { AuthAlternatives } from '@/src/screens/auth/AuthAlternatives';
import { AuthScreen } from '@/src/screens/auth/AuthScreen';
import { PasswordInput } from '@/src/screens/auth/PasswordInput';
import { type SocialProvider, useSocialAvailability } from '@/src/screens/auth/SocialButtons';
import { AUTH_FINISH_ERROR_KEY, useAuthFinish } from '@/src/screens/auth/useAuthFinish';
import { useLocalizedIssues } from '@/src/screens/auth/use-localized-issues';
import { useSocialSignIn } from '@/src/screens/auth/useSocialSignIn';

// =============================================================================
// Sign in (B1; minimal layout 2026-12-22). Back, "Sign in"
// and "Welcome back to ON-SET.", then one card: Email and Password (Show
// / Hide). Under it "Forgot password?" and Sign in. Near the bottom: "or
// continue with", Apple and Google, and "Don't have an account? Create
// account".
//   * Wrong email or password: one form message that never says which part
//     (INVALID_CREDENTIALS). The server says the same for an account with
//     no password (Apple / Google / old email-code), so the line also points
//     to Apple, Google and Forgot password.
//   * Apple / Google with no account: Create account, saying so
//     (useSocialSignIn). Any other Apple / Google failure is the form message.
//   * Forgot password? opens Forgot password with the typed address.
// `notice` param: "use email and a password" after an Apple / Google
// sign-up the provider could not vouch for. `email` param: an address an
// old /auth/login link carried.
// =============================================================================

const SIGN_IN_NOTICES = [AUTH_NOTICES.SocialEmailUnverified] as const;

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
      lead={t('auth.signIn.lead')}
      onBack={() => safeBack(router, SIGNED_OUT_ENTRY_ROUTE as never)}
      scrollRef={scrollRef}
      bottom={
        <AuthAlternatives
          available={available}
          busy={social.busy}
          disabled={submitting}
          onSocial={(provider) => void onSocial(provider)}
          switchPrompt={t('auth.signIn.noAccount')}
          switchAction={t('auth.form.createAccount')}
          onSwitch={() => router.replace(AUTH_ROUTES.SignUp as never)}
        />
      }
    >
      <FormCard>
        <FormCardInput
          ref={form.inputRef('email')}
          label={t('auth.emailLabel')}
          value={email}
          onChangeText={setEmail}
          onBlur={() => form.blur('email')}
          onSubmitEditing={() => form.focus('password')}
          placeholder={t('auth.emailPh')}
          keyboardType="email-address"
          textContentType="username"
          autoComplete="email"
          autoCapitalize="none"
          autoCorrect={false}
          returnKeyType="next"
          // Addresses are LTR even inside the Arabic layout.
          inputStyle={{ writingDirection: 'ltr' }}
          readOnly={submitting}
          maxLength={LOGIN_EMAIL_MAX_LENGTH}
          error={form.errorFor('email')}
        />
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
      </FormCard>

      <View style={{ alignItems: 'flex-start' }}>
        <Button label={t('auth.signIn.forgot')} variant="ghost" size="sm" disabled={submitting} onPress={onForgot} />
      </View>

      {/* The one form-level line: a refusal tied to no field, else the opening notice. */}
      <FormMessage
        ref={form.messageRef()}
        message={form.message ?? notice}
        tone={form.message ? 'danger' : 'notice'}
      />

      <Button
        label={t('auth.signIn.cta')}
        variant="primary"
        size="lg"
        fullWidth
        loading={submitting}
        disabled={social.busy !== null}
        onPress={() => void onSubmit()}
      />
    </AuthScreen>
  );
}
