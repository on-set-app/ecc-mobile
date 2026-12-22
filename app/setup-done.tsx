import { Redirect, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { ProfileCheckState } from '@/src/components/ProfileCheckState';
import { Button, ScreenShell, Stack, SuccessMark, Text } from '@/src/design/components';
import { space } from '@/src/design/tokens';
import { SIGNED_OUT_ENTRY_ROUTE } from '@/src/lib/auth-routes';
import { homeHrefForRole } from '@/src/lib/route-access';
import { Roles } from '@/src/shared/enums';
import { clearTalentOnboarding } from '@/src/store/onboarding';
import { clearProducerOnboarding } from '@/src/store/producer-onboarding';
import { useSession } from '@/src/store/session';

// =============================================================================
// Account ready (the design's setupDone) — the end of the talent and the
// producer setup. The title with no Back (the setup is saved), the glass
// tick (it pops and draws once; still with Reduce Motion), "You're on set."
// and its line, and "Open ON-SET", which lands on the role's first tab:
// Today for a talent, Projects for a producer.
//
// Leaving it ends the setup for this account: the talent's stored step and
// the producer's marker are cleared, so the root gate stops sending the
// account here. Reached without a profile (an old link), the root gate
// decides instead.
// =============================================================================

const CONTENT_MAX_WIDTH = 340;

export default function SetupDoneScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const session = useSession();

  if (session.status === 'loading') return <ProfileCheckState />;
  if (session.status === 'signed-out') return <Redirect href={SIGNED_OUT_ENTRY_ROUTE as never} />;
  if (session.profileStatus === 'loading') return <ProfileCheckState />;
  if (session.profileStatus !== 'present') return <Redirect href="/" />;

  const role = session.pair.user.role;
  const open = () => {
    if (role === Roles.TALENT) clearTalentOnboarding();
    if (role === Roles.PRODUCER) clearProducerOnboarding();
    router.replace(homeHrefForRole(role) as never);
  };

  return (
    <ScreenShell>
      <View style={{ paddingHorizontal: space[4], paddingTop: space[2] }}>
        <Text variant="title1" accessibilityRole="header">
          {t('setup.done.title')}
        </Text>
      </View>
      <View
        style={{
          flex: 1,
          alignItems: 'center',
          justifyContent: 'center',
          paddingHorizontal: space[6],
          // Sits a little above the middle, as drawn.
          paddingBottom: space[16] * 2,
        }}
      >
        <Stack gap={5} style={{ alignItems: 'center', maxWidth: CONTENT_MAX_WIDTH, width: '100%' }}>
          <SuccessMark />
          <Stack gap={3} style={{ alignItems: 'center' }}>
            <Text variant="largeTitle" align="center">
              {t('setup.done.headline')}
            </Text>
            <Text variant="callout" tone="secondary" align="center">
              {t('setup.done.body')}
            </Text>
          </Stack>
          <Button label={t('setup.done.open')} variant="primary" size="lg" fullWidth onPress={open} />
        </Stack>
      </View>
    </ScreenShell>
  );
}
