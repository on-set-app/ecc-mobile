import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { BackHandler, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button, EnterView, Stack, Text } from '@/src/design/components';
import { CheckGlyph } from '@/src/design/icons/glyphs';
import { useTheme } from '@/src/design/theme';
import { radius, size, space } from '@/src/design/tokens';
import { TipPlacements } from '@/src/lib/notification-tip';
import { withProducerRoute } from '@/src/lib/route-guard';
import { GoLiveNote, useProjectGoLiveNote } from '@/src/screens/projects/GoLiveNote';
import { NotificationsOffTip } from '@/src/screens/notifications/NotificationsOffTip';

// =============================================================================
// Submitted (production round 1, decision 9) — the end of the wizard.
// -----------------------------------------------------------------------------
// Submitting used to replace the review step with the project detail, which
// left the producer four wizard screens deep with no obvious way home. This
// screen says what happens next and offers the two places worth going. Both
// leave the wizard stack behind: home pops back to the tabs, and "View
// project" pops back first and then opens the project, so Back from there
// lands on home rather than on a wizard step for a call that is now locked.
//
// UI/UX step 4a (prototype "projectPublished"): the confirmation layout — a
// round mark, the title, what happens next, and "View project" as the one
// primary. The mark is gold, not green: the project is sent for review, not
// yet live (green is for verified, live and booked).
// =============================================================================

const HOME_HREF = '/(tabs)/projects';
const CONTENT_MAX_WIDTH = 360;
/** The round mark: two icon boxes wide. */
const MARK_SIZE = size.iconBox * 2;
const MARK_GLYPH = 34;

function SubmittedScreen() {
  const { t, i18n } = useTranslation();
  const lang: 'en' | 'ar' = i18n.language === 'en' ? 'en' : 'ar';
  const theme = useTheme(lang);
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const goLive = useProjectGoLiveNote();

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
        <EnterView
          style={{
            flex: 1,
            alignItems: 'center',
            justifyContent: 'center',
            paddingHorizontal: space[6],
          }}
        >
          <Stack gap={4} style={{ alignItems: 'center', maxWidth: CONTENT_MAX_WIDTH }}>
            <View
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
              style={{
                width: MARK_SIZE,
                height: MARK_SIZE,
                borderRadius: radius.pill,
                backgroundColor: theme.iconBox,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <CheckGlyph size={MARK_GLYPH} color={theme.accentText} />
            </View>
            <Text variant="title1" align="center" accessibilityRole="header">
              {t('projects.submitted.title')}
            </Text>
            <Text variant="callout" tone="secondary" align="center">
              {t('projects.submitted.body')}
            </Text>
          </Stack>
        </EnterView>
        <Stack
          gap={2}
          style={{ paddingHorizontal: space[4], paddingBottom: space[3], paddingTop: space[3] }}
        >
          {/* Round 4 set 2: it won't go live until the producer's own
              verification is approved; say so, with the way there. */}
          {goLive.note ? <GoLiveNote note={goLive.note} style={{ marginBottom: space[2] }} /> : null}
          {/* C2: applicants arrive as notifications; say so if they're off. */}
          <NotificationsOffTip placement={TipPlacements.ProjectSubmitted} style={{ marginBottom: space[2] }} />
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
