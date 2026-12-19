import { useLocalSearchParams, useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { KeyboardAvoidingView, Platform, ScrollView, View, type ScrollViewInstance } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import FunnelHeader from '@/src/components/FunnelHeader';
import { Button, FormMessage, Stack, Text } from '@/src/design/components';
import { WithPageIllustration } from '@/src/design/illustrations/PageIllustration';
import { useTheme } from '@/src/design/theme';
import { space } from '@/src/design/tokens';
import { useFormErrors } from '@/src/design/use-form-errors';
import { resetPassword } from '@/src/lib/auth-client';
import { AUTH_NOTICES, AUTH_ROUTES, SIGNED_OUT_ENTRY_ROUTE } from '@/src/lib/auth-routes';
import { resetSessionAction } from '@/src/lib/auth-stack-access';
import {
  RESET_PASSWORD_FIELDS,
  newPasswordIssueKey,
  resetErrorPlacement,
  type ResetPasswordField,
} from '@/src/lib/password-auth';
import { resetLinkState } from '@/src/lib/reset-link';
import { safeBack } from '@/src/lib/safe-back';
import { SIGNED_IN_GATE_HREF } from '@/src/lib/route-access';
import { getSessionStatus } from '@/src/store/session';
import { PasswordInput } from '@/src/screens/auth/PasswordInput';
import { AUTH_FINISH_ERROR_KEY, useAuthFinish } from '@/src/screens/auth/useAuthFinish';
import { useLocalizedIssues } from '@/src/screens/auth/use-localized-issues';

// =============================================================================
// Set a new password (2026-12-17) — opened by the reset email's link:
// `https://on-set.app/reset-password?token=…` (via app/reset-password.tsx) or
// `onset://auth/reset-password?token=…`. One field (8 characters or more,
// Show / Hide) and Save: POST /auth/password/reset (confirmed), which signs
// the user in — then the same routing as any sign-in (useAuthFinish).
//   * RESET_TOKEN_EXPIRED / RESET_TOKEN_INVALID: said here, with "Send a new
//     link", which opens Sign in to ask for one (Forgot password?).
//   * WEAK_PASSWORD: under the field.
// A link with no usable token says so at once and offers the same way out.
// Opened while signed in, app/auth/_layout.tsx asks to sign out first; a
// session that appeared meanwhile is never replaced (resetSessionAction).
// =============================================================================

export default function ResetPasswordScreen() {
  const { t, i18n } = useTranslation();
  const theme = useTheme(i18n.language === 'en' ? 'en' : 'ar');
  const router = useRouter();
  const params = useLocalSearchParams<{ token?: string | string[] }>();
  const link = resetLinkState(params.token);
  const token = link.kind === 'token' ? link.token : null;
  const { finish, hasPending, retryPending } = useAuthFinish();
  const scrollRef = useRef<ScrollViewInstance>(null);

  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const inFlight = useRef(false);
  // The link is no good: the message offers a new one.
  const [linkDead, setLinkDead] = useState(false);
  // Saved while another session is live: that session stays (resetSessionAction).
  const [savedKeptSession, setSavedKeptSession] = useState(false);

  const issueKey = newPasswordIssueKey(password);
  const errors = useLocalizedIssues<ResetPasswordField>(issueKey ? { password: issueKey } : {});
  const form = useFormErrors<ResetPasswordField>({
    order: RESET_PASSWORD_FIELDS,
    errors,
    values: { password },
    scrollRef,
  });

  // The notice on Sign in says why: only a link with no token at all is
  // "incomplete"; a malformed or refused one is invalid / expired.
  const askForNewLink = () => {
    router.replace({
      pathname: AUTH_ROUTES.SignIn,
      params: {
        notice: link.kind === 'missing' ? AUTH_NOTICES.ResetLinkIncomplete : AUTH_NOTICES.ResetLinkInvalid,
      },
    } as never);
  };

  async function onSave() {
    if (inFlight.current || !token || savedKeptSession) return;
    if (!hasPending() && !form.validate()) return;
    inFlight.current = true;
    setSubmitting(true);
    form.setMessage(null);
    try {
      if (hasPending()) {
        await retryPending();
        return;
      }
      let pair;
      try {
        pair = await resetPassword({ token, password });
      } catch (error) {
        const placement = resetErrorPlacement(error);
        if (placement.kind === 'field') {
          form.showServerErrors({ fields: { password: t(placement.key) }, message: null });
        } else {
          setLinkDead(placement.kind === 'link');
          form.setMessage(t(placement.key));
        }
        return;
      }
      if (!pair) {
        // Saved without a session: sign in with the new password.
        router.replace({
          pathname: AUTH_ROUTES.SignIn,
          params: { notice: AUTH_NOTICES.PasswordReset },
        } as never);
        return;
      }
      if (resetSessionAction(getSessionStatus()) === 'keepCurrent') {
        // Signed in meanwhile: the password is saved, the live session
        // stays. Said here, with Continue into the app.
        setSavedKeptSession(true);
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

  const newLinkAction = { label: t('auth.reset.sendNewLink'), onPress: askForNewLink };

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
            <WithPageIllustration kind="envelope">
              <Text variant="title1" accessibilityRole="header">
                {t('auth.reset.title')}
              </Text>
            </WithPageIllustration>

            {token ? (
              <Stack gap={4}>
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
                <FormMessage
                  ref={form.messageRef()}
                  message={form.message}
                  action={linkDead ? newLinkAction : undefined}
                />
                {savedKeptSession ? (
                  <FormMessage
                    tone="notice"
                    message={t('auth.reset.savedKeptSession')}
                    action={{
                      label: t('common.continue'),
                      onPress: () => router.replace(SIGNED_IN_GATE_HREF as never),
                    }}
                  />
                ) : null}
              </Stack>
            ) : (
              <FormMessage
                message={t(link.kind === 'missing' ? 'auth.reset.errors.missing' : 'auth.reset.errors.invalid')}
                action={newLinkAction}
              />
            )}
          </ScrollView>

          {token ? (
            <View style={{ paddingHorizontal: space[4], paddingTop: space[3], paddingBottom: space[4] }}>
              <Button
                label={t('auth.reset.save')}
                variant="primary"
                size="lg"
                fullWidth
                loading={submitting}
                onPress={() => void onSave()}
              />
            </View>
          ) : null}
        </KeyboardAvoidingView>
      </SafeAreaView>
    </View>
  );
}
