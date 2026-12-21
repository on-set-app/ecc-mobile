import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { BackHandler, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button, Stack, Text } from '@/src/design/components';
import { WithPageIllustration } from '@/src/design/illustrations/PageIllustration';
import { useTheme } from '@/src/design/theme';
import { space } from '@/src/design/tokens';
import { planCopyKeys, planOf, planParam } from '@/src/lib/plan';
import { withAuthRoute } from '@/src/lib/route-guard';
import { useSession } from '@/src/store/session';

// =============================================================================
// Plan updated (contract B4) — the end of the plan change.
// -----------------------------------------------------------------------------
// Says which plan the account is on now and, once more, that nothing was
// charged; one way on, Done, back to the screen that opened Plan (Settings,
// or the producer's Account tab). This step replaced Confirm, so that screen
// is two below: Done dismisses this step and Plan. The Android back button
// does the same, and the swipe back is off, so nobody lands in the
// confirmation step that is done.
// =============================================================================

/** This step and Plan beneath it. */
const SCREENS_ABOVE_OPENER = 2;
const FALLBACK_HREF = '/settings';
const CONTENT_MAX_WIDTH = 360;

function PlanUpdatedScreen() {
  const { t } = useTranslation();
  const theme = useTheme();
  const router = useRouter();
  const session = useSession();
  const params = useLocalSearchParams<{ plan?: string }>();
  const plan = planParam(params.plan) ?? planOf(session.status === 'signed-in' ? session.pair.user : null);

  const done = useCallback(() => {
    if (router.canDismiss()) router.dismiss(SCREENS_ABOVE_OPENER);
    else router.replace(FALLBACK_HREF as never);
  }, [router]);

  useFocusEffect(
    useCallback(() => {
      const sub = BackHandler.addEventListener('hardwareBackPress', () => {
        done();
        return true;
      });
      return () => sub.remove();
    }, [done]),
  );

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <SafeAreaView style={{ flex: 1 }}>
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: space[6] }}>
          <WithPageIllustration kind="crew-pass" align="center" entrance>
            <Stack gap={3} style={{ alignItems: 'center', maxWidth: CONTENT_MAX_WIDTH }}>
              <Text variant="title2" align="center" accessibilityRole="header">
                {t('plan.updated.title')}
              </Text>
              <Text variant="callout" tone="secondary" align="center">
                {t('plan.updated.body', { plan: t(planCopyKeys(plan).name) })}
              </Text>
            </Stack>
          </WithPageIllustration>
        </View>
        <View style={{ paddingHorizontal: space[4], paddingVertical: space[3] }}>
          <Button label={t('common.done')} variant="primary" size="lg" fullWidth onPress={done} />
        </View>
      </SafeAreaView>
    </View>
  );
}

export default withAuthRoute(PlanUpdatedScreen);
