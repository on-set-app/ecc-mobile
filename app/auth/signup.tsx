import { Redirect, Stack as RouterStack, useFocusEffect, useNavigation, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { BackHandler, KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import FunnelHeader, { useSignupSteps } from '@/src/components/FunnelHeader';
import { Button, FormMessage, Input, Stack, Text } from '@/src/design/components';
import { WithPageIllustration } from '@/src/design/illustrations/PageIllustration';
import { useTheme } from '@/src/design/theme';
import { space } from '@/src/design/tokens';
import { updateMyName } from '@/src/lib/auth-client';
import { SIGNED_OUT_ENTRY_ROUTE } from '@/src/lib/auth-routes';
import { fullNameIssue } from '@/src/lib/password-auth';
import { nameSaveOutcome, nameStepFinish } from '@/src/lib/post-auth';
import { FULL_NAME_MAX_LENGTH } from '@/src/shared/dto/auth';
import { enterSignedIn, signOutToWelcome } from '@/src/lib/sign-out';
import { Roles } from '@/src/shared/enums';
import { clearFunnel, getFunnel, patchFunnel } from '@/src/store/funnel';
import { setSessionFullName, useSession } from '@/src/store/session';

// =============================================================================
// Your name (A-05) — the step right after a new account is made (2026-12-17:
// after Apple, Google or Sign up with email; useAuthFinish opens it). The
// full name, and for talent the optional stage name. The account and session
// exist already, so the bar offers Sign out instead of Back.
// -----------------------------------------------------------------------------
// Continue saves the name (2-120 characters) with PATCH /me. It also stays in
// the sign-up draft, which the talent's profile wizard reads for the display
// and stage names. A server deployed before PATCH /me (404/405/501) lets the
// user on (nameSaveOutcome); any other failure is said above the button and
// Continue retries. Then the root gate opens the role's onboarding. After a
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
  const steps = useSignupSteps('account');

  const [hydrated, setHydrated] = useState(false);
  const [fullName, setFullName] = useState('');
  const [nameTouched, setNameTouched] = useState(false);
  const [stageName, setStageName] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const inFlight = useRef(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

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
  // subtitle, stage name), so a producer never sees the talent variant.
  const isTalent = hydrated && session.pair.user.role !== Roles.PRODUCER;
  const isProducer = hydrated && session.pair.user.role === Roles.PRODUCER;

  async function onContinue() {
    if (!nameValid || inFlight.current) return;
    inFlight.current = true;
    setSubmitting(true);
    setSubmitError(null);
    try {
      const name = fullName.trim();
      await patchFunnel({
        fullName: name,
        stageName: stageName.trim() ? stageName.trim() : undefined,
      });
      let saved = true;
      try {
        await updateMyName({ fullName: name });
      } catch (error) {
        if (nameSaveOutcome(error) === 'retry') {
          setSubmitError(t('auth.name.saveFailed'));
          return;
        }
        saved = false;
      }
      // The gate reads the stored session's name: with it, no more name step.
      await setSessionFullName(name);
      // Only the talent's profile wizard reads the draft (and clears it); a
      // producer's goes once the server has the name.
      if (nameStepFinish({ saved, isProducer }).clearFunnel) await clearFunnel();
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
        <FunnelHeader
          onSignOut={() => void signOutToWelcome(router)}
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
                maxLength={FULL_NAME_MAX_LENGTH}
                error={nameTouched && nameIssue ? t(nameIssue.key, nameIssue.params) : undefined}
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
        </KeyboardAvoidingView>
      </SafeAreaView>
    </View>
  );
}
