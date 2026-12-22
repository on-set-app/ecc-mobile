import { useLocalSearchParams, useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { type ScrollViewInstance } from 'react-native';

import { Button, FormMessage, Input, Stack, Text } from '@/src/design/components';
import { WithPageIllustration } from '@/src/design/illustrations/PageIllustration';
import { useFormErrors } from '@/src/design/use-form-errors';
import { forgotPassword } from '@/src/lib/auth-client';
import { AUTH_NOTICES, AUTH_ROUTES } from '@/src/lib/auth-routes';
import {
  FORGOT_PASSWORD_FIELDS,
  emailIssueKey,
  forgotPasswordResult,
  parsedEmail,
  type ForgotPasswordField,
} from '@/src/lib/password-auth';
import { AUTH_NOTICE_COPY, authNoticeFromParam } from '@/src/lib/post-auth';
import { CODE_SEND_KEYS, codeSendAllowedAt, noteCodeSent, resendSecondsLeft, waitCopy } from '@/src/lib/resend-cooldown';
import { safeBack } from '@/src/lib/safe-back';
import { LOGIN_EMAIL_MAX_LENGTH } from '@/src/shared/dto/auth';
import { AuthScreen } from '@/src/screens/auth/AuthScreen';
import { useLocalizedIssues } from '@/src/screens/auth/use-localized-issues';

// =============================================================================
// Forgot password (B1) — /auth/forgot. Back, "Forgot password", a line on
// what happens, the email (pre-filled from Sign in) and "Send reset code":
// POST /auth/password/forgot, which emails a 6-digit code whether or not the
// address has an account (204 either way), then Reset password with the
// address. Only an answer that means no email can be on its way (offline,
// 429, busy) stays here, above the button.
// `notice=resetLinkRetired`: an old reset link was opened (the link pages
// app/reset-password.tsx and app/auth/reset-password.tsx land here).
// =============================================================================

const FORGOT_NOTICES = [AUTH_NOTICES.ResetLinkRetired] as const;

export default function ForgotPasswordScreen() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language === 'en' ? 'en' : 'ar';
  const router = useRouter();
  const params = useLocalSearchParams<{ email?: string; notice?: string }>();
  const opening = authNoticeFromParam(params.notice, FORGOT_NOTICES);
  const scrollRef = useRef<ScrollViewInstance>(null);

  const [email, setEmail] = useState(typeof params.email === 'string' ? params.email : '');
  const [sending, setSending] = useState(false);
  const inFlight = useRef(false);

  const issue = emailIssueKey(email);
  const errors = useLocalizedIssues<ForgotPasswordField>(issue ? { email: issue } : {});
  const form = useFormErrors<ForgotPasswordField>({
    order: FORGOT_PASSWORD_FIELDS,
    errors,
    values: { email },
    scrollRef,
  });

  async function onSend() {
    if (inFlight.current || !form.validate()) return;
    const address = parsedEmail(email);
    if (!address) return;
    const cooldownKey = CODE_SEND_KEYS.reset(address);
    const goToReset = () =>
      router.push({ pathname: AUTH_ROUTES.ResetPassword, params: { email: address } } as never);
    // A code went to this address moments ago: the server would send
    // nothing new (its 30 s cooldown), so go on to it without asking again.
    if (resendSecondsLeft(codeSendAllowedAt(cooldownKey), Date.now()) > 0) {
      goToReset();
      return;
    }
    inFlight.current = true;
    setSending(true);
    form.setMessage(null);
    let failure: unknown = null;
    try {
      await forgotPassword({ email: address, locale: lang });
    } catch (error) {
      failure = error;
    } finally {
      inFlight.current = false;
      setSending(false);
    }
    const result = forgotPasswordResult(failure);
    if (result.kind === 'error') {
      form.setMessage(t(result.key));
      return;
    }
    if (result.kind === 'wait') {
      // The send limit: say how long; Reset's "Send a new code" waits it out.
      noteCodeSent(cooldownKey, Date.now(), result.seconds);
      const wait = waitCopy(result.seconds);
      form.setMessage(t(wait.key, wait.params));
      return;
    }
    noteCodeSent(cooldownKey, Date.now());
    goToReset();
  }

  return (
    <AuthScreen
      title={t('auth.forgot.title')}
      onBack={() => safeBack(router, AUTH_ROUTES.SignIn as never)}
      scrollRef={scrollRef}
      footer={
        <Button
          label={t('auth.forgot.send')}
          variant="primary"
          size="lg"
          fullWidth
          loading={sending}
          onPress={() => void onSend()}
        />
      }
    >
      <Stack gap={4}>
        <WithPageIllustration kind="envelope">
          <Text variant="callout" tone="secondary">
            {t('auth.forgot.lead')}
          </Text>
        </WithPageIllustration>
        {opening ? <FormMessage message={t(AUTH_NOTICE_COPY[opening].key)} tone="notice" /> : null}
        <Input
          ref={form.inputRef('email')}
          label={t('auth.emailLabel')}
          value={email}
          onChangeText={setEmail}
          onBlur={() => form.blur('email')}
          onSubmitEditing={() => void onSend()}
          placeholder={t('auth.emailPh')}
          keyboardType="email-address"
          textContentType="username"
          autoComplete="email"
          autoCapitalize="none"
          autoCorrect={false}
          returnKeyType="send"
          style={{ writingDirection: 'ltr' }}
          readOnly={sending}
          maxLength={LOGIN_EMAIL_MAX_LENGTH}
          error={form.errorFor('email')}
        />
        <FormMessage ref={form.messageRef()} message={form.message} />
      </Stack>
    </AuthScreen>
  );
}
