import { Redirect, useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { LanguageButton } from '@/src/components/FunnelHeader';
import { Wordmark } from '@/src/components/Wordmark';
import { Button, FormMessage, Stack, Text } from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { MIN_TOUCH_TARGET, space } from '@/src/design/tokens';
import { AUTH_NOTICES, AUTH_ROUTES } from '@/src/lib/auth-routes';
import { AUTH_NOTICE_COPY, authNoticeFromParam, joinRoleParam } from '@/src/lib/post-auth';
import { useSignedOutScreenGuard } from '@/src/lib/route-guard';
import type { SignupRole } from '@/src/lib/signup-flow';
import { Roles } from '@/src/shared/enums';

// =============================================================================
// Welcome — the signed-out entry (the join / sign-in redesign, 2026-12-17):
// after the intro photos, and where every signed-out bounce lands. The ON-SET
// logo and "Casting in Egypt, in one app.", then Join as talent (amber, the
// one primary), Join as producer (grey) and "Already have an account? Sign
// in". The language toggle (العربية / English) is in the top corner; it is
// the app's own switch (setAppLocale), the same one Settings uses.
// -----------------------------------------------------------------------------
// An Apple or Google sign-in that found no account comes back here with
// `notice=noAccount`, said in one line above the buttons.
// A signed-in user who lands here by deep link goes to the root gate.
// =============================================================================

const WELCOME_NOTICES = [AUTH_NOTICES.NoAccount] as const;

export default function WelcomeScreen() {
  const { t, i18n } = useTranslation();
  const theme = useTheme(i18n.language === 'en' ? 'en' : 'ar');
  const router = useRouter();
  const params = useLocalSearchParams<{ notice?: string }>();
  const notice = authNoticeFromParam(params.notice, WELCOME_NOTICES);
  const access = useSignedOutScreenGuard();
  // The design-system Button does not swallow a second press, and a push
  // takes a frame to cover this screen: without the latch a fast double tap
  // opens two screens. It is released when the screen has focus again.
  const opening = useRef(false);
  useFocusEffect(
    useCallback(() => {
      opening.current = false;
    }, []),
  );

  if (access.kind === 'wait') return <View style={{ flex: 1, backgroundColor: theme.bg }} />;
  if (access.kind === 'redirect') return <Redirect href={access.href as never} />;

  const go = (href: Parameters<typeof router.push>[0]) => {
    if (opening.current) return;
    opening.current = true;
    // The notice was about the last attempt; the next screen starts clean.
    if (notice) router.setParams({ notice: undefined });
    router.push(href);
  };
  const join = (role: SignupRole) =>
    go({ pathname: AUTH_ROUTES.Join, params: { role: joinRoleParam(role) } } as never);

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <SafeAreaView style={{ flex: 1 }}>
        <View
          style={{
            flexDirection: 'row',
            justifyContent: 'flex-end',
            paddingHorizontal: space[4],
            minHeight: MIN_TOUCH_TARGET,
          }}
        >
          <LanguageButton />
        </View>

        <ScrollView
          contentContainerStyle={{
            flexGrow: 1,
            justifyContent: 'center',
            alignItems: 'center',
            paddingHorizontal: space[4],
            paddingVertical: space[6],
          }}
        >
          <Stack gap={3} style={{ alignItems: 'center' }}>
            <Wordmark />
            <Text variant="title2" align="center">
              {t('auth.welcome.tagline')}
            </Text>
          </Stack>
        </ScrollView>

        <View style={{ paddingHorizontal: space[4], paddingTop: space[3], paddingBottom: space[4] }}>
          <Stack gap={3}>
            {notice ? (
              <FormMessage message={t(AUTH_NOTICE_COPY[notice].key)} tone={AUTH_NOTICE_COPY[notice].tone} />
            ) : null}
            <Button
              label={t('auth.welcome.joinTalent')}
              variant="primary"
              size="lg"
              fullWidth
              onPress={() => join(Roles.TALENT)}
            />
            <Button
              label={t('auth.welcome.joinProducer')}
              variant="secondary"
              size="lg"
              fullWidth
              onPress={() => join(Roles.PRODUCER)}
            />
            <Pressable
              onPress={() => go(AUTH_ROUTES.SignIn as never)}
              accessibilityRole="button"
              accessibilityLabel={t('auth.welcome.signInLink')}
              style={{ minHeight: MIN_TOUCH_TARGET, justifyContent: 'center', alignSelf: 'center' }}
            >
              {({ pressed }) => (
                <Text variant="label" tone={pressed ? 'secondary' : 'primary'} align="center">
                  {t('auth.welcome.signInLink')}
                </Text>
              )}
            </Pressable>
          </Stack>
        </View>
      </SafeAreaView>
    </View>
  );
}
