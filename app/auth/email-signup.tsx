import { Redirect, useLocalSearchParams, useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { KeyboardAvoidingView, Platform, ScrollView, View, type ScrollViewInstance } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import FunnelHeader from '@/src/components/FunnelHeader';
import { Button, FormMessage, Input, Stack, Text } from '@/src/design/components';
import { WithPageIllustration } from '@/src/design/illustrations/PageIllustration';
import { useTheme } from '@/src/design/theme';
import { space } from '@/src/design/tokens';
import { useFormErrors } from '@/src/design/use-form-errors';
import { passwordSignUp, talentDeviceId } from '@/src/lib/auth-client';
import { AUTH_ROUTES, SIGNED_OUT_ENTRY_ROUTE } from '@/src/lib/auth-routes';
import {
  EMAIL_PASSWORD_FIELDS,
  parsedEmail,
  signUpErrorPlacement,
  signUpFormIssues,
  type EmailPasswordField,
} from '@/src/lib/password-auth';
import { joinRoleParam, signupRoleFromParam } from '@/src/lib/post-auth';
import { joinSignupReferralCode, referralFailureNote } from '@/src/lib/referral-signup';
import { safeBack } from '@/src/lib/safe-back';
import { LEGAL_DOC_VERSIONS } from '@/src/shared/constants/legal';
import { LOGIN_EMAIL_MAX_LENGTH } from '@/src/shared/dto/auth';
import { getFunnel } from '@/src/store/funnel';
import { PasswordInput } from '@/src/screens/auth/PasswordInput';
import { AUTH_FINISH_ERROR_KEY, useAuthFinish } from '@/src/screens/auth/useAuthFinish';
import { useLocalizedIssues } from '@/src/screens/auth/use-localized-issues';

// =============================================================================
// Sign up with email (2026-12-17) — after "Continue with email" on the join
// screen (`role` param). Email, password (8 characters or more, Show / Hide)
// and Create account: POST /v1/auth/password/signup with the role,
// the talent's referral code (the join screen's field only: a code the talent
// cleared there is not sent), this install's id and the consent continuing gave. Then the name
// step (useAuthFinish).
//   * EMAIL_IN_USE under the email, with "Sign in with this email" (Sign in,
//     the address filled in); WEAK_PASSWORD under the password;
//   * a refused referral code above the button, with "Edit code" back to the
//     join screen where the field is;
//   * anything else above the button. Never a toast.
// =============================================================================

export default function EmailSignupScreen() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language === 'en' ? 'en' : 'ar';
  const theme = useTheme(lang);
  const router = useRouter();
  const params = useLocalSearchParams<{ role?: string }>();
  const role = signupRoleFromParam(params.role);
  const { finish, hasPending, retryPending } = useAuthFinish();
  const scrollRef = useRef<ScrollViewInstance>(null);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const inFlight = useRef(false);
  const [referralRefused, setReferralRefused] = useState(false);
  // EMAIL_IN_USE: the address Sign in opens with.
  const [signInEmail, setSignInEmail] = useState<string | null>(null);

  const errors = useLocalizedIssues(signUpFormIssues({ email, password }));
  const form = useFormErrors<EmailPasswordField>({
    order: EMAIL_PASSWORD_FIELDS,
    errors,
    values: { email, password },
    scrollRef,
  });

  if (!role) return <Redirect href={SIGNED_OUT_ENTRY_ROUTE as never} />;

  const editReferral = () => {
    if (router.canGoBack()) router.back();
    else router.replace({ pathname: AUTH_ROUTES.Join, params: { role: joinRoleParam(role) } } as never);
  };

  async function send(): Promise<void> {
    const address = parsedEmail(email);
    if (!address || !role) return;
    const draft = await getFunnel();
    const referralCode = joinSignupReferralCode({ role, fieldCode: draft.referralCode });
    const deviceId = await talentDeviceId(role);
    let pair;
    try {
      pair = await passwordSignUp({
        email: address,
        password,
        role,
        ...(referralCode ? { referralCode } : {}),
        ...(deviceId ? { deviceId } : {}),
        consent: {
          termsVersion: LEGAL_DOC_VERSIONS.TERMS,
          privacyVersion: LEGAL_DOC_VERSIONS.PRIVACY,
          locale: lang,
        },
      });
    } catch (error) {
      const placement = signUpErrorPlacement(error);
      if (placement.kind === 'referral') {
        const note = referralFailureNote(placement.failure, lang);
        setReferralRefused(placement.failure.kind !== 'emailNotAllowed');
        form.setMessage('text' in note ? note.text : t(note.key, note.params));
        return;
      }
      if (placement.offerSignIn) setSignInEmail(address);
      const fields: Partial<Record<EmailPasswordField, string>> = {};
      for (const field of EMAIL_PASSWORD_FIELDS) {
        const key = placement.fields[field];
        if (key) fields[field] = t(key);
      }
      form.showServerErrors({ fields, message: placement.messageKey ? t(placement.messageKey) : null });
      return;
    }
    await finish(pair, { passwordSignUp: true });
  }

  async function onSubmit() {
    if (inFlight.current) return;
    setReferralRefused(false);
    setSignInEmail(null);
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
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <SafeAreaView style={{ flex: 1 }}>
        <FunnelHeader onBack={() => safeBack(router, SIGNED_OUT_ENTRY_ROUTE as never)} />
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={{ flex: 1 }}
        >
          <ScrollView
            ref={scrollRef}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{
              paddingHorizontal: space[4],
              paddingTop: space[5],
              paddingBottom: space[6],
              gap: space[6],
            }}
          >
            <WithPageIllustration kind="envelope">
              <Text variant="title1" accessibilityRole="header">
                {t('auth.emailSignup.title')}
              </Text>
            </WithPageIllustration>

            <Stack gap={4}>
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
                  label={t('auth.emailSignup.signInInstead')}
                  variant="ghost"
                  size="sm"
                  onPress={() =>
                    router.replace({ pathname: AUTH_ROUTES.SignIn, params: { email: signInEmail } } as never)
                  }
                />
              ) : null}
              <PasswordInput
                ref={form.inputRef('password')}
                purpose="new"
                label={t('auth.form.password')}
                value={password}
                onChangeText={setPassword}
                onBlur={() => form.blur('password')}
                onSubmitEditing={() => void onSubmit()}
                returnKeyType="go"
                readOnly={submitting}
                helper={t('auth.form.passwordHint')}
                error={form.errorFor('password')}
              />
              <FormMessage
                ref={form.messageRef()}
                message={form.message}
                action={referralRefused ? { label: t('auth.form.editReferral'), onPress: editReferral } : undefined}
              />
            </Stack>
          </ScrollView>

          <View style={{ paddingHorizontal: space[4], paddingTop: space[3], paddingBottom: space[4] }}>
            <Button
              label={t('auth.form.createAccount')}
              variant="primary"
              size="lg"
              fullWidth
              loading={submitting}
              onPress={() => void onSubmit()}
            />
          </View>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </View>
  );
}
