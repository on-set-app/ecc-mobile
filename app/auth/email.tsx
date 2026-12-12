import { useLocalSearchParams, useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { LanguageButton } from '@/src/components/FunnelHeader';
import { Wordmark } from '@/src/components/Wordmark';
import { Button, Input, Stack, Text } from '@/src/design/components';
import { WithPageIllustration } from '@/src/design/illustrations/PageIllustration';
import { useTheme } from '@/src/design/theme';
import { MIN_TOUCH_TARGET, space } from '@/src/design/tokens';
import { AUTH_ERROR_CODES, authErrorCopyKey, isAuthError } from '@/src/lib/auth-error-codes';
import { fetchEmailStatus, requestOtp } from '@/src/lib/auth-client';
import { AUTH_ROUTES, VERIFY_MODES } from '@/src/lib/auth-routes';
import { EMAIL_STEPS, emailStepAfterStatus, lookUpEmailStatus } from '@/src/lib/signup-flow';
import { LOGIN_EMAIL_MAX_LENGTH, LoginEmail } from '@/src/shared/dto/auth';

// =============================================================================
// Email entry (round 4 set 2) — the one signed-out entry after the intro
// photos. There is no "sign up or log in?" question first: the address
// decides.
// -----------------------------------------------------------------------------
// Continue asks POST /auth/email/status (SET2-CONTRACT.md §1.1):
//   * exists  → "You already have an account" under the field, with Sign in
//               as the screen's one primary action → code → in.
//   * new     → a code is sent → code screen → account type → name.
//   * the check failed (offline, 429, an old server) → carried on as new;
//     the code screen's verify still sorts the user correctly.
// Errors are text under the field, never a toast. The wordmark and the
// language button moved here from /welcome.
// =============================================================================

/** Show "invalid" only once the user has typed something address-shaped. */
const SHOW_INVALID_AFTER = 4;

export default function EmailEntryScreen() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language === 'en' ? 'en' : 'ar';
  const theme = useTheme(lang);
  const router = useRouter();
  const params = useLocalSearchParams<{ email?: string }>();

  const [rawEmail, setRawEmail] = useState(params.email ?? '');
  const [touched, setTouched] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  // `submitting` is state: two taps in one frame both read it as false.
  const inFlight = useRef(false);
  /** The address the server said has an account; cleared by any edit. */
  const [knownAccount, setKnownAccount] = useState<string | null>(null);
  const [requestError, setRequestError] = useState<string | null>(null);

  const parsed = LoginEmail.safeParse(rawEmail);
  const email = parsed.success ? parsed.data : '';
  const offerSignIn = knownAccount !== null && knownAccount === email;

  const onChangeEmail = (next: string) => {
    setRawEmail(next);
    setKnownAccount(null);
    setRequestError(null);
  };

  /** Request the code and open the code screen: the same for both kinds. */
  async function sendCode() {
    try {
      await requestOtp({ email, locale: lang });
    } catch (err) {
      // A code sent seconds ago is still good: go and type it.
      if (!isAuthError(err, AUTH_ERROR_CODES.OtpResendCooldown)) {
        setRequestError(t(authErrorCopyKey(err)));
        return;
      }
    }
    router.push({ pathname: AUTH_ROUTES.Verify, params: { email, mode: VERIFY_MODES.Entry } });
  }

  /** One status/code request at a time, however fast the taps come. */
  async function runOnce(request: () => Promise<void>) {
    if (!parsed.success || inFlight.current) return;
    inFlight.current = true;
    setSubmitting(true);
    setRequestError(null);
    try {
      await request();
    } finally {
      inFlight.current = false;
      setSubmitting(false);
    }
  }

  const onContinue = () =>
    runOnce(async () => {
      const status = await lookUpEmailStatus(() => fetchEmailStatus({ email }));
      if (emailStepAfterStatus(status) === EMAIL_STEPS.OfferSignIn) {
        setKnownAccount(email);
        return;
      }
      await sendCode();
    });

  const onSignIn = () => runOnce(sendCode);

  const invalid =
    (touched || rawEmail.length > SHOW_INVALID_AFTER) && rawEmail.includes('@') && !parsed.success;

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <SafeAreaView style={{ flex: 1 }}>
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            paddingHorizontal: space[4],
            minHeight: MIN_TOUCH_TARGET,
          }}
        >
          <Wordmark />
          <LanguageButton />
        </View>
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
                  {t('auth.email.title')}
                </Text>
                <Text variant="callout" tone="secondary">
                  {t('auth.email.sub')}
                </Text>
              </Stack>
            </WithPageIllustration>

            <Stack gap={3}>
              <Input
                label={t('auth.emailLabel')}
                value={rawEmail}
                onChangeText={onChangeEmail}
                onBlur={() => setTouched(true)}
                onSubmitEditing={() => void (offerSignIn ? onSignIn() : onContinue())}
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
                // The address being checked is the one the code goes to.
                readOnly={submitting}
                maxLength={LOGIN_EMAIL_MAX_LENGTH}
                helper={offerSignIn ? undefined : t('auth.email.helper')}
                error={
                  invalid ? t('validation.generic.invalidFormat') : (requestError ?? undefined)
                }
              />

              {/* The existing-account answer sits under the field it is about,
                  with its action. It replaces Continue: one primary action. */}
              {offerSignIn ? (
                <Stack gap={3}>
                  <Text variant="callout" weight="600" accessibilityLiveRegion="polite">
                    {t('auth.email.exists')}
                  </Text>
                  <Button
                    label={t('auth.accountExists.signIn')}
                    variant="primary"
                    size="lg"
                    fullWidth
                    loading={submitting}
                    onPress={() => void onSignIn()}
                  />
                </Stack>
              ) : null}
            </Stack>
          </ScrollView>

          {offerSignIn ? null : (
            <View
              style={{ paddingHorizontal: space[4], paddingTop: space[3], paddingBottom: space[4] }}
            >
              <Button
                label={t('common.continue')}
                variant="primary"
                size="lg"
                fullWidth
                loading={submitting}
                disabled={!parsed.success}
                onPress={() => void onContinue()}
              />
            </View>
          )}
        </KeyboardAvoidingView>
      </SafeAreaView>
    </View>
  );
}
