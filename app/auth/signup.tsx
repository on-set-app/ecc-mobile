import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import FunnelHeader, { useSignupSteps } from '@/src/components/FunnelHeader';
import { Button, Input, Stack, Text, useToast } from '@/src/design/components';
import { WithPageIllustration } from '@/src/design/illustrations/PageIllustration';
import { useTheme } from '@/src/design/theme';
import { MIN_TOUCH_TARGET, space } from '@/src/design/tokens';
import { AUTH_ERROR_CODES, authErrorCopyKey, isAuthError } from '@/src/lib/auth-error-codes';
import { requestOtp } from '@/src/lib/auth-client';
import { safeBack } from '@/src/lib/safe-back';
import { LoginEmail } from '@/src/shared/dto/auth';
import { getFunnel, patchFunnel, type FunnelAccountChoice } from '@/src/store/funnel';

// =============================================================================
// Create account (A-05) — name + optional stage name + email (ON-SET Phase 3;
// email instead of phone since 2026-11-02). ON-SET 2: step 3 of the talent
// sign-up bar (no bar on the producer path), the action at the bottom and
// the consent as a sentence under it. The versioned consent is RECORDED at
// code verify, in the same write that creates the account — this screen
// persists identity into the funnel store so the verify screen can build the
// signup payload, even after the app was closed in between.
//
// Two ways in:
//   * fresh signup — request a code, then /auth/verify in signup mode;
//   * from verify with SIGNUP_REQUIRED (a login code typed for an address
//     with no account): `email` + `code` arrive as params, the address is
//     fixed, and the still-valid code is handed back to /auth/verify, which
//     submits it with the signup block. No second email.
//
// The phone is not asked here: it is collected in onboarding.
//
// Back: router.back() lands on /funnel/skills (talent path) or /welcome
// (agent path) naturally; safeBack covers the cold-start/no-history case.
// =============================================================================

const MIN_NAME_LENGTH = 2;

// Directional isolates keep an address LTR inside Arabic copy.
const LRI = '\u2066';
const PDI = '\u2069';

