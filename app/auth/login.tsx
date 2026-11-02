import { useRouter } from 'expo-router';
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
import { Button, Input, Stack, Text, useToast } from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { space } from '@/src/design/tokens';
import { ApiError } from '@/src/lib/api';
import { requestOtp } from '@/src/lib/auth-client';
import { OtpRequestInput } from '@/src/shared/dto/auth';

// Phone-prefix plumbing is shared with the signup screen (both fields must
// behave byte-identically); the helpers live there next to their rationale.
import { stripPhonePrefix, toEgyptianE164 } from './signup';

// =============================================================================
// Login — returning-user path (ON-SET Phase 3). Phone → OTP, no password,
// no signup block on verify. Email login is deferred (P2) — deliberately
// not built here.
//
// Back + the "new here?" link both land on /welcome (the account-type
// chooser) — router.navigate pops back to the existing /welcome instance
// when one is in the stack and pushes a fresh one otherwise (cold start).
// =============================================================================

const PHONE_DISPLAY_PREFIX = '+20 ';
const PHONE_PLACEHOLDER_DIGITS = '1012345678';

export default function LoginScreen() {
  const { t, i18n } = useTranslation();
  const theme = useTheme(i18n.language === 'en' ? 'en' : 'ar');
  const router = useRouter();
  const toast = useToast();

  const [rawPhone, setRawPhone] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const e164 = toEgyptianE164(rawPhone);
  const phoneValid = OtpRequestInput.safeParse({ phone: e164 }).success;

  const goWelcome = () => router.navigate('/welcome' as never);

  async function onSubmit() {
    if (!phoneValid || submitting) return;
    setSubmitting(true);
    try {
      await requestOtp({ phone: e164 });
      router.push({ pathname: '/auth/verify', params: { phone: e164, mode: 'login' } });
    } catch (err) {
      if (err instanceof ApiError) {
        // ThrottlerGuard 429s arrive without the domain-error envelope;
        // OtpService raises OTP_TOO_MANY_ATTEMPTS — same toast for both.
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
        <FunnelHeader onBack={goWelcome} />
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
                {t('auth.login.title')}
              </Text>
              <Text variant="body" tone="secondary">
                {t('auth.login.sub')}
              </Text>
            </Stack>

            <View style={{ height: space[6] }} />

            <Input
              label={t('auth.phoneLabel')}
              // Same single-renderer "+20 " treatment as the signup field.
              value={PHONE_DISPLAY_PREFIX + rawPhone}
              onChangeText={(v) => setRawPhone(stripPhonePrefix(v))}
              placeholder={PHONE_DISPLAY_PREFIX + PHONE_PLACEHOLDER_DIGITS}
              keyboardType="phone-pad"
              textContentType="telephoneNumber"
              autoComplete="tel"
              maxLength={15}
              error={
                rawPhone.length > 3 && !phoneValid
                  ? t('validation.generic.invalidFormat')
                  : undefined
              }
            />

            <View style={{ flex: 1 }} />

            <Stack gap={4} style={{ paddingTop: space[8] }}>
              <Button
                label={t('auth.login.cta')}
                variant="primary"
                size="lg"
                fullWidth
                loading={submitting}
                disabled={!phoneValid}
                onPress={onSubmit}
              />
              <Text variant="caption" tone="tertiary" align="center">
                {t('auth.login.noPassword')}
              </Text>
              <View
                style={{
                  flexDirection: 'row',
                  justifyContent: 'center',
                  alignItems: 'center',
                  gap: space[2],
                }}
              >
                <Text variant="bodySm" tone="secondary">
                  {t('auth.login.new')}
                </Text>
                <Pressable onPress={goWelcome} hitSlop={8}>
                  <Text variant="bodySm" tone="accent" weight="600">
                    {t('auth.login.signup')}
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
