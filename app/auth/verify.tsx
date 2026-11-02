import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  type TextInputInstance,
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
import * as Clipboard from 'expo-clipboard';

import { Button, Stack, Text, useToast } from '@/src/design/components';
import { useTheme, type Theme } from '@/src/design/theme';
import { radius, space, typography } from '@/src/design/tokens';
import {
  AUTH_ERROR_CODES,
  authErrorCopyKey,
  isAuthError,
  retryAfterSeconds,
} from '@/src/lib/auth-error-codes';
import { requestOtp, setRole as setRoleApi, verifyOtp } from '@/src/lib/auth-client';
import { extractOtpCode, maskEmail } from '@/src/lib/otp-code';
import { shouldKeepFunnelAfterVerify } from '@/src/lib/funnel-retention';
import { safeBack } from '@/src/lib/safe-back';
import { LEGAL_DOC_VERSIONS } from '@/src/shared/constants/legal';
import type { OtpVerifyInput } from '@/src/shared/dto/auth';
import { Roles } from '@/src/shared/enums';
import { clearFunnel, getFunnel } from '@/src/store/funnel';
import { usePrelaunchRole } from '@/src/store/prelaunchRoleContext';
import { markRoleConfirmed, setSession } from '@/src/store/session';

// =============================================================================
// Code verify — ON-SET Phase 3 restyle; email code since 2026-11-02.
// -----------------------------------------------------------------------------
// KEPT (load-bearing, plan §1): 6-digit code, hidden autofill TextInput
// (one-time-code: iOS offers codes from Mail in the QuickType bar, Android
// its autofill), auto-submit at 6 digits, resend flow, and the setSession →
// setRole → markRoleConfirmed ordering (no new JWT is issued by /auth/role —
// markRoleConfirmed patches the local pair or index.tsx bounces the user back
// to /role forever).
//
// Email-specific: masked address in the copy, a Paste button (the code often
// arrives in another app), Arabic-Indic digits accepted, the resend timer
// follows the server's cooldown, and SIGNUP_REQUIRED — a correct code for an
// address with no account — goes to signup with the still-valid code instead
// of creating an account silently. A `code` param (that continuation) is
// submitted on arrival. Signup mode carries the funnel's fullName + versioned
// consent so the account and its consent rows are created in one write.
// =============================================================================

const CODE_LENGTH = 6;
const RESEND_SECONDS = 30;
const KEYPAD_KEY_HEIGHT = 56; // spec: digit keys ≥54pt tall
const KEYPAD_BACKSPACE = '⌫';
// 3×4 keypad grid; '' renders an invisible spacer cell.
const KEYPAD_ROWS: string[][] = [
  ['1', '2', '3'],
  ['4', '5', '6'],
  ['7', '8', '9'],
  ['', '0', KEYPAD_BACKSPACE],
];

// Directional isolates — keep the address and "0:30" LTR inside Arabic copy.
const LRI = '⁦';
const PDI = '⁩';

function formatCountdown(totalSeconds: number): string {
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = String(totalSeconds % 60).padStart(2, '0');
  return `${minutes}:${seconds}`;
}

