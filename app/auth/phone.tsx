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
  useToast,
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
  const toast = useToast();

  const e164 = toEgyptianE164(raw);
  const isValid = OtpRequestInput.safeParse({ phone: e164 }).success;

  async function onContinue() {
    if (submitting) return;

    const parsed = OtpRequestInput.safeParse({ phone: e164 });
    if (!parsed.success) {
      toast.showError(t('auth.phone.invalid'), { id: 'phone-invalid' });
      return;
    }

    setSubmitting(true);
    try {
      await requestOtp(parsed.data);
      router.push({ pathname: '/auth/verify', params: { phone: parsed.data.phone } });
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.code === 'OTP_TOO_MANY_ATTEMPTS') {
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
          {/* Back button: when the user signs out, the app routes them to
              /auth/phone as the root of a fresh stack. There's no history to
              pop. Fall back to /role-splash (the pre-auth gate) so the back
              gesture always lands somewhere sensible instead of throwing
              "GO_BACK was not handled". */}
          <Pressable
            onPress={() => {
              if (router.canGoBack()) router.back();
              else router.replace('/role-splash');
            }}
            hitSlop={12}
            accessibilityRole="button"
            accessibilityLabel={t('common.back')}
          >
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
            <Text variant="display" tone="primary">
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
            onChangeText={setRaw}
            placeholder={t('auth.phone.placeholder')}
            keyboardType="phone-pad"
            textContentType="telephoneNumber"
            autoComplete="tel"
            prefix={EGYPT_PREFIX}
            prefixVariant="inline-content"
            maxLength={14}
            helper={t('auth.phone.helper')}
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
