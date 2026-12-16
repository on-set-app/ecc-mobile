import { useLocalSearchParams, useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import FunnelHeader from '@/src/components/FunnelHeader';
import { Button, Input, Stack, Text } from '@/src/design/components';
import { WithPageIllustration } from '@/src/design/illustrations/PageIllustration';
import { useTheme } from '@/src/design/theme';
import { MIN_TOUCH_TARGET, space } from '@/src/design/tokens';
import { requestOtp } from '@/src/lib/auth-client';
import {
  AUTH_ROUTES,
  SIGNED_OUT_ENTRY_ROUTE,
  VERIFY_MODES,
  authIntentFromParam,
} from '@/src/lib/auth-routes';
import { safeBack } from '@/src/lib/safe-back';
import { emailScreenCopy, emailStepAfterCodeRequest } from '@/src/lib/signup-flow';
import { LOGIN_EMAIL_MAX_LENGTH, LoginEmail } from '@/src/shared/dto/auth';

// =============================================================================
// Email entry — opened from the signed-out entry by Sign up or Sign in
// (`intent` param, 2026-12-16).
// -----------------------------------------------------------------------------
// The intent words the screen (title, line, button) and nothing else. Either
// way a valid address gets a code (POST /auth/otp/request) and the code
// screen; the verify there sorts the user (signup-flow.ts). The app does not
// ask the server whether the address has an account first.
//   * the server's resend cooldown → a code went out moments ago: the code
//     screen, to type that one.
//   * throttled (429), offline, a server error → a line under the field.
// A text link under the field switches to the other intent, keeping what was
// typed. Errors are text under the field, never a toast. The wordmark is on
// the entry screen; the language button is in the bar here.
// =============================================================================

/** Show "invalid" only once the user has typed something address-shaped. */
const SHOW_INVALID_AFTER = 4;

export default function EmailEntryScreen() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language === 'en' ? 'en' : 'ar';
  const theme = useTheme(lang);
  const router = useRouter();
  const params = useLocalSearchParams<{ email?: string; intent?: string }>();

  // The param is the one source of the intent: the link below rewrites it in
  // place, and "Change email" / "Use another email" pop back here with the
  // intent they want shown.
  const intent = authIntentFromParam(params.intent);
  const copy = emailScreenCopy(intent);
  const [rawEmail, setRawEmail] = useState(params.email ?? '');
  const [touched, setTouched] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  // `submitting` is state: two taps in one frame both read it as false.
  const inFlight = useRef(false);
  const [requestError, setRequestError] = useState<string | null>(null);

  const parsed = LoginEmail.safeParse(rawEmail);
  const email = parsed.success ? parsed.data : '';

  const onChangeEmail = (next: string) => {
    setRawEmail(next);
    setRequestError(null);
  };

  /** Request the code and open the code screen: one request at a time. */
  async function onContinue() {
    if (!parsed.success || inFlight.current) return;
    inFlight.current = true;
    setSubmitting(true);
    setRequestError(null);
    try {
      let failure: unknown = null;
      try {
        await requestOtp({ email, locale: lang });
      } catch (err) {
        failure = err;
      }
      const step = emailStepAfterCodeRequest(failure);
      if (!step.openCodeScreen) {
        setRequestError(t(step.errorKey));
        return;
      }
      router.push({
        pathname: AUTH_ROUTES.Verify,
        params: { email, mode: VERIFY_MODES.Entry, intent },
      });
    } finally {
      inFlight.current = false;
      setSubmitting(false);
    }
  }

  const onSwitchIntent = () => {
    if (submitting) return;
    router.setParams({ intent: copy.switchTo });
    setRequestError(null);
  };

  const invalid =
    (touched || rawEmail.length > SHOW_INVALID_AFTER) && rawEmail.includes('@') && !parsed.success;

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <SafeAreaView style={{ flex: 1 }}>
        <FunnelHeader
          onBack={() => safeBack(router, SIGNED_OUT_ENTRY_ROUTE as never)}
          showLanguage
        />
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
              <Stack gap={1}>
                <Text variant="title1" accessibilityRole="header">
                  {t(copy.titleKey)}
                </Text>
                <Text variant="callout" tone="secondary">
                  {t(copy.subKey)}
                </Text>
              </Stack>
            </WithPageIllustration>

            <Stack gap={3}>
              <Input
                label={t('auth.emailLabel')}
                value={rawEmail}
                onChangeText={onChangeEmail}
                onBlur={() => setTouched(true)}
                onSubmitEditing={() => void onContinue()}
                placeholder={t('auth.emailPh')}
                keyboardType="email-address"
                textContentType="emailAddress"
                autoComplete="email"
                autoCapitalize="none"
                autoCorrect={false}
                returnKeyType="go"
                // Addresses are LTR even inside the Arabic layout. Input pins
                // the text to the layout's start side (inputTextAlign).
                style={{ writingDirection: 'ltr' }}
                // The address on screen is the one the code goes to.
                readOnly={submitting}
                maxLength={LOGIN_EMAIL_MAX_LENGTH}
                helper={t('auth.email.helper')}
                error={
                  invalid ? t('validation.generic.invalidFormat') : (requestError ?? undefined)
                }
              />

              {/* The other way in, as a quiet text link: the primary action
                  stays the one button at the bottom. */}
              <Pressable
                onPress={onSwitchIntent}
                disabled={submitting}
                accessibilityRole="button"
                accessibilityLabel={t(copy.switchKey)}
                style={{
                  alignSelf: 'flex-start',
                  minHeight: MIN_TOUCH_TARGET,
                  justifyContent: 'center',
                }}
              >
                {({ pressed }) => (
                  <Text variant="label" tone={pressed || submitting ? 'secondary' : 'primary'}>
                    {t(copy.switchKey)}
                  </Text>
                )}
              </Pressable>
            </Stack>
          </ScrollView>

          <View
            style={{ paddingHorizontal: space[4], paddingTop: space[3], paddingBottom: space[4] }}
          >
            <Button
              label={t(copy.ctaKey)}
              variant="primary"
              size="lg"
              fullWidth
              loading={submitting}
              disabled={!parsed.success}
              onPress={() => void onContinue()}
            />
          </View>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </View>
  );
}
