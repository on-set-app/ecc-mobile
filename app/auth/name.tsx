import { Redirect, Stack as RouterStack, useFocusEffect, useNavigation, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { BackHandler } from 'react-native';

import { Button, FormCard, FormCardInput, FormMessage } from '@/src/design/components';
import { updateMyName } from '@/src/lib/auth-client';
import { SIGNED_OUT_ENTRY_ROUTE } from '@/src/lib/auth-routes';
import { cleanFullName, fullNameIssue } from '@/src/lib/password-auth';
import { nameSaveOutcome, nameStepVariant } from '@/src/lib/post-auth';
import { FULL_NAME_MAX_LENGTH } from '@/src/shared/dto/auth';
import { enterSignedIn, signOutToWelcome } from '@/src/lib/sign-out';
import { clearFunnel, getFunnel, patchFunnel } from '@/src/store/funnel';
import { setSessionFullName, useSession } from '@/src/store/session';
import { AuthScreen } from '@/src/screens/auth/AuthScreen';

// =============================================================================
// Your name (A-05; minimal layout 2026-12-22) — /auth/name, after an Apple
// or Google sign-up that brought no name (B1: Create account types the name
// with the email and password; useAuthFinish opens this step otherwise).
// The title and one line, one card with Full name, then Continue. The
// account and session exist already, so Sign out (top end) is the only way
// out: no Back, and Android's back does nothing.
// -----------------------------------------------------------------------------
// Continue saves the name (2-120 characters) with PATCH /me. It also stays in
// the sign-up draft, which the talent's profile wizard reads for the display
// name. A server deployed before PATCH /me (404/405/501) lets the user on
// (nameSaveOutcome); any other failure is the one form message above the
// button and Continue retries. Then the root gate goes on: Choose your
// account, then the role's onboarding. After a first Apple sign-up the server
// has already filled the name Apple gave, and the field starts with it.
// The root gate also opens this step for a session whose name is still null
// (the app was closed here), so the step cannot be skipped for good.
// =============================================================================

const PERSIST_DEBOUNCE_MS = 400;

export default function NameStepScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const navigation = useNavigation();
  const session = useSession();

  const [hydrated, setHydrated] = useState(false);
  const [fullName, setFullName] = useState('');
  const [nameTouched, setNameTouched] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const inFlight = useRef(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  // The server refused the name itself (400): said under the field.
  const [nameRefused, setNameRefused] = useState(false);

  // The draft holds a name Apple gave or one typed before (the app closed in
  // between). The role comes from the session, which outlives the draft.
  useEffect(() => {
    void getFunnel().then((draft) => {
      if (draft.fullName) setFullName(draft.fullName);
      setHydrated(true);
    });
  }, []);

  // Debounced persist so leaving mid-typing can't lose the name. Gated on
  // `hydrated` so the initial empty state never clobbers a stored one.
  useEffect(() => {
    if (!hydrated) return;
    const handle = setTimeout(() => {
      void patchFunnel({ fullName: fullName.trim() });
    }, PERSIST_DEBOUNCE_MS);
    return () => clearTimeout(handle);
  }, [hydrated, fullName]);

  // Signed in already: Android's back must not return to the signed-out
  // screens. Sign out is the way back.
  useFocusEffect(
    useCallback(() => {
      const sub = BackHandler.addEventListener('hardwareBackPress', () => true);
      return () => sub.remove();
    }, []),
  );

  if (session.status !== 'signed-in') return <Redirect href={SIGNED_OUT_ENTRY_ROUTE as never} />;

  const nameIssue = fullNameIssue(fullName);
  const nameValid = nameIssue === null;
  // A producer's draft is cleared once the session holds the name. An
  // account whose role is not confirmed yet keeps it: /role asks next.
  const isProducer = nameStepVariant(session.pair.user) === 'producer';

  async function onContinue() {
    if (!nameValid || inFlight.current) return;
    inFlight.current = true;
    setSubmitting(true);
    setSubmitError(null);
    try {
      const name = cleanFullName(fullName);
      await patchFunnel({ fullName: name });
      try {
        await updateMyName({ fullName: name });
      } catch (error) {
        const outcome = nameSaveOutcome(error);
        if (outcome === 'invalid') {
          setNameRefused(true);
          return;
        }
        if (outcome === 'retry') {
          setSubmitError(t('auth.name.saveFailed'));
          return;
        }
      }
      // The gate reads the stored session's name: with it, no more name
      // step. A name an older server could not take (no PATCH /me) stays
      // there through later token refreshes (mergeIncomingPair).
      await setSessionFullName(name);
      // Only the talent's profile wizard reads the draft (and clears it).
      // Nothing reads a producer's once the session holds the name.
      if (isProducer) await clearFunnel();
      enterSignedIn(navigation, router);
    } catch {
      setSubmitError(t('auth.name.saveFailed'));
    } finally {
      inFlight.current = false;
      setSubmitting(false);
    }
  }

  const nameError = nameRefused
    ? t('auth.name.refused')
    : nameTouched && nameIssue
      ? t(nameIssue.key, nameIssue.params)
      : undefined;

  return (
    <AuthScreen
      title={t('auth.name.title')}
      lead={t('auth.name.lead')}
      actions={
        <Button
          variant="secondary"
          size="sm"
          label={t('common.signOut')}
          onPress={() => void signOutToWelcome(router)}
        />
      }
    >
      <RouterStack.Screen options={{ gestureEnabled: false }} />
      <FormCard>
        <FormCardInput
          label={t('auth.signUp.fullName')}
          placeholder={t('auth.signUp.fullNamePh')}
          value={fullName}
          onChangeText={(next) => {
            setFullName(next);
            setSubmitError(null);
            setNameRefused(false);
          }}
          onBlur={() => setNameTouched(true)}
          onSubmitEditing={() => void onContinue()}
          returnKeyType="done"
          autoComplete="name"
          textContentType="name"
          maxLength={FULL_NAME_MAX_LENGTH}
          readOnly={submitting}
          error={nameError}
        />
      </FormCard>
      <FormMessage message={submitError} />
      <Button
        label={t('common.continue')}
        variant="primary"
        size="lg"
        fullWidth
        loading={submitting}
        disabled={!nameValid}
        onPress={() => void onContinue()}
      />
    </AuthScreen>
  );
}
