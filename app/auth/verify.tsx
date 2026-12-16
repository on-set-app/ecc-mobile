import { Redirect, useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  TextInput,
  type TextInputInstance,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as Clipboard from 'expo-clipboard';

import FunnelHeader from '@/src/components/FunnelHeader';
import { Button, FieldError, Stack, Text } from '@/src/design/components';
import { WithPageIllustration } from '@/src/design/illustrations/PageIllustration';
import { useTheme, type Theme } from '@/src/design/theme';
import { MIN_TOUCH_TARGET, radius, space, typography } from '@/src/design/tokens';
import { accountExistsFromError } from '@/src/lib/account-exists';
import { authErrorCopyKey, retryAfterSeconds } from '@/src/lib/auth-error-codes';
import { requestOtp, verifyOtp } from '@/src/lib/auth-client';
import {
  AUTH_ROUTES,
  SIGNED_OUT_ENTRY_ROUTE,
  VERIFY_MODES,
  VERIFY_NOTICES,
  authIntentFromParam,
  intentParams,
  verifyModeFromParam,
  type VerifyNotice,
} from '@/src/lib/auth-routes';
import { extractOtpCode, maskEmail } from '@/src/lib/otp-code';
import { safeBack } from '@/src/lib/safe-back';
import {
  CODE_SOURCES,
  OTP_RESEND_SECONDS,
  SIGN_IN_COMPLETION_ERROR_KEY,
  SIGNUP_STEPS,
  codeScreenAfterNewCodeRequest,
  isSignInCompletionError,
  nextStepAfterVerify,
  resendWaitFromParam,
  signupBlockFromDraft,
  verifyOutcomeFromError,
} from '@/src/lib/signup-flow';
import { goToEmailEntry, useAuthCompletion } from '@/src/screens/auth/useAuthCompletion';
import { LEGAL_DOC_VERSIONS } from '@/src/shared/constants/legal';
import type { OtpVerifyInput } from '@/src/shared/dto/auth';
import { getFunnel } from '@/src/store/funnel';

// =============================================================================
// Enter code (A-07) — email code since 2026-11-02; ON-SET 2 restyle (pilot
// A-07): Back, title, masked address with "Change email", six boxes, Paste
// and the resend timer on one line, the spam hint, one Confirm at the bottom.
// -----------------------------------------------------------------------------
// KEPT (load-bearing, plan §1): 6-digit code, hidden autofill TextInput
// (one-time-code: iOS offers codes from Mail in the QuickType bar, Android
// its autofill), auto-submit at 6 digits, resend flow, and the setSession →
// setRole → markRoleConfirmed ordering (now in useAuthCompletion).
//
// Email-specific: masked address in the copy, a Paste button (the code often
// arrives in another app), Arabic-Indic digits accepted, the resend timer
// follows the server's cooldown.
//
// Round 4 set 2 (email-first sign-up) — two modes (`mode` param):
//   * entry (default) — the first check, never with a `signup` block. The
//     server sorts the user, whichever entry button they pressed (`intent`,
//     passed through untouched): an existing account signs in (and never
//     sees the account-type screen); SIGNUP_REQUIRED — a correct code, no
//     account, the code stays usable — opens account type with the code in
//     hand.
//   * signup — the first code died at the last step (name), so a new one was
//     sent. This screen then finishes the sign-up itself: the typed code goes
//     out WITH the `signup` block built from the draft (role, consent, name
//     all kept).
//
// ACCOUNT_EXISTS (round 4 set 1, A1) stays as the race safety net: the sheet
// offers "Sign in" (the same code, no signup block) or "Use another email".
// Errors are a line under the boxes, never a toast.
// =============================================================================

const CODE_LENGTH = 6;
const OTP_BOX_HEIGHT = 56;
const OTP_BOX_MAX_WIDTH = 52;

// Directional isolates — keep the address and "0:30" LTR inside Arabic copy.
const LRI = '\u2066';
const PDI = '\u2069';

const NOTICE_KEYS: Record<VerifyNotice, string> = {
  [VERIFY_NOTICES.NewCodeSent]: 'auth.verify.newCodeSent',
  [VERIFY_NOTICES.CodeExpired]: 'auth.verify.expired',
  [VERIFY_NOTICES.CodeJustSent]: 'auth.errors.cooldown',
};

function noticeKeyFromParam(value: unknown): string | null {
  return typeof value === 'string' && value in NOTICE_KEYS
    ? NOTICE_KEYS[value as VerifyNotice]
    : null;
}

function formatCountdown(totalSeconds: number): string {
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = String(totalSeconds % 60).padStart(2, '0');
  return `${minutes}:${seconds}`;
}

export default function VerifyScreen() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language === 'en' ? 'en' : 'ar';
  const theme = useTheme(lang);
  const router = useRouter();
  const params = useLocalSearchParams<{
    email?: string;
    mode?: string;
    intent?: string;
    notice?: string;
    wait?: string;
  }>();
  const email = params.email;
  const mode = verifyModeFromParam(params.mode);
  const signupMode = mode === VERIFY_MODES.Signup;
  const { finish, hasPendingFinish, retryFinish, showAccountExists } = useAuthCompletion(email);

  const [code, setCode] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [resending, setResending] = useState(false);
  // `wait` comes with a replacement-code request that sent nothing (0) or
  // hit the server's cooldown; otherwise a code just went out.
  const [secondsLeft, setSecondsLeft] = useState(() => resendWaitFromParam(params.wait));
  const inputRef = useRef<TextInputInstance>(null);
  // Why the screen is asking (again), and the last failure: one line each
  // under the boxes. Typing answers a failure, so an edit clears it.
  const [noticeKey, setNoticeKey] = useState(() => noticeKeyFromParam(params.notice));
  const [error, setError] = useState<string | null>(null);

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

  if (!email) return <Redirect href={SIGNED_OUT_ENTRY_ROUTE as never} />;

  function clearCode() {
    setCode('');
    inputRef.current?.focus();
  }

  /**
   * The verify body. Entry mode never carries `signup`. Signup mode builds it
   * from the draft; a draft with a step missing (storage wiped) sends the
   * user to that step with this code instead of signing them up half-asked.
   */
  async function buildVerifyInput(value: string): Promise<OtpVerifyInput | null> {
    const base: OtpVerifyInput = { email: email!, code: value };
    if (!signupMode) return base;
    const block = signupBlockFromDraft(await getFunnel(), email!, lang, LEGAL_DOC_VERSIONS);
    if (!block.ok) {
      router.replace({
        pathname: block.route,
        params: { email: email!, code: value, ...intentParams(params.intent) },
      });
      return null;
    }
    return { ...base, signup: block.signup };
  }

  /**
   * The typed code is dead at the last step: send another. The line and the
   * resend timer say what happened — "we sent a new one" only when one went.
   */
  async function sendReplacementCode() {
    let requestError: unknown = null;
    try {
      await requestOtp({ email: email!, locale: lang });
    } catch (err) {
      requestError = err;
    }
    const screen = codeScreenAfterNewCodeRequest(requestError);
    setSecondsLeft(screen.resendWaitSeconds);
    setNoticeKey(NOTICE_KEYS[screen.notice]);
    clearCode();
  }

  async function onSubmit(value: string) {
    if (submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      // The code was already accepted and only storing the session failed:
      // Confirm finishes that, it does not verify a consumed code again.
      if (hasPendingFinish()) {
        await retryFinish();
        return;
      }
      const input = await buildVerifyInput(value);
      if (!input) return;
      const pair = await verifyOtp(input);
      await finish(pair, { signupSent: input.signup !== undefined });
    } catch (err) {
      if (isSignInCompletionError(err)) {
        // The verify succeeded; the code stays in the boxes for the retry.
        setNoticeKey(null);
        setError(t(SIGN_IN_COMPLETION_ERROR_KEY));
        return;
      }
      const step = nextStepAfterVerify({
        outcome: verifyOutcomeFromError(err),
        signupSent: signupMode,
        codeSource: CODE_SOURCES.Typed,
      });
      const existing = accountExistsFromError(err);
      if (step === SIGNUP_STEPS.AccountType) {
        // Right code, no account: account type next, the code kept for the
        // last step. Existing accounts never get here — they signed in above.
        router.replace({
          pathname: AUTH_ROUTES.AccountType,
          // The entry button that was pressed: Sign in gets a line there
          // saying why it is now a sign-up (accountTypeNoteKey).
          params: { email, code: value, ...intentParams(params.intent) },
        });
      } else if (step === SIGNUP_STEPS.AccountExistsSheet && existing) {
        showAccountExists(existing, value, {
          onBusy: setSubmitting,
          onFailed: (errorKey, codeIsDead) => {
            setError(t(errorKey));
            if (codeIsDead) clearCode();
          },
        });
      } else if (step === SIGNUP_STEPS.ReaskCode) {
        await sendReplacementCode();
      } else {
        setNoticeKey(null);
        setError(t(authErrorCopyKey(err)));
        clearCode();
      }
    } finally {
      setSubmitting(false);
    }
  }

  async function onResend() {
    if (resending || secondsLeft > 0) return;
    setResending(true);
    setError(null);
    try {
      await requestOtp({ email: email!, locale: lang });
      setSecondsLeft(OTP_RESEND_SECONDS);
      setCode('');
    } catch (err) {
      // The server's cooldown wins over our timer when they disagree.
      const wait = retryAfterSeconds(err);
      if (wait !== null) setSecondsLeft(wait);
      setError(t(authErrorCopyKey(err)));
    } finally {
      setResending(false);
    }
  }

  // The user's own edit of the code (typed or pasted) answers the last
  // failure: its line goes. Clearing the boxes after a failure does not.
  function onCodeEdited(next: string) {
    setError(null);
    setCode(next);
  }

  async function onPaste() {
    if (submitting) return;
    const pasted = extractOtpCode(await Clipboard.getStringAsync());
    if (pasted) onCodeEdited(pasted);
  }

  // Round 4 (F): Confirm stays enabled; pressed before all six digits are
  // in, it says so under the boxes and puts the cursor back in the code.
  function onConfirmPressed() {
    if (code.length !== CODE_LENGTH) {
      setError(t('auth.verify.incomplete', { length: CODE_LENGTH }));
      inputRef.current?.focus();
      return;
    }
    void onSubmit(code);
  }

  // Entry mode sits on the email screen; signup mode on the name step. The
  // fallback (no history: a deep link) is the signed-out entry.
  const goBack = () => safeBack(router, SIGNED_OUT_ENTRY_ROUTE as never);

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <SafeAreaView style={{ flex: 1 }}>
        {/* Back only: the code screen is one step, the language button lives
            on the screens before it. */}
        <FunnelHeader onBack={goBack} />
        {/* The system number pad opens on focus; keep Confirm above it. */}
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{
            paddingHorizontal: space[4],
            paddingTop: space[5],
            paddingBottom: space[6],
            gap: space[6],
          }}
        >
          <WithPageIllustration kind="envelope">
            <Stack gap={1}>
              <Text variant="title1" accessibilityRole="header">
                {t('auth.verify.title6')}
              </Text>
              <Text variant="callout" tone="secondary">
                {t('auth.verify.sub6', { email: LRI + maskEmail(email) + PDI })}
              </Text>
              {/* "Change email" pops back to email entry — a11y label matches
                  the visible label. */}
              <Pressable
                onPress={() => goToEmailEntry(router, authIntentFromParam(params.intent))}
                accessibilityRole="button"
                accessibilityLabel={t('auth.verify.change')}
                style={{ alignSelf: 'flex-start', minHeight: MIN_TOUCH_TARGET, justifyContent: 'center' }}
              >
                {({ pressed }) => (
                  <Text variant="label" tone={pressed ? 'secondary' : 'primary'}>
                    {t('auth.verify.change')}
                  </Text>
                )}
              </Pressable>
            </Stack>
          </WithPageIllustration>

          {/* Forced-LTR island: digits read 1-2-3 left to right in BOTH
              locales; the active box tracks input length. Tapping the row
              brings the system number pad back. */}
          <View style={{ gap: space[4] }}>
            <Pressable
              onPress={() => inputRef.current?.focus()}
              accessibilityRole="button"
              accessibilityLabel={t('auth.verify.title6')}
              style={{ direction: 'ltr', opacity: submitting ? 0.5 : 1 }}
            >
              <View style={{ flexDirection: 'row', gap: space[2], justifyContent: 'space-between' }}>
                {boxes.map((_, i) => (
                  <OtpBox
                    key={i}
                    char={code[i] ?? ''}
                    active={!submitting && i === code.length}
                    theme={theme}
                  />
                ))}
              </View>
            </Pressable>

            {error ? (
              <FieldError message={error} />
            ) : noticeKey ? (
              <Text variant="footnote" tone="secondary" accessibilityLiveRegion="polite">
                {t(noticeKey)}
              </Text>
            ) : null}

            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: space[3],
              }}
            >
              <Button
                label={t('auth.verify.paste')}
                variant="secondary"
                size="sm"
                disabled={submitting}
                onPress={() => void onPaste()}
              />
              {secondsLeft > 0 ? (
                <Text variant="footnote" tone="secondary" tabular>
                  {t('auth.verify.resendIn', {
                    time: LRI + formatCountdown(secondsLeft) + PDI,
                  })}
                </Text>
              ) : (
                <Pressable
                  onPress={() => void onResend()}
                  disabled={resending}
                  accessibilityRole="button"
                  accessibilityState={{ busy: resending }}
                  style={{ minHeight: MIN_TOUCH_TARGET, justifyContent: 'center' }}
                >
                  {({ pressed }) => (
                    <Text
                      variant="label"
                      tone={pressed || resending ? 'secondary' : 'primary'}
                    >
                      {t('auth.verify.resend')}
                    </Text>
                  )}
                </Pressable>
              )}
            </View>

            <Text variant="footnote" tone="secondary">
              {t('auth.verify.checkSpam')}
            </Text>
          </View>

          {/* Hidden input carries the typing and code autofill
              (one-time-code: iOS offers codes from Mail in the QuickType
              bar, Android its autofill). The system number pad is the
              keyboard on both platforms — the platform owns it (DESIGN.md);
              the old drawn keypad is gone. */}
          <TextInput
            ref={inputRef}
            autoFocus
            value={code}
            onChangeText={(v) => onCodeEdited(extractOtpCode(v))}
            keyboardType="number-pad"
            textContentType="oneTimeCode"
            autoComplete="one-time-code"
            accessibilityLabel={t('auth.verify.title6')}
            // No maxLength: a pasted sentence must reach extractOtpCode
            // whole; the stored value is capped at six digits there.
            style={{
              position: 'absolute',
              opacity: 0,
              height: 1,
              width: 1,
              fontSize: typography.scale.callout.size,
            }}
          />
        </ScrollView>

        <View style={{ paddingHorizontal: space[4], paddingTop: space[3], paddingBottom: space[4] }}>
          <Button
            label={t('auth.verify.continue')}
            variant="primary"
            size="lg"
            fullWidth
            loading={submitting}
            onPress={onConfirmPressed}
          />
        </View>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </View>
  );
}

// One code digit box: a field-styled cell. The active box (index == current
// input length) takes the focus ring; the rest the control outline.
function OtpBox({ char, active, theme }: { char: string; active: boolean; theme: Theme }) {
  return (
    <View
      style={{
        flex: 1,
        maxWidth: OTP_BOX_MAX_WIDTH,
        height: OTP_BOX_HEIGHT,
        borderRadius: radius.md,
        borderWidth: active ? 2 : 1.5,
        borderColor: active ? theme.focusRing : theme.borderControl,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: theme.surface,
      }}
    >
      <Text variant="title2" compact tabular maxFontSizeMultiplier={1.4}>
        {char}
      </Text>
    </View>
  );
}
