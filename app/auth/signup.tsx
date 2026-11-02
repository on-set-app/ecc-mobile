import { useRouter } from 'expo-router';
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
import { ApiError } from '@/src/lib/api';
import { requestOtp } from '@/src/lib/auth-client';
import { safeBack } from '@/src/lib/safe-back';
import { OtpRequestInput } from '@/src/shared/dto/auth';
import { getFunnel, patchFunnel, type FunnelAccountChoice } from '@/src/store/funnel';

// =============================================================================
// Signup — name + phone + optional stage name + versioned consent gate
// (ON-SET Phase 3). The consent itself is RECORDED at OTP verify (it must be
// atomic with user creation, plan §1) — this screen only gates the CTA on the
// checkbox and persists identity into the funnel store so the verify screen
// can build the signup payload after any RTL bundle reload.
//
// Back: router.back() lands on /funnel/skills (talent path) or /welcome
// (agent path) naturally; safeBack covers the cold-start/no-history case.
// =============================================================================

// "+20 " is rendered INSIDE the TextInput's value (not as a separate
// <Text> prefix) so the prefix and the user-typed digits are produced by
// the same text renderer — no font-weight / baseline mismatch on iOS where
// <Text> and <TextInput> select different font variants. The user types
// after the prefix; onChangeText strips everything but trailing digits and
// caps at 11. Backspacing into the prefix is a no-op.
// (Copied verbatim from the retired app/auth/phone.tsx.)
const PHONE_DISPLAY_PREFIX = '+20 ';

// Numerals-only placeholder — locale-neutral by design (no i18n key needed).
const PHONE_PLACEHOLDER_DIGITS = '1012345678';

const MIN_NAME_LENGTH = 2;

export function toEgyptianE164(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (digits.startsWith('20')) return `+${digits}`;
  return `+20${digits.replace(/^0/, '')}`;
}

/**
 * Given the current TextInput value (which the user may have edited
 * anywhere), return the digit-only suffix the user is "actually" typing.
 * Tolerates the user deleting into the "+20 " prefix — we just re-extract
 * the trailing digits and re-prepend the prefix on next render.
 */
export function stripPhonePrefix(input: string): string {
  let s = input;
  if (s.startsWith(PHONE_DISPLAY_PREFIX)) s = s.slice(PHONE_DISPLAY_PREFIX.length);
  else if (s.startsWith('+20')) s = s.slice(3).replace(/^\s+/, '');
  else if (s.startsWith('20')) s = s.slice(2).replace(/^\s+/, '');
  return s.replace(/\D/g, '').slice(0, 11);
}

export default function SignupScreen() {
  const { t, i18n } = useTranslation();
  const theme = useTheme(i18n.language === 'en' ? 'en' : 'ar');
  const router = useRouter();
  const toast = useToast();

  const [acct, setAcct] = useState<FunnelAccountChoice>('adult');
  const [hydrated, setHydrated] = useState(false);
  const [fullName, setFullName] = useState('');
  const [nameTouched, setNameTouched] = useState(false);
  const [stageName, setStageName] = useState('');
  const [rawPhone, setRawPhone] = useState('');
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

  const e164 = toEgyptianE164(rawPhone);
  const phoneValid = OtpRequestInput.safeParse({ phone: e164 }).success;
  const nameValid = fullName.trim().length >= MIN_NAME_LENGTH;
  const canSubmit = consented && nameValid && phoneValid;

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
      await requestOtp({ phone: e164 });
      router.push({ pathname: '/auth/verify', params: { phone: e164, mode: 'signup' } });
    } catch (err) {
      if (err instanceof ApiError) {
        // Rate limit detection: NestJS ThrottlerGuard returns plain HTTP 429
        // without our domain-error envelope, while OtpService raises
        // OTP_TOO_MANY_ATTEMPTS for the per-phone counter. Both are "you've
        // asked too often" UX-wise — share the same toast.
        if (err.code === 'OTP_TOO_MANY_ATTEMPTS' || err.status === 429) {
          toast.showError(t('auth.errors.tooMany'), { id: 'otp-too-many' });
        } else if (err.status === 0) {
          toast.showError(t('auth.errors.network'), { id: 'auth-network' });
        } else {
          toast.showServerError(t('auth.errors.generic'));
        }
      } else {
        toast.showError(t('auth.errors.network'), { id: 'auth-network' });
      }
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
                {acct === 'agent' ? t('auth.signup.subProducer') : t('auth.signup.subTalent')}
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
                label={t('auth.phoneLabel')}
                // Display "+20 " baked into the value so there's only one text
                // renderer for prefix + user input — no font/baseline drift.
                value={PHONE_DISPLAY_PREFIX + rawPhone}
                onChangeText={(v) => setRawPhone(stripPhonePrefix(v))}
                placeholder={PHONE_DISPLAY_PREFIX + PHONE_PLACEHOLDER_DIGITS}
                keyboardType="phone-pad"
                textContentType="telephoneNumber"
                autoComplete="tel"
                // Capped to "+20 " (4) + 11 digits = 15
                maxLength={15}
                error={
                  rawPhone.length > 3 && !phoneValid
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
                label={t('auth.signup.cta')}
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
