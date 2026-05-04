import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  I18nManager,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSequence,
  withTiming,
  Easing,
} from 'react-native-reanimated';

import { Button, GlassBackdrop, Stack, Text } from '@/src/design/components';
import { useTheme, type Theme } from '@/src/design/theme';
import { radius, space, typography } from '@/src/design/tokens';
import { ApiError } from '@/src/lib/api';
import { requestOtp, setRole as setRoleApi, verifyOtp } from '@/src/lib/auth-client';
import { Roles } from '@/src/shared/enums';
import { usePrelaunchRole } from '@/src/store/prelaunchRoleContext';
import { setSession } from '@/src/store/session';

const CODE_LENGTH = 6;
const RESEND_SECONDS = 30;

export default function VerifyScreen() {
  const { t, i18n } = useTranslation();
  const theme = useTheme(i18n.language === 'en' ? 'en' : 'ar');
  const router = useRouter();
  const { phone } = useLocalSearchParams<{ phone: string }>();
  const { role: prelaunchRole } = usePrelaunchRole();

  const [code, setCode] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [resending, setResending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(RESEND_SECONDS);
  const inputRef = useRef<TextInput>(null);

  useEffect(() => {
    const t = setInterval(() => {
      setSecondsLeft((s) => (s > 0 ? s - 1 : 0));
    }, 1000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    if (code.length === CODE_LENGTH) {
      void onSubmit(code);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [code]);

  const boxes = useMemo(() => Array.from({ length: CODE_LENGTH }), []);

  async function onSubmit(value: string) {
    if (submitting || !phone) return;
    setSubmitting(true);
    setError(null);
    try {
      const pair = await verifyOtp({ phone, code: value });
      await setSession(pair);

      // Auto-confirm role if the user picked one on the splash. This skips
      // the redundant /role screen for the common path. If setRole fails
      // for any reason, app/index.tsx will redirect to /role for a manual
      // retry — non-fatal here.
      if (prelaunchRole && !pair.user.roleConfirmed) {
        try {
          await setRoleApi({ role: prelaunchRole });
        } catch {
          /* swallow — user will land on /role to retry */
        }
      }

      router.replace('/');
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.code === 'OTP_EXPIRED') setError(t('auth.verify.expired'));
        else if (err.code === 'OTP_INVALID') setError(t('auth.verify.invalid'));
        else if (err.code === 'OTP_TOO_MANY_ATTEMPTS') setError(t('auth.errors.tooMany'));
        else setError(t('auth.errors.generic'));
      } else {
        setError(t('auth.errors.network'));
      }
      setCode('');
      inputRef.current?.focus();
    } finally {
      setSubmitting(false);
    }
  }

  async function onResend() {
    if (resending || secondsLeft > 0 || !phone) return;
    setResending(true);
    setError(null);
    try {
      await requestOtp({ phone });
      setSecondsLeft(RESEND_SECONDS);
      setCode('');
    } catch (err) {
      if (err instanceof ApiError && err.code === 'OTP_TOO_MANY_ATTEMPTS') {
        setError(t('auth.errors.tooMany'));
      } else {
        setError(t('auth.errors.generic'));
      }
    } finally {
      setResending(false);
    }
  }

  const displayPhone = phone ?? '';

  return (
    <GlassBackdrop>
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
              {t('auth.verify.change')}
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
              {t('auth.verify.title')}
            </Text>
            <Text variant="body" tone="secondary">
              {t('auth.verify.subtitle')} {displayPhone}
            </Text>
          </Stack>

          <View style={{ height: space[8] }} />

          <Pressable onPress={() => inputRef.current?.focus()}>
            <View
              style={{
                // In RTL the user types into the right-most box first; flip
                // the row direction so the active-box highlight tracks visually.
                flexDirection: i18n.language === 'ar' && !I18nManager.isRTL ? 'row-reverse' : 'row',
                gap: space[2],
                justifyContent: 'center',
              }}
            >
              {boxes.map((_, i) => {
                const ch = code[i] ?? '';
                const active = i === code.length;
                return (
                  <OtpBox
                    key={i}
                    index={i}
                    char={ch}
                    active={active}
                    error={error !== null}
                    pulsing={submitting}
                    theme={theme}
                  />
                );
              })}
            </View>
          </Pressable>

          <TextInput
            ref={inputRef}
            autoFocus
            value={code}
            onChangeText={(v) => {
              const only = v.replace(/\D/g, '').slice(0, CODE_LENGTH);
              setCode(only);
              if (error) setError(null);
            }}
            keyboardType="number-pad"
            textContentType="oneTimeCode"
            autoComplete="sms-otp"
            maxLength={CODE_LENGTH}
            style={{
              position: 'absolute',
              opacity: 0,
              height: 1,
              width: 1,
              fontSize: typography.scale.body.size,
            }}
          />

          {error ? (
            <Text
              variant="caption"
              tone="danger"
              align="center"
              style={{ marginTop: space[4] }}
            >
              {error}
            </Text>
          ) : null}

          <View style={{ flex: 1 }} />

          <Stack gap={4} align="center" style={{ paddingTop: space[8] }}>
            <Button
              label={t('auth.verify.continue')}
              variant="primary"
              size="lg"
              fullWidth
              disabled={code.length !== CODE_LENGTH}
              loading={submitting}
              onPress={() => onSubmit(code)}
            />
            {secondsLeft > 0 ? (
              <Text variant="caption" tone="tertiary">
                {t('auth.verify.resendIn', { seconds: secondsLeft })}
              </Text>
            ) : (
              <Pressable onPress={onResend} hitSlop={8}>
                <Text variant="label" tone="accent" weight="600">
                  {resending ? '…' : t('auth.verify.resend')}
                </Text>
              </Pressable>
            )}
          </Stack>
        </ScrollView>
      </KeyboardAvoidingView>
    </GlassBackdrop>
  );
}

// Single OTP digit box. While `pulsing` is true, the box gently scales up
// and back to 1 with an index-based stagger so the row animates as a wave —
// signals the network round-trip without spinner clutter.
function OtpBox({
  index,
  char,
  active,
  error,
  pulsing,
  theme,
}: {
  index: number;
  char: string;
  active: boolean;
  error: boolean;
  pulsing: boolean;
  theme: Theme;
}) {
  const scale = useSharedValue(1);

  useEffect(() => {
    if (!pulsing) {
      scale.value = withTiming(1, { duration: 120 });
      return;
    }
    // 60ms stagger per index, scale 1 → 1.08 → 1 over ~280ms.
    scale.value = withDelay(
      index * 60,
      withSequence(
        withTiming(1.08, { duration: 140, easing: Easing.out(Easing.quad) }),
        withTiming(1, { duration: 140, easing: Easing.in(Easing.quad) }),
      ),
    );
  }, [pulsing, index, scale]);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  return (
    <Animated.View
      style={[
        {
          width: 48,
          height: 56,
          borderRadius: radius.md,
          borderWidth: active ? 2 : StyleSheet.hairlineWidth,
          borderColor: error ? theme.danger : active ? theme.accent : theme.border,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: theme.surface,
        },
        animatedStyle,
      ]}
    >
      <Text variant="h2" tone="primary" weight="600">
        {char}
      </Text>
    </Animated.View>
  );
}
