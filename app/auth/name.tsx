import { Redirect, Stack as RouterStack, useFocusEffect, useNavigation, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { BackHandler, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  Button,
  FormMessage,
  HeaderTextButton,
  Input,
  KeyboardAvoider,
  Stack,
  Text,
} from '@/src/design/components';
import { WithPageIllustration } from '@/src/design/illustrations/PageIllustration';
import { useTheme } from '@/src/design/theme';
import { MIN_TOUCH_TARGET, space } from '@/src/design/tokens';
import { updateMyName } from '@/src/lib/auth-client';
import { SIGNED_OUT_ENTRY_ROUTE } from '@/src/lib/auth-routes';
import { cleanFullName, fullNameIssue } from '@/src/lib/password-auth';
import { nameSaveOutcome, nameStepVariant } from '@/src/lib/post-auth';
import { FULL_NAME_MAX_LENGTH } from '@/src/shared/dto/auth';
import { enterSignedIn, signOutToWelcome } from '@/src/lib/sign-out';
import { clearFunnel, getFunnel, patchFunnel } from '@/src/store/funnel';
import { setSessionFullName, useSession } from '@/src/store/session';

// =============================================================================
// Your name (A-05) — /auth/name, after an Apple or Google sign-up that
// brought no name (B1: Create account types the name with the email and
// password; useAuthFinish opens this step otherwise). The full name, and for
// talent the optional stage name. The account and session
// exist already, so the bar offers Sign out instead of Back.
// -----------------------------------------------------------------------------
// Continue saves the name (2-120 characters) with PATCH /me. It also stays in
// the sign-up draft, which the talent's profile wizard reads for the display
// and stage names. A server deployed before PATCH /me (404/405/501) lets the
// user on (nameSaveOutcome); any other failure is said above the button and
// Continue retries. Then the root gate goes on: Choose your account, then
// the role's onboarding. After a
// first Apple sign-up the server has already filled the name Apple gave, and
// the field starts with it.
// The root gate also opens this step for a session whose name is still null
// (the app was closed here), so the step cannot be skipped for good.
// =============================================================================

const PERSIST_DEBOUNCE_MS = 400;

export default function NameStepScreen() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language === 'en' ? 'en' : 'ar';
  const theme = useTheme(lang);
  const router = useRouter();
  const navigation = useNavigation();
  const session = useSession();

  const [hydrated, setHydrated] = useState(false);
  const [fullName, setFullName] = useState('');
  const [nameTouched, setNameTouched] = useState(false);
  const [stageName, setStageName] = useState('');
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
  // Until the draft is read nothing role-specific is drawn (step bar,
  // subtitle, stage name). An account whose role is not confirmed yet gets
  // the neutral step: /role asks next.
  const variant = nameStepVariant(session.pair.user);
  const isTalent = hydrated && variant === 'talent';
  const isProducer = hydrated && variant === 'producer';

  async function onContinue() {
    if (!nameValid || inFlight.current) return;
    inFlight.current = true;
    setSubmitting(true);
    setSubmitError(null);
    try {
      const name = cleanFullName(fullName);
      await patchFunnel({
        fullName: name,
        stageName: stageName.trim() ? stageName.trim() : undefined,
      });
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

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <RouterStack.Screen options={{ gestureEnabled: false }} />
      <SafeAreaView style={{ flex: 1 }}>
        {/* The account exists, so the way out is Sign out. No step bar and
            no language switch: the language is changed in Settings. */}
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            minHeight: MIN_TOUCH_TARGET,
            paddingHorizontal: space[4],
          }}
        >
          <HeaderTextButton label={t('common.signOut')} onPress={() => void signOutToWelcome(router)} />
        </View>
        <KeyboardAvoider>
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
                  setNameRefused(false);
                }}
                onBlur={() => setNameTouched(true)}
                autoComplete="name"
                textContentType="name"
                maxLength={FULL_NAME_MAX_LENGTH}
                error={
                  nameRefused
                    ? t('auth.name.refused')
                    : nameTouched && nameIssue
                      ? t(nameIssue.key, nameIssue.params)
                      : undefined
                }
              />

              {/* A stage name is a performer's thing: the producer path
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

              <FormMessage message={submitError} />
            </Stack>
          </ScrollView>

          <View style={{ paddingHorizontal: space[4], paddingTop: space[3], paddingBottom: space[4] }}>
            <Button
              label={t('common.continue')}
              variant="primary"
              size="lg"
              fullWidth
              loading={submitting}
              disabled={!nameValid}
              onPress={() => void onContinue()}
            />
          </View>
        </KeyboardAvoider>
      </SafeAreaView>
    </View>
  );
}