export default function SignupScreen() {
  const { t, i18n } = useTranslation();
  const theme = useTheme(i18n.language === 'en' ? 'en' : 'ar');
  const router = useRouter();
  const toast = useToast();
  const params = useLocalSearchParams<{ email?: string; code?: string }>();
  const pendingCode = typeof params.code === 'string' && params.code ? params.code : null;
  const lang = i18n.language === 'en' ? 'en' : 'ar';
  const steps = useSignupSteps(2);

  const [acct, setAcct] = useState<FunnelAccountChoice>('adult');
  const [hydrated, setHydrated] = useState(false);
  const [fullName, setFullName] = useState('');
  const [nameTouched, setNameTouched] = useState(false);
  const [stageName, setStageName] = useState('');
  const [rawEmail, setRawEmail] = useState(params.email ?? '');
  const [emailTouched, setEmailTouched] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Hydrate from the funnel store — restores name/stage when the screen is
  // reopened, and tells us which subtitle to show.
  useEffect(() => {
    void getFunnel().then((f) => {
      setAcct(f.acct);
      if (f.fullName) setFullName(f.fullName);
      if (f.stageName) setStageName(f.stageName);
      setHydrated(true);
    });
  }, []);

  // Debounced persist so leaving mid-typing can't lose the identity
  // fields. Gated on `hydrated` so the initial empty state never clobbers
  // a previously stored name.
  useEffect(() => {
    if (!hydrated) return;
    const handle = setTimeout(() => {
      void patchFunnel({
        fullName: fullName.trim(),
        stageName: stageName.trim() ? stageName.trim() : undefined,
      });
    }, 400);
    return () => clearTimeout(handle);
  }, [hydrated, fullName, stageName]);

  const parsedEmail = LoginEmail.safeParse(rawEmail);
  const email = parsedEmail.success ? parsedEmail.data : '';
  const nameValid = fullName.trim().length >= MIN_NAME_LENGTH;
  const canSubmit = nameValid && parsedEmail.success;
  const isTalent = acct !== 'agent';

  const openLegal = (tab: 'terms' | 'privacy') => {
    router.push({ pathname: '/legal', params: { tab, from: '/auth/signup' } } as never);
  };

  async function onSubmit() {
    if (!canSubmit || submitting) return;
    setSubmitting(true);
    try {
      await patchFunnel({
        fullName: fullName.trim(),
        stageName: stageName.trim() ? stageName.trim() : undefined,
      });
      if (pendingCode) {
        // SIGNUP_REQUIRED continuation: the code is still valid server-side.
        router.replace({
          pathname: '/auth/verify',
          params: { email, mode: 'signup', code: pendingCode },
        });
        return;
      }
      try {
        await requestOtp({ email, locale: lang });
      } catch (err) {
        // A code sent moments ago is still good; go and type it.
        if (!isAuthError(err, AUTH_ERROR_CODES.OtpResendCooldown)) throw err;
      }
      router.push({ pathname: '/auth/verify', params: { email, mode: 'signup' } });
    } catch (err) {
      toast.showError(t(authErrorCopyKey(err)), { id: 'otp-request' });
    } finally {
      setSubmitting(false);
    }
  }

  const linkStyle = { color: theme.text.primary } as const;

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <SafeAreaView style={{ flex: 1 }}>
        <FunnelHeader
          onBack={() => safeBack(router, '/welcome' as never)}
          steps={isTalent ? steps : undefined}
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
                  {t('auth.signup.title')}
                </Text>
                <Text variant="callout" tone="secondary">
                  {pendingCode
                    ? t('auth.signup.needed', { email: LRI + email + PDI })
                    : acct === 'agent'
                      ? t('auth.signup.subProducer')
                      : t('auth.signup.subTalent')}
                </Text>
              </Stack>
            </WithPageIllustration>

            <Stack gap={4}>
              <Input
                label={t('auth.signup.fullName')}
                value={fullName}
                onChangeText={setFullName}
                onBlur={() => setNameTouched(true)}
                autoComplete="name"
                textContentType="name"
                maxLength={120}
                error={
                  nameTouched && !nameValid
                    ? t('validation.generic.tooShort', { min: MIN_NAME_LENGTH })
                    : undefined
                }
              />

              {/* A stage name is a performer's thing: the producer/agent path
                  never shows it (pilot A-05). */}
              {isTalent ? (
                <Input
                  label={t('auth.signup.stageName')}
                  value={stageName}
                  onChangeText={setStageName}
                  placeholder={t('auth.signup.stagePh')}
                  maxLength={80}
                  helper={t('auth.signup.stageHelp')}
                />
              ) : null}

              {/* Helper text sits under the field it explains (DESIGN.md). */}
              <Input
                label={t('auth.emailLabel')}
                value={rawEmail}
                onChangeText={setRawEmail}
                onBlur={() => setEmailTouched(true)}
                placeholder={t('auth.emailPh')}
                // Fixed when we came from verify: the code belongs to it.
                editable={!pendingCode}
                keyboardType="email-address"
                textContentType="emailAddress"
                autoComplete="email"
                autoCapitalize="none"
                autoCorrect={false}
                style={{ writingDirection: 'ltr', textAlign: lang === 'ar' ? 'right' : 'left' }}
                maxLength={254}
                helper={t('auth.signup.emailHelp')}
                error={
                  emailTouched && rawEmail.length > 0 && !parsedEmail.success
                    ? t('validation.generic.invalidFormat')
                    : undefined
                }
              />
            </Stack>

            <Pressable
              onPress={() => router.push('/auth/login' as never)}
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
                  {`${t('auth.signup.have')} ${t('auth.signup.login')}`}
                </Text>
              )}
            </Pressable>
          </ScrollView>

          <View
            style={{
              paddingHorizontal: space[4],
              paddingTop: space[3],
              paddingBottom: space[4],
              gap: space[3],
            }}
          >
            <Button
              label={pendingCode ? t('auth.signup.ctaCreate') : t('auth.signup.cta')}
              variant="primary"
              size="lg"
              fullWidth
              loading={submitting}
              disabled={!canSubmit}
              onPress={onSubmit}
            />
            {/* Consent is a sentence under the action, not a checkbox gate
                (DESIGN.md "Copy and consent"): pressing the button is the
                agreement. The versioned consent RECORD is still written
                server-side at code verify, atomic with signup. Links are ink
                semibold, never underlined, never amber text. */}
            <Text variant="footnote" tone="secondary" align="center">
              {t('auth.signup.consentLine')}
              <Text
                variant="footnote"
                weight="600"
                style={linkStyle}
                onPress={() => openLegal('terms')}
                accessibilityRole="link"
              >
                {t('auth.signup.consentTerms')}
              </Text>
              {t('auth.signup.consentAnd')}
              <Text
                variant="footnote"
                weight="600"
                style={linkStyle}
                onPress={() => openLegal('privacy')}
                accessibilityRole="link"
              >
                {t('auth.signup.consentPrivacy')}
              </Text>
              {t('auth.signup.consentEnd')}
            </Text>
          </View>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </View>
  );
}
