import { useLocalSearchParams, useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { type ScrollViewInstance } from 'react-native';

import { ConsentCheckbox } from '@/src/components/ConsentCheckbox';
import { Button, FormCard, FormCardInput, FormMessage } from '@/src/design/components';
import { useFormErrors } from '@/src/design/use-form-errors';
import { passwordSignUp } from '@/src/lib/auth-client';
import { AUTH_NOTICES, AUTH_ROUTES, SIGNED_OUT_ENTRY_ROUTE } from '@/src/lib/auth-routes';
import type { ConsentLink } from '@/src/lib/consent-sentence';
import {
  SIGN_UP_FIELDS,
  cleanFullName,
  fullNameIssue,
  parsedEmail,
  signUpConsentIssueKey,
  signUpErrorPlacement,
  signUpFormIssues,
} from '@/src/lib/password-auth';
import { AUTH_NOTICE_COPY, authNoticeFromParam } from '@/src/lib/post-auth';
import { safeBack } from '@/src/lib/safe-back';
import { AGE_CONFIRMATION_VERSION, LEGAL_DOC_VERSIONS } from '@/src/shared/constants/legal';
import { FULL_NAME_MAX_LENGTH, LOGIN_EMAIL_MAX_LENGTH } from '@/src/shared/dto/auth';
import { AuthAlternatives } from '@/src/screens/auth/AuthAlternatives';
import { AuthScreen } from '@/src/screens/auth/AuthScreen';
import { PasswordInput } from '@/src/screens/auth/PasswordInput';
import { ReferralCodeRow } from '@/src/screens/auth/ReferralCodeField';
import { type SocialProvider, useSocialAvailability } from '@/src/screens/auth/SocialButtons';
import { AUTH_FINISH_ERROR_KEY, useAuthFinish } from '@/src/screens/auth/useAuthFinish';
import { useLocalizedIssues } from '@/src/screens/auth/use-localized-issues';
import { useReferralField } from '@/src/screens/auth/useReferralField';
import { useSocialSignIn } from '@/src/screens/auth/useSocialSignIn';

// =============================================================================
// Create account (B1; minimal layout 2026-12-22) — /auth/signup. Back,
// "Create account" and one grey line, then one card: Full
// name, Email, Password (Show / Hide, 8–128) and the Referral code
// (optional; pre-filled from an invite link). Under it the one consent tick,
// "I'm 18 or older and I agree to the Terms and the Privacy Policy." (the two
// documents link), then Continue. Near the bottom: "or continue with", Apple
// and Google, and "Already have an account? Sign in".
//   * The tick is required for the email form and for Apple / Google alike
//     (no account is made without it); every sign-up sends it as `consent`
//     with `ageConfirmationVersion`. It IS the agreement, so there is no
//     separate "By continuing…" line.
//   * No type here: B1 asks it next (Choose your account), and the referral
//     code waits in the sign-up draft to go with Talent. It is not checked
//     on submit: the sign-up does not carry it, so an invalid code is caught
//     on Choose your account, where the field shows the refusal (B1 contract
//     §3.3). The field stays on this card: Choose your account shows it only
//     when the server requires a code or refused one.
//   * POST /auth/password/signup, then the name is saved (PATCH /me) and the
//     root gate opens Choose your account, then Verify email.
//   * One message per problem: EMAIL_IN_USE under the email (and nothing
//     else), WEAK_PASSWORD under the password (by its reason), an unticked
//     box under the tick; anything that belongs to no field, and an Apple /
//     Google failure, is the one form message above Continue. Never a toast.
// `notice=noAccount`: an Apple / Google sign-in found no account.
// =============================================================================

const SIGN_UP_NOTICES = [AUTH_NOTICES.NoAccount] as const;

/** The card's fields and the tick, top to bottom: the order Continue checks them in. */
const FORM_FIELDS = [...SIGN_UP_FIELDS, 'consent'] as const;
type FormField = (typeof FORM_FIELDS)[number];
const CONSENT_ONLY: readonly FormField[] = ['consent'];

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
  const [agreed, setAgreed] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const inFlight = useRef(false);
  const [notice, setNotice] = useState(opening ? t(AUTH_NOTICE_COPY[opening].key) : null);

  const nameIssue = fullNameIssue(fullName);
  const consentIssue = signUpConsentIssueKey(agreed);
  const fieldIssues = useLocalizedIssues(signUpFormIssues({ email, password }));
  const errors: Partial<Record<FormField, string>> = {
    ...fieldIssues,
    ...(nameIssue ? { fullName: t(nameIssue.key, nameIssue.params) } : {}),
    ...(consentIssue ? { consent: t(consentIssue) } : {}),
  };
  const form = useFormErrors<FormField>({
    order: FORM_FIELDS,
    errors,
    values: { fullName, email, password, consent: agreed },
    scrollRef,
  });

  const busy = submitting || social.busy !== null;

  const openLegal = (tab: ConsentLink) =>
    router.push({ pathname: AUTH_ROUTES.Legal, params: { tab, from: SIGNED_OUT_ENTRY_ROUTE } } as never);

  const onSocial = async (provider: SocialProvider) => {
    setNotice(null);
    form.setMessage(null);
    // Apple and Google make the account too: the tick comes first.
    if (!form.validate(CONSENT_ONLY)) return;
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
      const fields: Partial<Record<FormField, string>> = {};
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
    setNotice(null);
    if (!hasPending() && !form.validate()) return;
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
      lead={t('auth.signUp.lead')}
      onBack={() => safeBack(router, SIGNED_OUT_ENTRY_ROUTE as never)}
      scrollRef={scrollRef}
      bottom={
        <AuthAlternatives
          available={available}
          busy={social.busy}
          disabled={submitting}
          onSocial={(provider) => void onSocial(provider)}
          switchPrompt={t('auth.signUp.haveAccount')}
          switchAction={t('auth.signIn.cta')}
          onSwitch={() => router.replace(AUTH_ROUTES.SignIn as never)}
        />
      }
    >
      <FormCard>
        <FormCardInput
          ref={form.inputRef('fullName')}
          // The backend's end-to-end tests find the field by this id.
          testID="signup-full-name"
          label={t('auth.signUp.fullName')}
          value={fullName}
          onChangeText={setFullName}
          onBlur={() => form.blur('fullName')}
          onSubmitEditing={() => form.focus('email')}
          autoComplete="name"
          textContentType="name"
          returnKeyType="next"
          readOnly={submitting}
          maxLength={FULL_NAME_MAX_LENGTH}
          error={form.errorFor('fullName')}
        />
        <FormCardInput
          ref={form.inputRef('email')}
          label={t('auth.emailLabel')}
          value={email}
          onChangeText={setEmail}
          onBlur={() => form.blur('email')}
          onSubmitEditing={() => form.focus('password')}
          placeholder={t('auth.emailPh')}
          keyboardType="email-address"
          textContentType="username"
          autoComplete="email"
          autoCapitalize="none"
          autoCorrect={false}
          returnKeyType="next"
          // Addresses are LTR even inside the Arabic layout.
          inputStyle={{ writingDirection: 'ltr' }}
          readOnly={submitting}
          maxLength={LOGIN_EMAIL_MAX_LENGTH}
          error={form.errorFor('email')}
        />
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
        {referral.visible ? <ReferralCodeRow field={referral} disabled={busy} /> : null}
      </FormCard>

      <ConsentCheckbox
        checked={agreed}
        onToggle={() => setAgreed((on) => !on)}
        sentence={t('auth.signUp.consent')}
        onOpen={openLegal}
        error={form.errorFor('consent')}
        errorRef={form.errorRef('consent')}
        fieldRef={form.fieldRef('consent')}
      />

      {/* The one form-level line: a refusal tied to no field, else the opening notice. */}
      <FormMessage
        ref={form.messageRef()}
        message={form.message ?? notice}
        tone={form.message ? 'danger' : 'notice'}
      />

      <Button
        label={t('common.continue')}
        variant="primary"
        size="lg"
        fullWidth
        loading={submitting}
        disabled={social.busy !== null}
        onPress={() => void onSubmit()}
      />
    </AuthScreen>
  );
}
