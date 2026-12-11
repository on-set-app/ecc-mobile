import { useLocalSearchParams, useNavigation, useRouter } from 'expo-router';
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
import { Button, Stack, Text, useConfirmSheet, useToast } from '@/src/design/components';
import { WithPageIllustration } from '@/src/design/illustrations/PageIllustration';
import { useTheme, type Theme } from '@/src/design/theme';
import { MIN_TOUCH_TARGET, radius, space, typography } from '@/src/design/tokens';
import {
  ACCOUNT_EXISTS_CHOICES,
  accountExistsCopy,
  accountExistsFromError,
  draftPlanAfterAccountExists,
  signInRetryFailure,
  signInRetryInput,
  type AccountExistsState,
} from '@/src/lib/account-exists';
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
import { enterSignedIn } from '@/src/lib/sign-out';
import { LEGAL_DOC_VERSIONS } from '@/src/shared/constants/legal';
import type { OtpVerifyInput, TokenPair } from '@/src/shared/dto/auth';
import { Roles } from '@/src/shared/enums';
import { clearFunnel, getFunnel } from '@/src/store/funnel';
import { clearPrelaunchRole } from '@/src/store/prelaunchRole';
import { usePrelaunchRole } from '@/src/store/prelaunchRoleContext';
import { markRoleConfirmed, setSession } from '@/src/store/session';

// =============================================================================
// Enter code (A-07) — email code since 2026-11-02; ON-SET 2 restyle (pilot
// A-07): Back, title, masked address with "Change email", six boxes, Paste
// and the resend timer on one line, the spam hint, one Confirm at the bottom.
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
//
// ACCOUNT_EXISTS (round 4, A1) — a correct code with a signup block for an
// address that already has a finished account: the server keeps the code
// valid and changes nothing. A sheet says so and offers "Sign in" (the same
// code again, no signup block, sign-up draft discarded) or "Use another
// email" (back to email entry, draft kept). src/lib/account-exists.ts holds
// the state logic.
// =============================================================================

const CODE_LENGTH = 6;
const RESEND_SECONDS = 30;
const OTP_BOX_HEIGHT = 56;
const OTP_BOX_MAX_WIDTH = 52;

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
  const navigation = useNavigation();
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
  const confirmSheet = useConfirmSheet();
  // A failed "Sign in" from the ACCOUNT_EXISTS sheet, shown under the boxes.
  const [signInError, setSignInError] = useState<string | null>(null);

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

  // Session + funnel + role card + route, shared by an ordinary verify and
  // the ACCOUNT_EXISTS "Sign in" (`existingAccount`), which is a plain login
  // whatever mode the screen was opened in.
  async function completeSignIn(pair: TokenPair, existingAccount: boolean) {
    const draft = existingAccount
      ? draftPlanAfterAccountExists(ACCOUNT_EXISTS_CHOICES.SignIn)
      : null;
    await setSession(pair);

    // Q2.4 (P-12, T-31): a signup attempt against an already-registered
    // address upserts into the EXISTING account rather than creating a new
    // one — the typed name, chosen role card and consent are silently
    // ignored server-side. `isNewAccount === false` is the only signal
    // that happened; tell the user plainly and continue as a login.
    // `undefined` (any other endpoint, or an older server) is treated as
    // unknown — never assumed true or false.
    if (!existingAccount && mode === 'signup' && pair.isNewAccount === false) {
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
      draft?.clearFunnel ||
      !shouldKeepFunnelAfterVerify({
        mode,
        isNewAccount: pair.isNewAccount,
        acct: funnel.acct,
      })
    ) {
      await clearFunnel();
    }
    // The role card picked on Welcome belonged to the abandoned sign-up.
    if (draft?.clearPrelaunchRole) {
      try {
        await clearPrelaunchRole();
      } catch {
        /* best-effort — it is never applied below either */
      }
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
    if (prelaunchRole && !pair.user.roleConfirmed && (draft?.applyPrelaunchRole ?? true)) {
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

    enterSignedIn(navigation, router);
  }

  function showAccountExists(state: AccountExistsState, value: string) {
    const copy = accountExistsCopy(state);
    // No cancel row: the contract gives the sheet two actions. A scrim tap
    // leaves the code in the boxes, and Confirm brings the sheet back.
    confirmSheet.show({
      title: t(copy.titleKey),
      message: copy.messageKey ? t(copy.messageKey) : undefined,
      actions: [
        {
          label: t('auth.accountExists.signIn'),
          variant: 'primary',
          onPress: () => void onSignInExisting(value),
        },
        {
          label: t('auth.accountExists.useAnotherEmail'),
          variant: 'secondary',
          // Back to email entry; the sign-up draft stays for the next try.
          onPress: () => safeBack(router, backTarget as never),
        },
      ],
    });
  }

  // "Sign in" on the sheet: the same, still-valid code as a plain login.
  async function onSignInExisting(value: string) {
    if (submitting || !email) return;
    setSubmitting(true);
    setSignInError(null);
    try {
      const pair = await verifyOtp(signInRetryInput(email, value));
      await completeSignIn(pair, true);
    } catch (err) {
      const failure = signInRetryFailure(err);
      setSignInError(t(failure.errorKey));
      if (failure.clearCode) {
        setCode('');
        inputRef.current?.focus();
      }
    } finally {
      setSubmitting(false);
    }
  }

  async function onSubmit(value: string) {
    if (submitting || !email) return;
    setSubmitting(true);
    setSignInError(null);
    try {
      const input = await buildVerifyInput(value);
      const pair = await verifyOtp(input);
      await completeSignIn(pair, false);
    } catch (err) {
      // Right code, no account: collect name + consent, keep the code.
      if (isAuthError(err, AUTH_ERROR_CODES.SignupRequired)) {
        router.replace({ pathname: '/auth/signup', params: { email, code: value } });
        return;
      }
      // Right code, but the address already has an account: ask, and keep
      // the code (the server did not consume it) for "Sign in".
      const existing = accountExistsFromError(err);
      if (existing) {
        showAccountExists(existing, value);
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

  // The user's own edit of the code (typed or pasted) answers the failed
  // "Sign in": its error goes. Clearing the boxes after that failure does not.
  function onCodeEdited(next: string) {
    setSignInError(null);
    setCode(next);
  }

  async function onPaste() {
    if (submitting) return;
    const pasted = extractOtpCode(await Clipboard.getStringAsync());
    if (pasted) onCodeEdited(pasted);
  }

  const backTarget = mode === 'signup' ? '/auth/signup' : '/auth/login';

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <SafeAreaView style={{ flex: 1 }}>
        {/* Back only: the code screen is one step, the language button lives
            on the screens before it. */}
        <FunnelHeader onBack={() => safeBack(router, backTarget as never)} />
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
              {/* "Change email" pops back to signup/login — a11y label matches
                  the visible label. */}
              <Pressable
                onPress={() => safeBack(router, backTarget as never)}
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

            {signInError ? (
              <Text variant="footnote" tone="danger" accessibilityLiveRegion="polite">
                {signInError}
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
            disabled={code.length !== CODE_LENGTH}
            loading={submitting}
            onPress={() => onSubmit(code)}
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
