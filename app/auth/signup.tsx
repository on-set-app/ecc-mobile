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

import FunnelHeader from '@/src/components/FunnelHeader';
import { Button, Input, Stack, Text, useToast } from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { MIN_TOUCH_TARGET, radius, space } from '@/src/design/tokens';
import { CheckGlyph } from '@/src/design/icons/glyphs';
import { AUTH_ERROR_CODES, authErrorCopyKey, isAuthError } from '@/src/lib/auth-error-codes';
import { requestOtp } from '@/src/lib/auth-client';
import { safeBack } from '@/src/lib/safe-back';
import { LoginEmail } from '@/src/shared/dto/auth';
import { getFunnel, patchFunnel, type FunnelAccountChoice } from '@/src/store/funnel';

// =============================================================================
// Signup — name + email + optional stage name + versioned consent gate
// (ON-SET Phase 3; email instead of phone since 2026-11-02). The consent is
// RECORDED at code verify, in the same write that creates the account —
// this screen only gates the CTA on the checkbox and persists identity into
// the funnel store so the verify screen can build the signup payload after
// any RTL bundle reload.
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

  const [acct, setAcct] = useState<FunnelAccountChoice>('adult');
  const [hydrated, setHydrated] = useState(false);
  const [fullName, setFullName] = useState('');
  const [nameTouched, setNameTouched] = useState(false);
  const [stageName, setStageName] = useState('');
  const [rawEmail, setRawEmail] = useState(params.email ?? '');
  const [emailTouched, setEmailTouched] = useState(false);
  const [consented, setConsented] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Hydrate from the funnel store — restores name/stage after the language
  // pill's RTL bundle reload, and tells us which subtitle to show.
  useEffect(() => {
    void getFunnel().then((f) => {
      setAcct(f.acct);
      if (f.fullName) setFullName(f.fullName);
      if (f.stageName) setStageName(f.stageName);
      setHydrated(true);
    });
  }, []);

  // Debounced persist so a mid-typing RTL reload can't lose the identity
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
  const canSubmit = consented && nameValid && parsedEmail.success;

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

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <SafeAreaView style={{ flex: 1 }}>
        <FunnelHeader onBack={() => safeBack(router, '/welcome' as never)} />
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={{ flex: 1 }}
        >
          <ScrollView
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{
              flexGrow: 1,
              paddingHorizontal: space[5],
              paddingTop: space[5],
              paddingBottom: space[8],
            }}
          >
            <Stack gap={3}>
              <Text variant="display" tone="primary">
                {t('auth.signup.title')}
              </Text>
              <Text variant="body" tone="secondary">
                {pendingCode
                  ? t('auth.signup.needed', { email: LRI + email + PDI })
                  : acct === 'agent'
                    ? t('auth.signup.subProducer')
                    : t('auth.signup.subTalent')}
              </Text>
            </Stack>

            <View style={{ height: space[6] }} />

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
                error={
                  emailTouched && rawEmail.length > 0 && !parsedEmail.success
                    ? t('validation.generic.invalidFormat')
                    : undefined
                }
              />

              <Input
                label={t('auth.signup.stageName')}
                value={stageName}
                onChangeText={setStageName}
                placeholder={t('auth.signup.stagePh')}
                maxLength={80}
                helper={t('auth.signup.stageHelp')}
              />
            </Stack>

            <View style={{ height: space[6] }} />

            {/* Consent gate — checkbox + segmented line where the Terms /
                Privacy segments open the legal screen. The consent RECORD is
                written server-side at OTP verify (atomic with signup). */}
            <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: space[3] }}>
              {/* 24 pt box, 44 pt hit area (web ignores hitSlop). */}
              <Pressable
                onPress={() => setConsented((v) => !v)}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: consented }}
                aria-checked={consented}
                style={{
                  width: MIN_TOUCH_TARGET,
                  height: MIN_TOUCH_TARGET,
                  alignItems: 'center',
                  justifyContent: 'center',
                  marginTop: -10,
                  marginStart: -10,
                }}
              >
                <View
                  style={{
                    width: 24,
                    height: 24,
                    borderRadius: radius.xs,
                    borderWidth: consented ? 0 : 1.5,
                    borderColor: theme.border,
                    backgroundColor: consented ? theme.accent : theme.surface,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  {consented ? <CheckGlyph color={theme.accentContrast} /> : null}
                </View>
              </Pressable>
              <Text variant="bodySm" tone="secondary" style={{ flex: 1 }}>
                {t('auth.signup.consentAgree')}
                <Text
                  variant="bodySm"
                  tone="accent"
                  weight="600"
                  onPress={() => openLegal('terms')}
                  accessibilityRole="link"
                >
                  {t('auth.signup.consentTerms')}
                </Text>
                {t('auth.signup.consentAnd')}
                <Text
                  variant="bodySm"
                  tone="accent"
                  weight="600"
                  onPress={() => openLegal('privacy')}
                  accessibilityRole="link"
                >
                  {t('auth.signup.consentPrivacy')}
                </Text>
              </Text>
            </View>

            <View style={{ flex: 1 }} />

            <Stack gap={4} style={{ paddingTop: space[8] }}>
              <Button
                label={pendingCode ? t('auth.signup.ctaCreate') : t('auth.signup.cta')}
                variant="primary"
                size="lg"
                fullWidth
                loading={submitting}
                disabled={!canSubmit}
                onPress={onSubmit}
              />
              <View
                style={{
                  flexDirection: 'row',
                  justifyContent: 'center',
                  alignItems: 'center',
                  gap: space[2],
                }}
              >
                <Text variant="bodySm" tone="secondary">
                  {t('auth.signup.have')}
                </Text>
                <Pressable onPress={() => router.push('/auth/login' as never)} hitSlop={8}>
                  <Text variant="bodySm" tone="accent" weight="600">
                    {t('auth.signup.login')}
                  </Text>
                </Pressable>
              </View>
            </Stack>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </View>
  );
}
