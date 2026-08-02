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
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button, Stack, Text, useToast } from '@/src/design/components';
import { useTheme, type Theme } from '@/src/design/theme';
import { radius, space, typography } from '@/src/design/tokens';
import { ApiError } from '@/src/lib/api';
import { requestOtp, setRole as setRoleApi, verifyOtp } from '@/src/lib/auth-client';
import { safeBack } from '@/src/lib/safe-back';
import { Roles } from '@/src/shared/enums';
import { usePrelaunchRole } from '@/src/store/prelaunchRoleContext';
import { markRoleConfirmed, setSession } from '@/src/store/session';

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
  const [secondsLeft, setSecondsLeft] = useState(RESEND_SECONDS);
  const inputRef = useRef<TextInput>(null);
  const toast = useToast();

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
    try {
      const pair = await verifyOtp({ phone, code: value });
      await setSession(pair);

      // Auto-confirm role if the user picked one on the splash. This skips
      // the redundant /role screen for the common path. If setRole fails
      // for any reason, app/index.tsx will redirect to /role for a manual
      // retry — non-fatal here.
      //
      // Critical: after setRoleApi succeeds, the JWT in local storage is
      // STILL the pre-setRole one (no new JWT is issued by the API). If we
      // skip markRoleConfirmed, app/index.tsx reads pair.user.roleConfirmed
      // = false and bounces to /role, AND probeProfile short-circuits to
      // 'missing', so a returning user with an existing profile gets pushed
      // through onboarding again — which then 409s on submit. The
      // markRoleConfirmed helper updates the local pair + re-probes profile.
      if (prelaunchRole && !pair.user.roleConfirmed) {
        try {
          await setRoleApi({ role: prelaunchRole });
          markRoleConfirmed(prelaunchRole);
        } catch {
          /* swallow — user will land on /role to retry */
        }
      }

      router.replace('/');
    } catch (err) {
      let message: string;
      if (err instanceof ApiError) {
        if (err.code === 'OTP_EXPIRED') message = t('auth.verify.expired');
        else if (err.code === 'OTP_INVALID') message = t('auth.verify.invalid');
        // ThrottlerGuard returns 429 without our error envelope; the
        // OTP service emits OTP_TOO_MANY_ATTEMPTS for its own counter.
        // Both share the "rate limited" toast.
        else if (err.code === 'OTP_TOO_MANY_ATTEMPTS' || err.status === 429)
          message = t('auth.errors.tooMany');
        else message = t('auth.errors.generic');
      } else {
        message = t('auth.errors.network');
      }
      toast.showError(message, { id: 'otp-verify' });
      setCode('');
      inputRef.current?.focus();
    } finally {
      setSubmitting(false);
    }
  }

  async function onResend() {
    if (resending || secondsLeft > 0 || !phone) return;
    setResending(true);
    try {
      await requestOtp({ phone });
      setSecondsLeft(RESEND_SECONDS);
      setCode('');
    } catch (err) {
      const message =
        err instanceof ApiError &&
        (err.code === 'OTP_TOO_MANY_ATTEMPTS' || err.status === 429)
          ? t('auth.errors.tooMany')
          : t('auth.errors.generic');
      toast.showError(message, { id: 'otp-resend' });
    } finally {
      setResending(false);
    }
  }

  const displayPhone = phone ?? '';

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <SafeAreaView style={{ flex: 1 }}>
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
          {/* "Change number" pops back to the phone entry — a11y label
              matches the visible label. */}
          <Pressable
            onPress={() => safeBack(router, '/auth/phone')}
            hitSlop={12}
            accessibilityRole="button"
            accessibilityLabel={t('auth.verify.change')}
          >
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
            <Text variant="display" tone="primary">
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
      </SafeAreaView>
    </View>
  );
}

// Single OTP digit box. While `pulsing` is true, the box gently scales up
// and back to 1 with an index-based stagger so the row animates as a wave —
// signals the network round-trip without spinner clutter.
function OtpBox({
  index,
  char,
  active,
  pulsing,
  theme,
}: {
  index: number;
  char: string;
  active: boolean;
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
          borderColor: active ? theme.accent : theme.border,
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
