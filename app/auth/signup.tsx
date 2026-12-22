import { useLocalSearchParams, useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { type ScrollViewInstance } from 'react-native';

import { ConsentCheckbox } from '@/src/components/ConsentCheckbox';
import { Button, FormMessage, Input, Stack, Text, TickBox } from '@/src/design/components';
import { useFormErrors } from '@/src/design/use-form-errors';
import { passwordSignUp } from '@/src/lib/auth-client';
import { AUTH_NOTICES, AUTH_ROUTES, SIGNED_OUT_ENTRY_ROUTE } from '@/src/lib/auth-routes';
import {
  SIGN_UP_FIELDS,
  cleanFullName,
  fullNameIssue,
  parsedEmail,
  signUpErrorPlacement,
  signUpFormIssues,
  signUpTicksIssueKey,
  type SignUpField,
} from '@/src/lib/password-auth';
import { AUTH_NOTICE_COPY, authNoticeFromParam } from '@/src/lib/post-auth';
import { safeBack } from '@/src/lib/safe-back';
import { AGE_CONFIRMATION_VERSION, LEGAL_DOC_VERSIONS } from '@/src/shared/constants/legal';
import { FULL_NAME_MAX_LENGTH, LOGIN_EMAIL_MAX_LENGTH } from '@/src/shared/dto/auth';
import { AuthScreen } from '@/src/screens/auth/AuthScreen';
import { OrDivider } from '@/src/screens/auth/OrDivider';
import { PasswordInput } from '@/src/screens/auth/PasswordInput';
import { ReferralCodeField } from '@/src/screens/auth/ReferralCodeField';
import { SocialButtons, useSocialAvailability, type SocialProvider } from '@/src/screens/auth/SocialButtons';
import { AUTH_FINISH_ERROR_KEY, useAuthFinish } from '@/src/screens/auth/useAuthFinish';
import { useLocalizedIssues } from '@/src/screens/auth/use-localized-issues';
import { useReferralField } from '@/src/screens/auth/useReferralField';
import { useSocialSignIn } from '@/src/screens/auth/useSocialSignIn';

// =============================================================================
// Create account (B1) — /auth/signup. Back, "Create account", Continue with
// Apple / Google, an "or" divider, then full name, email, password (8–128,
// Show / Hide), the Referral code (optional; pre-filled from an invite
// link), and two ticks: "I agree to the Terms and the Privacy Policy" and
// "I am 18 or older". Both ticks are required, for the email form and for
// Apple / Google alike (no account is made without them); every
// sign-up sends them as `consent` with `ageConfirmationVersion`. Under them:
// a parent or guardian makes a child's account. Create account, then "Already
// have an account? Sign in".
//   * No type here: B1 asks it next (Choose your account), and the referral
//     code waits in the sign-up draft to go with Talent. It is not checked
//     on submit: the sign-up does not carry it, so an invalid code is caught
//     on Choose your account, where the field shows the refusal (B1 contract
//     §3.3).
//   * POST /auth/password/signup, then the name is saved (PATCH /me) and the
//     root gate opens Choose your account, then Verify email.
//   * EMAIL_IN_USE under the email, with "Sign in with this email";
//     WEAK_PASSWORD under the password (by its reason); anything else above
//     the button. Never a toast.
// `notice=noAccount`: an Apple / Google sign-in found no account.
// =============================================================================

const SIGN_UP_NOTICES = [AUTH_NOTICES.NoAccount] as const;

export default function CreateAccountScreen() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language === 'en' ? 'en' : 'ar';
  const router = useRouter();
  const params = useLocalSearchParams<{ notice?: string }>();
  const opening = authNoticeFromParam(params.notice, SIGN_UP_NOTICES);
  const available = useSocialAvailability();
  const social = useSocialSignIn({ intent: 'signup' });
  const { finish, hasPending, retryPending } = useAuthFinish();
  const referral = useReferralField({ isTalent: true, lang, persistToDraft: true, alwaysForTalent: true });
  const scrollRef = useRef<ScrollViewInstance>(null);

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [terms, setTerms] = useState(false);
  const [adult, setAdult] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const inFlight = useRef(false);
  const [notice, setNotice] = useState(opening ? t(AUTH_NOTICE_COPY[opening].key) : null);
  // EMAIL_IN_USE: the address Sign in opens with.
  const [signInEmail, setSignInEmail] = useState<string | null>(null);

  const nameIssue = fullNameIssue(fullName);
  const fieldIssues = useLocalizedIssues(signUpFormIssues({ email, password }));
  const errors: Partial<Record<SignUpField, string>> = {
    ...fieldIssues,
    ...(nameIssue ? { fullName: t(nameIssue.key, nameIssue.params) } : {}),
  };
  const form = useFormErrors<SignUpField>({
    order: SIGN_UP_FIELDS,
    errors,
    values: { fullName, email, password },
    scrollRef,
  });

  const anySocial = available.apple || available.google;
  const busy = submitting || social.busy !== null;

  /** Both ticks, or the line that says so (read out by VoiceOver). */
  const ticksOk = (): boolean => {
    const key = signUpTicksIssueKey({ terms, adult });
    if (key) form.setMessage(t(key));
    return key === null;
  };

  const openLegal = (tab: 'terms' | 'privacy') =>
    router.push({ pathname: AUTH_ROUTES.Legal, params: { tab, from: SIGNED_OUT_ENTRY_ROUTE } } as never);

  const onSocial = async (provider: SocialProvider) => {
    setNotice(null);
    form.setMessage(null);
    if (!ticksOk()) return;
    const failure = await social.run(provider);
    if (failure) form.setMessage(t(failure.key));
  };

  async function send(): Promise<void> {
    const address = parsedEmail(email);
    if (!address) return;
    let pair;
    try {
      pair = await passwordSignUp({
        email: address,
        password,
        consent: {
          termsVersion: LEGAL_DOC_VERSIONS.TERMS,
          privacyVersion: LEGAL_DOC_VERSIONS.PRIVACY,
          locale: lang,
          ageConfirmationVersion: AGE_CONFIRMATION_VERSION,
        },
      });
    } catch (error) {
      const placement = signUpErrorPlacement(error);
      if (placement.offerSignIn) setSignInEmail(address);
      const fields: Partial<Record<SignUpField, string>> = {};
      for (const field of SIGN_UP_FIELDS) {
        const key = placement.fields[field];
        if (key) fields[field] = t(key);
      }
      form.showServerErrors({ fields, message: placement.messageKey ? t(placement.messageKey) : null });
      return;
    }
    await finish(pair, { passwordSignUp: true, saveName: cleanFullName(fullName) });
  }

  async function onSubmit() {
    if (inFlight.current) return;
    setSignInEmail(null);
    setNotice(null);
    if (!hasPending()) {
      if (!form.validate()) return;
      if (!ticksOk()) return;
    }
    inFlight.current = true;
    setSubmitting(true);
    form.setMessage(null);
    try {
      // The account was made and only storing the session failed: finish
      // that instead of signing up again (EMAIL_IN_USE).
      if (hasPending()) await retryPending();
      else await send();
    } catch {
      form.setMessage(t(AUTH_FINISH_ERROR_KEY));
    } finally {
      inFlight.current = false;
      setSubmitting(false);
    }
  }

  return (
    <AuthScreen
      title={t('auth.signUp.title')}
      onBack={() => safeBack(router, SIGNED_OUT_ENTRY_ROUTE as never)}
      scrollRef={scrollRef}
      footer={
        <>
          <Button
            label={t('auth.form.createAccount')}
            variant="primary"
            size="lg"
            fullWidth
            loading={submitting}
            disabled={social.busy !== null}
            onPress={() => void onSubmit()}
          />
          <Stack gap={1} style={{ alignItems: 'center' }}>
            <Text variant="footnote" tone="secondary" align="center">
              {t('auth.signUp.haveAccount')}
            </Text>
            <Button
              label={t('auth.signIn.cta')}
              variant="ghost"
              size="sm"
              onPress={() => router.replace(AUTH_ROUTES.SignIn as never)}
            />
          </Stack>
        </>
      }
    >
      <FormMessage message={notice} tone="notice" />

      {anySocial ? (
        <Stack gap={4}>
          <SocialButtons
            available={available}
            busy={social.busy}
            disabled={submitting}
            onPress={(provider) => void onSocial(provider)}
          />
          <OrDivider label={t('auth.signIn.or')} />
        </Stack>
      ) : null}

      <Stack gap={4}>
        <Input
          ref={form.inputRef('fullName')}
          // E2E (e2e/flows): the field has no placeholder or label of its own to select by.
          testID="signup-full-name"
          label={t('auth.signUp.fullName')}
          value={fullName}
          onChangeText={setFullName}
          onBlur={() => form.blur('fullName')}
          autoComplete="name"
          textContentType="name"
          returnKeyType="next"
          readOnly={submitting}
          maxLength={FULL_NAME_MAX_LENGTH}
          error={form.errorFor('fullName')}
        />
        <Input
          ref={form.inputRef('email')}
          label={t('auth.emailLabel')}
          value={email}
          onChangeText={setEmail}
          onBlur={() => form.blur('email')}
          placeholder={t('auth.emailPh')}
          keyboardType="email-address"
          textContentType="username"
          autoComplete="email"
          autoCapitalize="none"
          autoCorrect={false}
          returnKeyType="next"
          // Addresses are LTR even inside the Arabic layout.
          style={{ writingDirection: 'ltr' }}
          readOnly={submitting}
          maxLength={LOGIN_EMAIL_MAX_LENGTH}
          error={form.errorFor('email')}
        />
        {signInEmail ? (
          <Button
            label={t('auth.signUp.signInInstead')}
            variant="ghost"
            size="sm"
            onPress={() => router.replace({ pathname: AUTH_ROUTES.SignIn, params: { email: signInEmail } } as never)}
          />
        ) : null}
        <PasswordInput
          ref={form.inputRef('password')}
          purpose="new"
          label={t('auth.form.password')}
          value={password}
          onChangeText={setPassword}
          onBlur={() => form.blur('password')}
          returnKeyType="next"
          readOnly={submitting}
          helper={t('auth.form.passwordHint')}
          error={form.errorFor('password')}
        />
        <ReferralCodeField field={referral} disabled={busy} />
      </Stack>

      <Stack gap={1}>
        <ConsentCheckbox
          checked={terms}
          onToggle={() => setTerms((on) => !on)}
          lead={t('auth.signUp.terms.lead')}
          termsLabel={t('auth.legal.terms')}
          joiner={t('auth.signUp.terms.joiner')}
          privacyLabel={t('auth.legal.privacy')}
          tail={t('auth.legal.end')}
          onOpenTerms={() => openLegal('terms')}
          onOpenPrivacy={() => openLegal('privacy')}
        />
        <TickBox checked={adult} onToggle={() => setAdult((on) => !on)} label={t('auth.signUp.adult')} />
        <Text variant="footnote" tone="secondary">
          {t('auth.signUp.childNote')}
        </Text>
      </Stack>

      <FormMessage ref={form.messageRef()} message={form.message} />
    </AuthScreen>
  );
}
