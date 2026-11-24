import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import FunnelHeader from '@/src/components/FunnelHeader';
import { Button, Input, Text, useToast } from '@/src/design/components';
import { WithPageIllustration } from '@/src/design/illustrations/PageIllustration';
import { useTheme } from '@/src/design/theme';
import { MIN_TOUCH_TARGET, space } from '@/src/design/tokens';
import { AUTH_ERROR_CODES, authErrorCopyKey, isAuthError } from '@/src/lib/auth-error-codes';
import { requestOtp } from '@/src/lib/auth-client';
import { LoginEmail } from '@/src/shared/dto/auth';

// =============================================================================
// Log in (A-06) — returning-user path. ON-SET 2: Back, "Welcome back", one
// email field with its helper underneath, the sign-up link, and the one
// action at the bottom. Email → 6-digit code by email (2026-11-02;
// was phone → SMS). No password, no signup block on verify. An email with
// no account is sent on to signup by the verify screen (SIGNUP_REQUIRED),
// never given an account silently.
//
// Back + the "new here?" link both land on /welcome (the account-type
// chooser) — router.navigate pops back to the existing /welcome instance
// when one is in the stack and pushes a fresh one otherwise (cold start).
// =============================================================================

/** Show "invalid" only once the user has typed something address-shaped. */
const SHOW_INVALID_AFTER = 4;

export default function LoginScreen() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language === 'en' ? 'en' : 'ar';
  const theme = useTheme(lang);
  const router = useRouter();
  const toast = useToast();
  const params = useLocalSearchParams<{ email?: string }>();

  const [rawEmail, setRawEmail] = useState(params.email ?? '');
  const [touched, setTouched] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const parsed = LoginEmail.safeParse(rawEmail);
  const email = parsed.success ? parsed.data : '';

  const goWelcome = () => router.navigate('/welcome' as never);

  async function onSubmit() {
    if (!parsed.success || submitting) return;
    setSubmitting(true);
    try {
      await requestOtp({ email, locale: lang });
      router.push({ pathname: '/auth/verify', params: { email, mode: 'login' } });
    } catch (err) {
      // A code sent seconds ago is still good: go and type it.
      if (isAuthError(err, AUTH_ERROR_CODES.OtpResendCooldown)) {
        router.push({ pathname: '/auth/verify', params: { email, mode: 'login' } });
        return;
      }
      toast.showError(t(authErrorCopyKey(err)), { id: 'otp-request' });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <SafeAreaView style={{ flex: 1 }}>
        <FunnelHeader onBack={goWelcome} />
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={{ flex: 1 }}
        >
          <ScrollView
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
                {t('auth.login.title')}
              </Text>
            </WithPageIllustration>

            {/* The one explanation sits under the field it explains. */}
            <Input
              label={t('auth.emailLabel')}
              value={rawEmail}
              onChangeText={setRawEmail}
              onBlur={() => setTouched(true)}
              onSubmitEditing={onSubmit}
              placeholder={t('auth.emailPh')}
              keyboardType="email-address"
              textContentType="emailAddress"
              autoComplete="email"
              autoCapitalize="none"
              autoCorrect={false}
              returnKeyType="send"
              // Addresses are LTR even inside the Arabic layout.
              style={{ writingDirection: 'ltr', textAlign: lang === 'ar' ? 'right' : 'left' }}
              maxLength={254}
              helper={t('auth.login.noPassword')}
              error={
                (touched || rawEmail.length > SHOW_INVALID_AFTER) && rawEmail.includes('@') && !parsed.success
                  ? t('validation.generic.invalidFormat')
                  : undefined
              }
            />

            <Pressable
              onPress={goWelcome}
              accessibilityRole="button"
              style={{
                alignSelf: 'center',
                minHeight: MIN_TOUCH_TARGET,
                justifyContent: 'center',
                paddingHorizontal: space[4],
              }}
            >
              {({ pressed }) => (
                <Text variant="label" tone={pressed ? 'secondary' : 'primary'}>
                  {`${t('auth.login.new')} ${t('auth.login.signup')}`}
                </Text>
              )}
            </Pressable>
          </ScrollView>

          <View style={{ paddingHorizontal: space[4], paddingTop: space[3], paddingBottom: space[4] }}>
            <Button
              label={t('auth.login.cta')}
              variant="primary"
              size="lg"
              fullWidth
              loading={submitting}
              disabled={!parsed.success}
              onPress={onSubmit}
            />
          </View>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </View>
  );
}
