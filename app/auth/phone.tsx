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

import {
  Button,
  GlassBackdrop,
  Input,
  ParticleField,
  Stack,
  Text,
} from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { space } from '@/src/design/tokens';
import { ApiError } from '@/src/lib/api';
import { requestOtp } from '@/src/lib/auth-client';
import { OtpRequestInput } from '@/src/shared/dto/auth';
import { Roles } from '@/src/shared/enums';
import { usePrelaunchRole } from '@/src/store/prelaunchRoleContext';

const EGYPT_PREFIX = '+20';

function toEgyptianE164(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (digits.startsWith('20')) return `+${digits}`;
  return `+20${digits.replace(/^0/, '')}`;
}

export default function PhoneScreen() {
  const { t, i18n } = useTranslation();
  const theme = useTheme(i18n.language === 'en' ? 'en' : 'ar');
  const router = useRouter();
  const { role: prelaunchRole } = usePrelaunchRole();

  const [raw, setRaw] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const e164 = toEgyptianE164(raw);
  const isValid = OtpRequestInput.safeParse({ phone: e164 }).success;

  async function onContinue() {
    if (submitting) return;
    setError(null);

    const parsed = OtpRequestInput.safeParse({ phone: e164 });
    if (!parsed.success) {
      setError(t('auth.phone.invalid'));
      return;
    }

    setSubmitting(true);
    try {
      await requestOtp(parsed.data);
      router.push({ pathname: '/auth/verify', params: { phone: parsed.data.phone } });
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.code === 'OTP_TOO_MANY_ATTEMPTS') {
          setError(t('auth.errors.tooMany'));
        } else if (err.status === 0) {
          setError(t('auth.errors.network'));
        } else {
          setError(t('auth.errors.generic'));
        }
      } else {
        setError(t('auth.errors.network'));
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <GlassBackdrop>
      {/* Ambient brand-gold drift behind the form. Pure decoration; the
          ParticleField sets pointerEvents="none" so it doesn't intercept
          form taps. */}
      <ParticleField />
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
          <Pressable onPress={() => router.back()} hitSlop={12}>
            <Text variant="label" tone="secondary">
              {t('common.back')}
            </Text>
          </Pressable>

          <View style={{ height: space[8] }} />

          <Stack gap={3}>
            {prelaunchRole ? (
              <Text
                variant="label"
                tone="accent"
                weight="600"
                style={{ textTransform: 'uppercase', letterSpacing: 1.2 }}
              >
                {prelaunchRole === Roles.TALENT
                  ? t('roleSplash.eyebrow.talent')
                  : t('roleSplash.eyebrow.producer')}
              </Text>
            ) : null}
            <Text variant="h1" tone="primary">
              {t('auth.phone.title')}
            </Text>
            <Text variant="body" tone="secondary">
              {t('auth.phone.subtitle')}
            </Text>
          </Stack>

          <View style={{ height: space[8] }} />

          <Input
            label={t('auth.phone.label')}
            value={raw}
            onChangeText={(v) => {
              setRaw(v);
              if (error) setError(null);
            }}
            placeholder={t('auth.phone.placeholder')}
            keyboardType="phone-pad"
            textContentType="telephoneNumber"
            autoComplete="tel"
            prefix={EGYPT_PREFIX}
            maxLength={14}
            helper={t('auth.phone.helper')}
            error={error ?? undefined}
          />

          <View style={{ flex: 1 }} />

          <Stack gap={4} style={{ paddingTop: space[8] }}>
            <Button
              label={t('auth.phone.continue')}
              variant="primary"
              size="lg"
              fullWidth
              loading={submitting}
              disabled={!isValid}
              onPress={onContinue}
            />
            <Text variant="caption" tone="tertiary" align="center">
              {t('auth.phone.terms')}
            </Text>
          </Stack>
        </ScrollView>
      </KeyboardAvoidingView>
    </GlassBackdrop>
  );
}
