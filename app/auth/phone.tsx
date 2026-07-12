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

// "+20 " is rendered INSIDE the TextInput's value (not as a separate
// <Text> prefix) so the prefix and the user-typed digits are produced by
// the same text renderer — no font-weight / baseline mismatch on iOS where
// <Text> and <TextInput> select different SF Pro variants. The producer
// types after the prefix; onChangeText strips everything but trailing
// digits and caps at 11. Backspacing into the prefix is a no-op.
const PHONE_DISPLAY_PREFIX = '+20 ';

function toEgyptianE164(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (digits.startsWith('20')) return `+${digits}`;
  return `+20${digits.replace(/^0/, '')}`;
}

/**
 * Given the current TextInput value (which the user may have edited
 * anywhere), return the digit-only suffix the producer is "actually"
 * typing. Tolerates the user deleting into the "+20 " prefix —
 * we just re-extract the trailing digits and re-prepend the prefix on
 * next render.
 */
function stripPhonePrefix(input: string): string {
  let s = input;
  if (s.startsWith(PHONE_DISPLAY_PREFIX)) s = s.slice(PHONE_DISPLAY_PREFIX.length);
  else if (s.startsWith('+20')) s = s.slice(3).replace(/^\s+/, '');
  else if (s.startsWith('20')) s = s.slice(2).replace(/^\s+/, '');
  return s.replace(/\D/g, '').slice(0, 11);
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
            // Display "+20 " baked into the value so there's only one text
            // renderer for prefix + user input — no font/baseline drift.
            value={PHONE_DISPLAY_PREFIX + raw}
            onChangeText={(v) => setRaw(stripPhonePrefix(v))}
            placeholder={`${PHONE_DISPLAY_PREFIX}${t('auth.phone.placeholder')}`}
            keyboardType="phone-pad"
            textContentType="telephoneNumber"
            autoComplete="tel"
            // Capped to "+20 " (4) + 11 digits = 15
            maxLength={15}
            // Live validation hint: while typing, show the helper format
            // string. Once the user has typed a few digits but the number
            // doesn't parse, swap to an inline error so the field turns red
            // and the user knows why the Continue button is grey. The Zod
            // schema (OtpRequestInput) validates `+20\d{10}` after we strip
            // the prefix and prepend +20 — so 11 raw digits = valid candidate.
            helper={raw.length === 0 || isValid ? t('auth.phone.helper') : undefined}
            error={raw.length > 3 && !isValid ? t('auth.phone.invalid') : undefined}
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