export default function VerifyScreen() {
  const { t, i18n } = useTranslation();
  const theme = useTheme(i18n.language === 'en' ? 'en' : 'ar');
  const router = useRouter();
  const { email, mode, code: codeParam } = useLocalSearchParams<{
    email: string;
    mode?: string;
    code?: string;
  }>();
  const { role: prelaunchRole } = usePrelaunchRole();

  const [code, setCode] = useState(() => extractOtpCode(codeParam ?? ''));
  const [submitting, setSubmitting] = useState(false);
  const [resending, setResending] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(RESEND_SECONDS);
  const inputRef = useRef<TextInputInstance>(null);
  const toast = useToast();

  useEffect(() => {
    const timer = setInterval(() => {
      setSecondsLeft((s) => (s > 0 ? s - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (code.length === CODE_LENGTH) {
      void onSubmit(code);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [code]);

  const boxes = useMemo(() => Array.from({ length: CODE_LENGTH }), []);

  async function buildVerifyInput(value: string): Promise<OtpVerifyInput> {
    const base: OtpVerifyInput = { email: email!, code: value };
    if (mode !== 'signup') return base;
    // Signup mode: attach fullName + versioned consent from the funnel store
    // so the server records UserConsent atomically with the user upsert.
    // If the funnel was cleared (storage wiped mid-funnel), DEGRADE to a
    // plain login verify — never block verification on missing metadata.
    const funnel = await getFunnel();
    const fullName = funnel.fullName.trim();
    if (fullName.length < 2) return base;
    return {
      ...base,
      signup: {
        fullName,
        consent: {
          termsVersion: LEGAL_DOC_VERSIONS.TERMS,
          privacyVersion: LEGAL_DOC_VERSIONS.PRIVACY,
          locale: i18n.language === 'en' ? 'en' : 'ar',
        },
      },
    };
  }

  async function onSubmit(value: string) {
    if (submitting || !email) return;
    setSubmitting(true);
    try {
      const input = await buildVerifyInput(value);
      const pair = await verifyOtp(input);
      await setSession(pair);

      // Q2.4 (P-12, T-31): a signup attempt against an already-registered
      // address upserts into the EXISTING account rather than creating a new
      // one — the typed name, chosen role card and consent are silently
      // ignored server-side. `isNewAccount === false` is the only signal
      // that happened; tell the user plainly and continue as a login.
      // `undefined` (any other endpoint, or an older server) is treated as
      // unknown — never assumed true or false.
      if (mode === 'signup' && pair.isNewAccount === false) {
        toast.showInfo(t('auth.verify.alreadyRegistered'), {
          id: 'otp-existing-account',
        });
      }
      // A new talent's funnel (categories, skills, stage name) is still
      // needed by the onboarding wizard, which clears it once the profile
      // is saved. Every other outcome clears it now, so a stale funnel
      // never resurfaces on the next signup from this device.
      const funnel = await getFunnel();
      if (
        !shouldKeepFunnelAfterVerify({
          mode,
          isNewAccount: pair.isNewAccount,
          acct: funnel.acct,
        })
      ) {
        await clearFunnel();
      }

      // Auto-confirm role if the user picked one on the welcome screen. This
      // skips the redundant /role screen for the common path. If setRole
      // fails for any reason, app/index.tsx will redirect to /role for a
      // manual retry — non-fatal here.
      //
      // Critical: after setRoleApi succeeds, the JWT in local storage is
      // STILL the pre-setRole one (no new JWT is issued by the API). If we
      // skip markRoleConfirmed, app/index.tsx reads pair.user.roleConfirmed
      // = false and bounces to /role, AND probeProfile short-circuits to
      // 'missing', so a returning user with an existing profile gets pushed
      // through onboarding again — which then 409s on submit. The
      // markRoleConfirmed helper updates the local pair + re-probes profile.
      //
      // Phase 3: accountType always rides along — the welcome screen only
      // offers Adult (TALENT) and Agent (PRODUCER); KID_TALENT is
      // unreachable until the Phase 10 guardian flow.
      if (prelaunchRole && !pair.user.roleConfirmed) {
        try {
          await setRoleApi({
            role: prelaunchRole,
            accountType:
              prelaunchRole === Roles.TALENT ? 'ADULT_TALENT' : 'AGENT_CLIENT',
          });
          markRoleConfirmed(prelaunchRole);
        } catch {
          /* swallow — user will land on /role to retry */
        }
      }

      router.replace('/');
    } catch (err) {
      // Right code, no account: collect name + consent, keep the code.
      if (isAuthError(err, AUTH_ERROR_CODES.SignupRequired)) {
        router.replace({ pathname: '/auth/signup', params: { email, code: value } });
        return;
      }
      toast.showError(t(authErrorCopyKey(err)), { id: 'otp-verify' });
      setCode('');
      inputRef.current?.focus();
    } finally {
      setSubmitting(false);
    }
  }

  async function onResend() {
    if (resending || secondsLeft > 0 || !email) return;
    setResending(true);
    try {
      await requestOtp({ email, locale: i18n.language === 'en' ? 'en' : 'ar' });
      setSecondsLeft(RESEND_SECONDS);
      setCode('');
    } catch (err) {
      // The server's cooldown wins over our timer when they disagree.
      const wait = retryAfterSeconds(err);
      if (wait !== null) setSecondsLeft(wait);
      toast.showError(t(authErrorCopyKey(err)), { id: 'otp-resend' });
    } finally {
      setResending(false);
    }
  }

  async function onPaste() {
    if (submitting) return;
    const pasted = extractOtpCode(await Clipboard.getStringAsync());
    if (pasted) setCode(pasted);
  }

  // Keypad handlers write the SAME state atom as the hidden autofill input.
  // Pressables never take text focus, so SMS autofill keeps working.
  const pressDigit = (digit: string) => {
    if (submitting) return;
    setCode((c) => (c.length >= CODE_LENGTH ? c : c + digit));
  };
  const pressBackspace = () => {
    if (submitting) return;
    setCode((c) => c.slice(0, -1));
  };

  const backTarget = mode === 'signup' ? '/auth/signup' : '/auth/login';

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <SafeAreaView style={{ flex: 1 }}>
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{
            flexGrow: 1,
            paddingHorizontal: space[5],
            paddingTop: space[5],
            paddingBottom: space[8],
          }}
        >
          {/* "Change email" pops back to signup/login — a11y label matches
              the visible label. No FunnelHeader here: the language pill's
              bundle reload would drop the email/mode route params. */}
          <Pressable
            onPress={() => safeBack(router, backTarget as never)}
            hitSlop={12}
            accessibilityRole="button"
            accessibilityLabel={t('auth.verify.change')}
          >
            <Text variant="label" tone="secondary">
              {t('auth.verify.change')}
            </Text>
          </Pressable>

          <View style={{ height: space[6] }} />

          <Stack gap={3}>
            <Text variant="display" tone="primary">
              {t('auth.verify.title6')}
            </Text>
            <Text variant="body" tone="secondary">
              {t('auth.verify.sub6', { email: LRI + maskEmail(email) + PDI })}
            </Text>
          </Stack>

          <View style={{ height: space[6] }} />

          {/* Forced-LTR island: code boxes + keypad. Digits read 1-2-3 left
              to right in BOTH locales; the active box tracks input length. */}
          <View style={{ direction: 'ltr' }}>
            <Pressable onPress={() => inputRef.current?.focus()}>
              <View style={{ flexDirection: 'row', gap: space[2], justifyContent: 'center' }}>
                {boxes.map((_, i) => (
                  <OtpBox
                    key={i}
                    index={i}
                    char={code[i] ?? ''}
                    active={i === code.length}
                    pulsing={submitting}
                    theme={theme}
                  />
                ))}
              </View>
            </Pressable>

            <View style={{ height: space[6] }} />

            <View style={{ gap: space[2] }}>
              {KEYPAD_ROWS.map((row, rowIdx) => (
                <View key={rowIdx} style={{ flexDirection: 'row', gap: space[2] }}>
                  {row.map((key, colIdx) => (
                    <KeypadKey
                      key={colIdx}
                      label={key}
                      theme={theme}
                      onPress={
                        key === KEYPAD_BACKSPACE
                          ? pressBackspace
                          : key
                            ? () => pressDigit(key)
                            : undefined
                      }
                    />
                  ))}
                </View>
              ))}
            </View>
          </View>

          {/* Hidden input keeps code autofill alive (one-time-code).
              iOS delivers oneTimeCode autofill ONLY via the QuickType bar
              above the system keyboard, so suppressing the keyboard there
              would kill one-tap fill (review finding) — iOS gets the
              system number pad on focus and the custom keypad remains the
              fallback once it's dismissed. Android's autofill dropdown is
              IME-independent, so the designed keypad stays exclusive. */}
          <TextInput
            ref={inputRef}
            autoFocus
            showSoftInputOnFocus={Platform.OS !== 'ios'}
            value={code}
            onChangeText={(v) => setCode(extractOtpCode(v))}
            keyboardType="number-pad"
            textContentType="oneTimeCode"
            autoComplete="one-time-code"
            // No maxLength: a pasted sentence must reach extractOtpCode
            // whole; the stored value is capped at six digits there.
            style={{
              position: 'absolute',
              opacity: 0,
              height: 1,
              width: 1,
              fontSize: typography.scale.body.size,
            }}
          />

          <View style={{ flex: 1 }} />

          <Stack gap={4} align="center" style={{ paddingTop: space[6] }}>
            <Button
              label={t('auth.verify.continue')}
              variant="primary"
              size="lg"
              fullWidth
              disabled={code.length !== CODE_LENGTH}
              loading={submitting}
              onPress={() => onSubmit(code)}
            />
            <Pressable
              onPress={onPaste}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel={t('auth.verify.paste')}
            >
              <Text variant="label" tone="accent" weight="600">
                {t('auth.verify.paste')}
              </Text>
            </Pressable>
            {secondsLeft > 0 ? (
              <Text variant="caption" tone="tertiary">
                {t('auth.verify.resendIn', {
                  time: LRI + formatCountdown(secondsLeft) + PDI,
                })}
              </Text>
            ) : (
              <Pressable onPress={onResend} hitSlop={8}>
                <Text variant="label" tone="accent" weight="600">
                  {resending ? '…' : t('auth.verify.resend')}
                </Text>
              </Pressable>
            )}
            <Text variant="caption" tone="tertiary" align="center">
              {t('auth.verify.checkSpam')}
            </Text>
          </Stack>
        </ScrollView>
      </SafeAreaView>
    </View>
  );
}

// Single OTP digit box. The active box (index == current input length) gets
// a 2pt violet border. While `pulsing`, boxes scale up and back with an
// index stagger so the row animates as a wave — signals the network
// round-trip without spinner clutter.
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

// Keypad key — digits are elevated surface cards (radius 16, soft shadow);
// the backspace is a flat chip; the blank cell is an invisible spacer.
function KeypadKey({
  label,
  onPress,
  theme,
}: {
  label: string;
  onPress?: () => void;
  theme: Theme;
}) {
  if (!label) return <View style={{ flex: 1 }} />;
  const isBackspace = label === KEYPAD_BACKSPACE;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [
        {
          flex: 1,
          height: KEYPAD_KEY_HEIGHT,
          borderRadius: radius.md,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: isBackspace ? theme.chip : theme.surface,
          transform: [{ scale: pressed ? 0.96 : 1 }],
        },
        !isBackspace && {
          shadowColor: theme.shadow.sm,
          shadowOpacity: 1,
          shadowRadius: 8,
          shadowOffset: { width: 0, height: 2 },
          elevation: 2,
        },
      ]}
    >
      <Text
        variant="h2"
        weight="600"
        compact
        tone={isBackspace ? 'secondary' : 'primary'}
      >
        {label}
      </Text>
    </Pressable>
  );
}
