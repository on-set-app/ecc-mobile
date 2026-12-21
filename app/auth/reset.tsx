import { Redirect, useLocalSearchParams, useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { type ScrollViewInstance } from 'react-native';

import { Button, FormMessage, Stack, Text } from '@/src/design/components';
import { WithPageIllustration } from '@/src/design/illustrations/PageIllustration';
import { useFormErrors } from '@/src/design/use-form-errors';
import { forgotPassword, resetPassword } from '@/src/lib/auth-client';
import { AUTH_ROUTES } from '@/src/lib/auth-routes';
import { normalizeOneTimeCode } from '@/src/lib/one-time-code';
import { CODE_SEND_KEYS, waitCopy } from '@/src/lib/resend-cooldown';
import {
  RESET_PASSWORD_FIELDS,
  forgotPasswordResult,
  parsedEmail,
  resetErrorPlacement,
  resetFormIssues,
  type ResetPasswordField,
} from '@/src/lib/password-auth';
import { safeBack } from '@/src/lib/safe-back';
import { AuthScreen } from '@/src/screens/auth/AuthScreen';
import { CodeInput } from '@/src/screens/auth/CodeInput';
import { PasswordInput } from '@/src/screens/auth/PasswordInput';
import { ResendButton } from '@/src/screens/auth/ResendButton';
import { AUTH_FINISH_ERROR_KEY, useAuthFinish } from '@/src/screens/auth/useAuthFinish';
import { useLocalizedIssues } from '@/src/screens/auth/use-localized-issues';
import { useResendCooldown } from '@/src/screens/auth/useResendCooldown';

// =============================================================================
// Reset password (B1) — /auth/reset, after Forgot password sent a code
// (`email` param). "We sent a 6-digit code to …", the code (one-time-code
// autofill; Arabic-Indic digits and spaces are fine, sent normalised), the
// new password (8–128, Show / Hide) and "Save password": POST
// /auth/password/reset { email, code, newPassword }, which signs in — then
// the same routing as any sign-in (useAuthFinish).
//   * "Send a new code" runs the app's own 30 s countdown from each send:
//     the server's cooldown is silent (204, nothing sent).
//   * RESET_CODE_INVALID: under the code — "That code is wrong or has
//     expired…" — with "Send a new code" once the countdown allows it.
//   * WEAK_PASSWORD (checked first, the code stays usable) under the
//     password; ACCOUNT_LOCKED, AUTH_BUSY and the 429 limit above the button.
// Without a usable address it is Forgot password's job.
// =============================================================================

export default function ResetPasswordScreen() {
  const params = useLocalSearchParams<{ email?: string }>();
  const email = parsedEmail(typeof params.email === 'string' ? params.email : '');
  if (!email) return <Redirect href={AUTH_ROUTES.Forgot as never} />;
  return <ResetPasswordForm email={email} />;
}

function ResetPasswordForm({ email }: { email: string }) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language === 'en' ? 'en' : 'ar';
  const router = useRouter();
  const { finish, hasPending, retryPending } = useAuthFinish();
  const scrollRef = useRef<ScrollViewInstance>(null);
  // Forgot password sent the first code (and started this countdown).
  const cooldown = useResendCooldown(CODE_SEND_KEYS.reset(email));

  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [resending, setResending] = useState(false);
  const inFlight = useRef(false);
  // RESET_CODE_INVALID: said under the code, with "Send a new code".
  const [codeRefused, setCodeRefused] = useState(false);
  const [sentAgain, setSentAgain] = useState(false);

  const errors = useLocalizedIssues(resetFormIssues({ code, password }));
  const form = useFormErrors<ResetPasswordField>({
    order: RESET_PASSWORD_FIELDS,
    errors,
    values: { code, password },
    scrollRef,
  });

  async function onResend() {
    if (resending || cooldown.secondsLeft > 0) return;
    setResending(true);
    form.setMessage(null);
    let failure: unknown = null;
    try {
      await forgotPassword({ email, locale: lang });
    } catch (error) {
      failure = error;
    } finally {
      setResending(false);
    }
    const result = forgotPasswordResult(failure);
    if (result.kind === 'error') {
      form.setMessage(t(result.key));
      return;
    }
    if (result.kind === 'wait') {
      // The send limit: no new code until the server's time is up.
      cooldown.start(result.seconds);
      const wait = waitCopy(result.seconds);
      form.setMessage(t(wait.key, wait.params));
      return;
    }
    cooldown.start();
    setCodeRefused(false);
    setCode('');
    setSentAgain(true);
  }

  async function onSave() {
    if (inFlight.current) return;
    if (!hasPending() && !form.validate()) return;
    inFlight.current = true;
    setSubmitting(true);
    setCodeRefused(false);
    form.setMessage(null);
    try {
      if (hasPending()) {
        await retryPending();
        return;
      }
      let pair;
      try {
        pair = await resetPassword({ email, code: normalizeOneTimeCode(code), newPassword: password });
      } catch (error) {
        const placement = resetErrorPlacement(error);
        if (placement.kind === 'field') {
          const fields: Partial<Record<ResetPasswordField, string>> = { [placement.field]: t(placement.key) };
          form.showServerErrors({ fields, message: null });
        } else if (placement.kind === 'code') {
          setCodeRefused(true);
          form.showServerErrors({ fields: { code: t(placement.key) }, message: null });
        } else {
          form.setMessage(t(placement.key));
        }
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

  const waiting = cooldown.secondsLeft > 0;

  return (
    <AuthScreen
      title={t('auth.reset.title')}
      onBack={() => safeBack(router, AUTH_ROUTES.Forgot as never)}
      scrollRef={scrollRef}
      footer={
        <Button
          label={t('auth.reset.save')}
          variant="primary"
          size="lg"
          fullWidth
          loading={submitting}
          onPress={() => void onSave()}
        />
      }
    >
      <WithPageIllustration kind="envelope">
        <Text variant="callout" tone="secondary">
          {t('auth.reset.lead', { email })}
        </Text>
      </WithPageIllustration>
      <Stack gap={4}>
        <Stack gap={1}>
          <CodeInput
            ref={form.inputRef('code')}
            value={code}
            onChangeText={(next) => {
              setCode(next);
              setCodeRefused(false);
              setSentAgain(false);
            }}
            onBlur={() => form.blur('code')}
            onSubmitEditing={() => form.focus('password')}
            returnKeyType="next"
            readOnly={submitting}
            helper={sentAgain ? t('auth.code.sentAgain') : undefined}
            error={form.errorFor('code')}
          />
          <ResendButton
            secondsLeft={cooldown.secondsLeft}
            busy={resending}
            emphasized={codeRefused && !waiting}
            onPress={() => void onResend()}
          />
        </Stack>
        <PasswordInput
          ref={form.inputRef('password')}
          purpose="new"
          label={t('auth.reset.password')}
          value={password}
          onChangeText={setPassword}
          onBlur={() => form.blur('password')}
          onSubmitEditing={() => void onSave()}
          returnKeyType="go"
          readOnly={submitting}
          helper={t('auth.form.passwordHint')}
          error={form.errorFor('password')}
        />
        <FormMessage ref={form.messageRef()} message={form.message} />
      </Stack>
    </AuthScreen>
  );
}
