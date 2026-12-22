import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { BackHandler } from 'react-native';

import { TipPlacements } from '@/src/lib/notification-tip';
import { withProducerRoute } from '@/src/lib/route-guard';
import { SuccessScreen } from '@/src/screens/detail/SuccessScreen';
import { GoLiveNote, useProjectGoLiveNote } from '@/src/screens/projects/GoLiveNote';
import { NotificationsOffTip } from '@/src/screens/notifications/NotificationsOffTip';

// =============================================================================
// Submitted (production round 1, decision 9) — the end of the wizard.
// -----------------------------------------------------------------------------
// Submitting used to replace the review step with the project detail, which
// left the producer four wizard screens deep with no obvious way home. This
// screen is the shared success moment (the design's Project published): it
// says what happens next, and "Open project" is the one way on. A call the
// server put live at once (`?live=1`) has the design's copy ("Your project is
// live."); one in moderation says it is in review. It leaves the wizard stack behind: it pops
// back first and then opens the project, so Back from there lands on the
// projects list rather than on a wizard step for a call that is now locked.
// The Android back button goes to the list directly.
// =============================================================================

const HOME_HREF = '/(tabs)/projects';

function SubmittedScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const { id, live } = useLocalSearchParams<{ id: string; live?: string }>();
  // The design's copy is for a call that is live; one in moderation says so.
  const isLive = live === '1';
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
    <SuccessScreen
      heading={t(isLive ? 'projects.submitted.headingLive' : 'projects.submitted.heading')}
      title={t(isLive ? 'projects.submitted.titleLive' : 'projects.submitted.title')}
      body={t(isLive ? 'projects.submitted.bodyLive' : 'projects.submitted.body')}
      action={{ label: t('projects.submitted.viewProject'), onPress: viewProject }}
      notes={
        // One Notice at most. Round 4 set 2: it won't go live until the
        // producer's own verification is approved; that comes first, with
        // the way there. Else C2: applicants arrive as notifications; say
        // so if they're off.
        goLive.note ? (
          <GoLiveNote note={goLive.note} />
        ) : (
          <NotificationsOffTip placement={TipPlacements.ProjectSubmitted} />
        )
      }
    />
  );
}

export default withProducerRoute(SubmittedScreen);
