import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { BackHandler, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button, Stack, Text } from '@/src/design/components';
import { CheckGlyph } from '@/src/design/icons/glyphs';
import { useTheme } from '@/src/design/theme';
import { radius, space } from '@/src/design/tokens';
import { withProducerRoute } from '@/src/lib/route-guard';

// =============================================================================
// Submitted (production round 1, decision 9) — the end of the wizard.
// -----------------------------------------------------------------------------
// Submitting used to replace the review step with the project detail, which
// left the producer four wizard screens deep with no obvious way home. This
// screen says what happens next and offers the two places worth going. Both
// leave the wizard stack behind: home pops back to the tabs, and "View
// project" pops back first and then opens the project, so Back from there
// lands on home rather than on a wizard step for a call that is now locked.
// =============================================================================

const HOME_HREF = '/(tabs)/projects';
const MARK_SIZE = 64;

function SubmittedScreen() {
  const { t, i18n } = useTranslation();
  const lang: 'en' | 'ar' = i18n.language === 'en' ? 'en' : 'ar';
  const theme = useTheme(lang);
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();

  const goHome = useCallback(() => {
    router.dismissTo(HOME_HREF as never);
  }, [router]);

  const viewProject = useCallback(() => {
    if (!id) {
      goHome();
      return;
    }
    if (router.canDismiss()) router.dismissAll();
    router.push({ pathname: '/projects/[id]', params: { id } } as never);
  }, [goHome, id, router]);

  // Android hardware back would walk back into the wizard of a project that
  // is now in review. Treat it as "home".
  useFocusEffect(
    useCallback(() => {
      const sub = BackHandler.addEventListener('hardwareBackPress', () => {
        goHome();
        return true;
      });
      return () => sub.remove();
    }, [goHome]),
  );

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <SafeAreaView style={{ flex: 1 }}>
        <View
          style={{
            flex: 1,
            alignItems: 'center',
            justifyContent: 'center',
            paddingHorizontal: space[6],
          }}
        >
          <Stack gap={3} style={{ alignItems: 'center', maxWidth: 360 }}>
            {/* A quiet ink check on a chip disc — the moment is "done", not
                a celebration (no hero art on a routine screen). */}
            <View
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
              style={{
                width: MARK_SIZE,
                height: MARK_SIZE,
                borderRadius: radius.pill,
                backgroundColor: theme.chip,
                alignItems: 'center',
                justifyContent: 'center',
                marginBottom: space[2],
              }}
            >
              <CheckGlyph size={28} color={theme.text.primary} />
            </View>
            <Text variant="title2" align="center" accessibilityRole="header">
              {t('projects.submitted.title')}
            </Text>
            <Text variant="callout" tone="secondary" align="center">
              {t('projects.submitted.body')}
            </Text>
          </Stack>
        </View>
        <Stack
          gap={2}
          style={{ paddingHorizontal: space[4], paddingBottom: space[3], paddingTop: space[3] }}
        >
          {/* Pilot R-10: the project is the next place worth going; the list
              is the quiet way out. */}
          <Button
            label={t('projects.submitted.viewProject')}
            variant="primary"
            size="lg"
            fullWidth
            onPress={viewProject}
          />
          <Button
            label={t('projects.submitted.home')}
            variant="ghost"
            size="lg"
            fullWidth
            onPress={goHome}
          />
        </Stack>
      </SafeAreaView>
    </View>
  );
}

export default withProducerRoute(SubmittedScreen);
