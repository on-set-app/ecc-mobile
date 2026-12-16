import { Redirect, useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { LanguageButton } from '@/src/components/FunnelHeader';
import { Wordmark } from '@/src/components/Wordmark';
import { Button, Stack, Text } from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { MIN_TOUCH_TARGET, space } from '@/src/design/tokens';
import { AUTH_INTENTS, AUTH_ROUTES, type AuthIntent } from '@/src/lib/auth-routes';
import { useSignedOutScreenGuard } from '@/src/lib/route-guard';

// =============================================================================
// Signed-out entry (2026-12-16, owner feedback on build 17.1) — the screen
// after the intro photos, and where every signed-out bounce lands: the
// wordmark, one line, and a clear choice. Sign up is the primary action,
// Sign in the secondary one.
// -----------------------------------------------------------------------------
// Each button opens the email screen in that intent. The intent only words
// the screens that follow: both paths are email → code, and the verify
// answer decides (signup-flow.ts) — an existing address on Sign up signs in,
// an unknown one on Sign in moves into sign-up.
//
// /welcome was this app's first entry screen (a carousel and two role
// cards), then a redirect to the email screen; the route is the entry again.
// A signed-in user who lands here by deep link goes to the root gate.
// =============================================================================

export default function SignedOutEntryScreen() {
  const { t, i18n } = useTranslation();
  const theme = useTheme(i18n.language === 'en' ? 'en' : 'ar');
  const router = useRouter();
  const access = useSignedOutScreenGuard();
  // The design-system Button does not swallow a second press, and a push
  // takes a frame to cover this screen: without the latch a fast double tap
  // opens two email screens. It is released when the screen has focus again.
  const opening = useRef(false);
  useFocusEffect(
    useCallback(() => {
      opening.current = false;
    }, []),
  );

  if (access.kind === 'wait') return <View style={{ flex: 1, backgroundColor: theme.bg }} />;
  if (access.kind === 'redirect') return <Redirect href={access.href as never} />;

  const open = (intent: AuthIntent) => {
    if (opening.current) return;
    opening.current = true;
    router.push({ pathname: AUTH_ROUTES.Email, params: { intent } });
  };

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <SafeAreaView style={{ flex: 1 }}>
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            paddingHorizontal: space[4],
            minHeight: MIN_TOUCH_TARGET,
          }}
        >
          <Wordmark />
          <LanguageButton />
        </View>

        <ScrollView
          contentContainerStyle={{
            flexGrow: 1,
            justifyContent: 'center',
            paddingHorizontal: space[4],
            paddingVertical: space[6],
          }}
        >
          <Stack gap={2}>
            <Text variant="title1" accessibilityRole="header">
              {t('auth.entry.title')}
            </Text>
            <Text variant="callout" tone="secondary">
              {t('auth.entry.sub')}
            </Text>
          </Stack>
        </ScrollView>

        <View style={{ paddingHorizontal: space[4], paddingTop: space[3], paddingBottom: space[4] }}>
          <Stack gap={3}>
            <Button
              label={t('auth.entry.signUp')}
              variant="primary"
              size="lg"
              fullWidth
              onPress={() => open(AUTH_INTENTS.SignUp)}
            />
            <Button
              label={t('auth.entry.signIn')}
              variant="secondary"
              size="lg"
              fullWidth
              onPress={() => open(AUTH_INTENTS.SignIn)}
            />
          </Stack>
        </View>
      </SafeAreaView>
    </View>
  );
}
