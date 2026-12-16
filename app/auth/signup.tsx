import { Redirect, useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import FunnelHeader, { useSignupSteps } from '@/src/components/FunnelHeader';
import { Button, FormMessage, Input, Stack, Text } from '@/src/design/components';
import { WithPageIllustration } from '@/src/design/illustrations/PageIllustration';
import { useTheme } from '@/src/design/theme';
import { space } from '@/src/design/tokens';
import { accountExistsFromError } from '@/src/lib/account-exists';
import { authErrorCopyKey } from '@/src/lib/auth-error-codes';
import { requestOtp, verifyOtp } from '@/src/lib/auth-client';
import {
  AUTH_ROUTES,
  SIGNED_OUT_ENTRY_ROUTE,
  VERIFY_MODES,
  intentParams,
} from '@/src/lib/auth-routes';
import { safeBack } from '@/src/lib/safe-back';
import { signOutToWelcome } from '@/src/lib/sign-out';
import {
  CODE_SOURCES,
  SIGN_IN_COMPLETION_ERROR_KEY,
  SIGNUP_STEPS,
  codeScreenAfterNewCodeRequest,
  hasSignupTicket,
  isSignInCompletionError,
  nextStepAfterVerify,
  signupBlockFromDraft,
  verifyOutcomeFromError,
} from '@/src/lib/signup-flow';
import { ReferralCodeField } from '@/src/screens/auth/ReferralCodeField';
import { isReferralRoleError, useAuthCompletion } from '@/src/screens/auth/useAuthCompletion';
import { useReferralField } from '@/src/screens/auth/useReferralField';
import { LEGAL_DOC_VERSIONS } from '@/src/shared/constants/legal';
import { getFunnel, patchFunnel, type FunnelAccountChoice } from '@/src/store/funnel';

// =============================================================================
// Your name (A-05) — what is left of "Create account" (round 4 set 2): the
// full name, and for talent the optional stage name. The email was entered
// first and its code is already checked; consent was ticked on the
// account-type screen. Reached only from there, with `email` + `code`.
// -----------------------------------------------------------------------------
// "Create account" is the last verify: the same code again, now WITH the
// `signup` block (name + the consent versions from the draft). Then
// POST /auth/role and the root gate, which opens the chosen role's
// onboarding.
//   * ACCOUNT_EXISTS (set 1) — the address got an account meanwhile: the
//     sheet, "Sign in" / "Use another email".
//   * OTP_EXPIRED / OTP_INVALID — the code died while the user was reading:
//     a new one is sent and the code screen asks for it. Role, consent and
//     name stay in the draft, so that screen finishes the sign-up itself.
//   * anything else — a line under the fields; the code is still good.
// Talent referral program (docs/referral/CONTRACT.md): a talent's form has one
// more field, Referral code — required while the server switch is on, hidden
// otherwise, and revealed if POST /auth/role answers REFERRAL_CODE_REQUIRED.
// A refused code (or a disposable address) is said under the field / form;
// the account already exists then, so the button redoes the role call only.
// =============================================================================

const MIN_NAME_LENGTH = 2;
const PERSIST_DEBOUNCE_MS = 400;

export default function SignupNameScreen() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language === 'en' ? 'en' : 'ar';
  const theme = useTheme(lang);
  const router = useRouter();
  const params = useLocalSearchParams<{ email?: string; code?: string; intent?: string }>();
  // Which entry button was pressed: passed on wherever this screen sends
  // the user back, so the Sign-in wording survives the detour.
  const intent = intentParams(params.intent);
  const ticket = hasSignupTicket(params);
  const email = params.email ?? '';
  const code = params.code ?? '';
  const steps = useSignupSteps('account');
  const { finish, hasPendingFinish, retryFinish, showAccountExists } = useAuthCompletion(email);

  const [acct, setAcct] = useState<FunnelAccountChoice>('adult');
  const [hydrated, setHydrated] = useState(false);
  const [fullName, setFullName] = useState('');
  const [nameTouched, setNameTouched] = useState(false);
  const [stageName, setStageName] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  // EMAIL_NOT_ALLOWED: this address can't join as talent; offer another one.
  const [emailBlocked, setEmailBlocked] = useState(false);

  // The draft says which role was picked, and restores a name typed before
  // (Back and forward, or the app closed in between).
  useEffect(() => {
    void getFunnel().then((draft) => {
      setAcct(draft.acct);
      if (draft.fullName) setFullName(draft.fullName);
      if (draft.stageName) setStageName(draft.stageName);
      setHydrated(true);
    });
  }, []);

  // Debounced persist so leaving mid-typing can't lose the name. Gated on
  // `hydrated` so the initial empty state never clobbers a stored one.
  useEffect(() => {
    if (!hydrated) return;
    const handle = setTimeout(() => {
      void patchFunnel({
        fullName: fullName.trim(),
        stageName: stageName.trim() ? stageName.trim() : undefined,
      });
    }, PERSIST_DEBOUNCE_MS);
    return () => clearTimeout(handle);
  }, [hydrated, fullName, stageName]);

  // Producers sign up exactly as before: the field is for talents only.
  const referral = useReferralField({
    isTalent: hydrated && acct !== 'agent',
    lang,
    persistToDraft: true,
  });

  if (!ticket) return <Redirect href={SIGNED_OUT_ENTRY_ROUTE as never} />;

  const nameValid = fullName.trim().length >= MIN_NAME_LENGTH;
  // The role comes from the draft: until it is read nothing role-specific
  // is drawn (step bar, subtitle, stage name), so a producer never sees the
  // talent variant flash by.
  const isTalent = hydrated && acct !== 'agent';
  const isProducer = hydrated && acct === 'agent';

  /** The code died: a new one, then the code screen finishes the sign-up. */
  async function reaskCode() {
    let requestError: unknown = null;
    try {
      await requestOtp({ email, locale: lang });
    } catch (err) {
      requestError = err;
    }
    // The code screen opens saying what happened: "we sent a new one" and
    // the resend timer only when one was sent.
    const screen = codeScreenAfterNewCodeRequest(requestError);
    router.push({
      pathname: AUTH_ROUTES.Verify,
      params: {
        email,
        mode: VERIFY_MODES.Signup,
        ...intent,
        notice: screen.notice,
        wait: String(screen.resendWaitSeconds),
      },
    });
  }

  async function onSubmit() {
    if (!nameValid || submitting) return;
    if (!referral.validateForSubmit()) return;
    setSubmitting(true);
    setSubmitError(null);
    setEmailBlocked(false);
    try {
      // The code screen may finish the sign-up too: it reads the field here.
      await patchFunnel({ referralCode: referral.code || undefined });
      // The account was made and only storing the session failed: finish
      // that instead of verifying a consumed code again.
      if (hasPendingFinish()) {
        await retryFinish();
        return;
      }
      const draft = await patchFunnel({
        fullName: fullName.trim(),
        stageName: stageName.trim() ? stageName.trim() : undefined,
      });
      const block = signupBlockFromDraft(draft, email, lang, LEGAL_DOC_VERSIONS);
      if (!block.ok) {
        // No consent on record for this address: back to where it is taken.
        if (block.route === AUTH_ROUTES.AccountType) {
          router.replace({
            pathname: AUTH_ROUTES.AccountType,
            params: { email, code, ...intent },
          });
        }
        return;
      }
      try {
        const pair = await verifyOtp({ email, code, signup: block.signup });
        await finish(pair, { signupSent: true, stayOnReferralError: true });
      } catch (err) {
        if (isSignInCompletionError(err) || isReferralRoleError(err)) throw err;
        const step = nextStepAfterVerify({
          outcome: verifyOutcomeFromError(err),
          signupSent: true,
          codeSource: CODE_SOURCES.Carried,
        });
        const existing = accountExistsFromError(err);
        if (step === SIGNUP_STEPS.AccountExistsSheet && existing) {
          showAccountExists(existing, code, {
            onBusy: setSubmitting,
            onFailed: (errorKey) => setSubmitError(t(errorKey)),
          });
        } else if (step === SIGNUP_STEPS.ReaskCode) {
          await reaskCode();
        } else {
          setSubmitError(t(authErrorCopyKey(err)));
        }
      }
    } catch (err) {
      if (isReferralRoleError(err)) {
        // The account exists; the field (or the form) says why the role was
        // refused, and the button redoes that call alone.
        const note = referral.applyFailure(err.failure);
        if (note.tone === 'form' && 'key' in note) {
          setSubmitError(t(note.key));
          setEmailBlocked(true);
        }
        return;
      }
      // Not a verify failure (those are handled above): the session or the
      // draft could not be stored. The code is not blamed; the button retries
      // (completion alone, when the account was already made).
      setSubmitError(t(SIGN_IN_COMPLETION_ERROR_KEY));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <SafeAreaView style={{ flex: 1 }}>
        <FunnelHeader
          onBack={() => safeBack(router, SIGNED_OUT_ENTRY_ROUTE as never)}
          steps={isTalent ? steps : undefined}
        />
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={{ flex: 1 }}
        >
          <ScrollView
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{
              paddingHorizontal: space[4],
              paddingTop: space[5],
              paddingBottom: space[6],
              gap: space[6],
            }}
          >
            <WithPageIllustration kind="stage-door">
              <Stack gap={1}>
                <Text variant="title1" accessibilityRole="header">
                  {t('auth.signup.title')}
                </Text>
                {isTalent || isProducer ? (
                  <Text variant="callout" tone="secondary">
                    {isTalent ? t('auth.signup.subTalent') : t('auth.signup.subProducer')}
                  </Text>
                ) : null}
              </Stack>
            </WithPageIllustration>

            <Stack gap={4}>
              <Input
                label={t('auth.signup.fullName')}
                value={fullName}
                onChangeText={(next) => {
                  setFullName(next);
                  setSubmitError(null);
                }}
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

              {/* A stage name is a performer's thing: the producer/agent path
                  never shows it (pilot A-05). */}
              {isTalent ? (
                <Input
                  label={t('auth.signup.stageName')}
                  value={stageName}
                  onChangeText={setStageName}
                  placeholder={t('auth.signup.stagePh')}
                  maxLength={80}
                  helper={t('auth.signup.stageHelp')}
                />
              ) : null}

              {/* Talents only, while required (or revealed by the server). */}
              <ReferralCodeField field={referral} disabled={submitting} />

              {/* A failed "Create account": under the fields, in the flow. */}
              <FormMessage message={submitError} />
              {emailBlocked ? (
                <Button
                  label={t('auth.accountExists.useAnotherEmail')}
                  variant="secondary"
                  size="md"
                  onPress={() => void signOutToWelcome(router)}
                />
              ) : null}
            </Stack>
          </ScrollView>

          <View
            style={{ paddingHorizontal: space[4], paddingTop: space[3], paddingBottom: space[4] }}
          >
            <Button
              label={t('auth.signup.ctaCreate')}
              variant="primary"
              size="lg"
              fullWidth
              loading={submitting}
              disabled={!nameValid}
              onPress={() => void onSubmit()}
            />
          </View>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </View>
  );
}
