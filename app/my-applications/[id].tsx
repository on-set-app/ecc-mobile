import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  Button,
  FloatingActionBar,
  ListGroup,
  ListRow,
  ScreenHeader,
  Section,
  Surface,
  Tag,
  Text,
  useConfirmSheet,
  useFloatingActionBarInset,
  useToast,
} from '@/src/design/components';
import { applicationStatusTone } from '@/src/design/status-tones';
import { useTheme } from '@/src/design/theme';
import { space } from '@/src/design/tokens';
import { apiErrorCopy } from '@/src/lib/api-error-copy';
import { isolateLines } from '@/src/lib/isolate-lines';
import { listOwnApplications, withdrawApplication } from '@/src/lib/application-client';
import {
  buildApplicationTimeline,
  TIMELINE_STEPS,
  type TimelineStepKey,
} from '@/src/lib/application-timeline';
import { getMyBooking } from '@/src/lib/booking-client';
import { shootFact, shootFactLine } from '@/src/lib/detail-layout';
import { withTalentRoute } from '@/src/lib/route-guard';
import { safeBack } from '@/src/lib/safe-back';
import { DetailShell } from '@/src/screens/detail/DetailShell';
import { recallApplication, rememberApplications } from '@/src/screens/my-application/application-cache';
import { StatusTimeline } from '@/src/screens/my-application/StatusTimeline';
import type { ApplicationView } from '@/src/shared/dto/application';
import type { BookingStatus } from '@/src/shared/enums';

// =============================================================================
// Application details — the talent's view of one application.
// -----------------------------------------------------------------------------
// Back and "Application details" drawn in the page. The lead card: the role
// and project, the ONE status Tag, a sentence saying what the status means,
// and the shoot dates. Then "Timeline", the honest stage list
// (src/lib/application-timeline.ts: "Seen" only once the producer has
// looked; future steps muted and undated), what the talent sent, View role,
// "Message the producer" (the chat exists from the shortlist on) and
// Withdraw while the API allows it (SUBMITTED / SHORTLISTED, never once
// booked). The next step, when there is one, is the single primary in the
// floating dock: the offer or the booking.
//
// The API has no talent-side GET /applications/:id, so the application is
// found in GET /applications/me (the row the talent tapped paints first,
// from application-cache).
// =============================================================================

const PAGE_SIZE = 50;
const MAX_PAGES = 10;

interface Detail {
  app: ApplicationView;
  booking: BookingStatus | null;
}

type Load =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; detail: Detail };

async function findOwnApplication(id: string): Promise<ApplicationView | null> {
  let cursor: string | undefined;
  for (let page = 0; page < MAX_PAGES; page += 1) {
    const result = await listOwnApplications({ cursor, limit: PAGE_SIZE });
    rememberApplications(result.items);
    const hit = result.items.find((item) => item.id === id);
    if (hit) return hit;
    if (!result.nextCursor) return null;
    cursor = result.nextCursor;
  }
  return null;
}

async function loadDetail(app: ApplicationView): Promise<Detail> {
  const booking = app.activeBookingId
    ? await getMyBooking(app.activeBookingId)
        .then((b) => b.status)
        .catch(() => null)
    : null;
  return { app, booking };
}

function MyApplicationScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t, i18n } = useTranslation();
  const lang = i18n.language === 'en' ? ('en' as const) : ('ar' as const);
  const theme = useTheme(lang);
  const router = useRouter();
  const { bottom: safeBottom } = useSafeAreaInsets();
  const barInset = useFloatingActionBarInset();
  const toast = useToast();
  const confirmSheet = useConfirmSheet();
  const [load, setLoad] = useState<Load>(() => {
    const cached = recallApplication(id);
    return cached
      ? { status: 'ready', detail: { app: cached, booking: null } }
      : { status: 'loading' };
  });
  const [withdrawing, setWithdrawing] = useState(false);

  const refresh = useCallback(async () => {
    try {
      const app = await findOwnApplication(id);
      if (!app) {
        setLoad({ status: 'error', message: t('myApplication.notFound') });
        return;
      }
      setLoad({ status: 'ready', detail: await loadDetail(app) });
    } catch (err) {
      setLoad((prev) =>
        prev.status === 'ready'
          ? prev
          : { status: 'error', message: apiErrorCopy(err, t, { fallbackKey: 'applications.errors.load' }) },
      );
    }
  }, [id, t]);

  // On focus: an offer answered elsewhere moves the timeline.
  useFocusEffect(
    useCallback(() => {
      void refresh();
    }, [refresh]),
  );

  const goBack = () => safeBack(router, '/my-applications');

  const header = <ScreenHeader title={t('myApplication.title')} onBack={goBack} />;

  if (load.status !== 'ready') {
    return (
      <DetailShell>
        <View style={styles.headerOnly}>{header}</View>
        <View style={styles.center} accessibilityLiveRegion="polite">
          {load.status === 'loading' ? (
            <ActivityIndicator color={theme.text.secondary} accessibilityLabel={t('common.loading')} />
          ) : (
            <Text variant="callout" tone="secondary" align="center">
              {load.message}
            </Text>
          )}
        </View>
      </DetailShell>
    );
  }

  const { app, booking } = load.detail;
  const role = app.role;
  const timeline = buildApplicationTimeline({
    status: app.status,
    createdAt: app.createdAt,
    seenAt: app.producerSeenAt ?? null,
    booking,
  });
  const currentKey = timeline.steps.find((step) => step.state === 'current')?.key ?? TIMELINE_STEPS.SENT;
  const shoot = role ? shootFact(role, lang) : null;

  const lineFor = (key: TimelineStepKey): string => {
    switch (key) {
      case TIMELINE_STEPS.SEEN:
        return t('myApplication.line.seen');
      case TIMELINE_STEPS.SHORTLISTED:
        return t('myApplication.line.shortlisted');
      case TIMELINE_STEPS.OFFER:
        return t('myApplication.line.offer');
      case TIMELINE_STEPS.BOOKED:
        return t('myApplication.line.booked');
      case TIMELINE_STEPS.NOT_THIS_TIME:
        return t('myApplication.line.notThisTime');
      case TIMELINE_STEPS.WITHDRAWN:
        return t('myApplication.line.withdrawn');
      case TIMELINE_STEPS.SENT:
      default:
        return t('myApplication.line.sent');
    }
  };

  // Both next steps (view the offer, view the booking) open the booking.
  const runNext = () => {
    if (app.activeBookingId) {
      router.push({ pathname: '/bookings/[id]', params: { id: app.activeBookingId } } as never);
    }
  };

  const onWithdraw = () => {
    confirmSheet.show({
      title: t('applications.withdrawConfirmTitle'),
      message: t('applications.withdrawConfirmBody'),
      cancelLabel: t('common.cancel'),
      actions: [
        {
          label: t('roles.detail.withdraw'),
          variant: 'destructive',
          onPress: () => {
            void (async () => {
              setWithdrawing(true);
              try {
                const updated = await withdrawApplication(app.id);
                setLoad({
                  status: 'ready',
                  detail: { app: { ...app, status: updated.status }, booking },
                });
                toast.showSuccess(t('applications.withdrawSuccess'));
              } catch (err) {
                toast.showError(
                  apiErrorCopy(err, t, { fallbackKey: 'applications.errors.withdrawFailed' }),
                );
              } finally {
                setWithdrawing(false);
              }
            })();
          },
        },
      ],
    });
  };

  const statusLabel = t(`applications.status.${app.status}`, { defaultValue: app.status });

  return (
    <DetailShell
      dock={
        timeline.next ? (
          <FloatingActionBar
            primary={{ label: t(`myApplication.action.${timeline.next}`), onPress: runNext }}
          />
        ) : null
      }
    >
      <ScrollView
        scrollIndicatorInsets={timeline.next ? barInset.scrollIndicatorInsets : undefined}
        contentContainerStyle={[
          styles.content,
          { paddingBottom: timeline.next ? barInset.contentPadding : space[8] + safeBottom },
        ]}
      >
        {header}

        {/* Lead with the answer: the role, the one status, what it means. */}
        <Surface padding={4} style={{ gap: space[3] }}>
          <Tag label={statusLabel} tone={applicationStatusTone(app.status)} alignSelf="flex-start" />
          <Text variant="title2" accessibilityRole="header" uiDirection>
            {role ? `${role.title} · ${role.projectTitle}` : t('myApplication.title')}
          </Text>
          <Text variant="callout" tone="secondary">
            {lineFor(currentKey)}
          </Text>
        </Surface>

        {shoot ? (
          <ListGroup>
            <ListRow kind="fact" title={t('bookings.shootDatesLabel')} value={shootFactLine(shoot, t)} />
          </ListGroup>
        ) : null}

        <Section title={t('myApplication.timeline')}>
          <StatusTimeline steps={timeline.steps} />
        </Section>

        {app.note ? (
          <Section title={t('myApplication.whatYouSent')}>
            <Surface padding={4}>
              {/* Isolated: the talent's own words keep their direction. */}
              <Text variant="callout">{isolateLines(app.note)}</Text>
            </Surface>
          </Section>
        ) : null}

        <View style={{ gap: space[3], marginTop: space[2] }}>
          {app.threadId ? (
            <Button
              label={t('myApplication.messageProducer')}
              variant="secondary"
              size="lg"
              fullWidth
              onPress={() =>
                router.push({ pathname: '/threads/[id]', params: { id: app.threadId as string } } as never)
              }
            />
          ) : null}
          {role ? (
            <Button
              label={t('myApplication.viewRole')}
              variant="secondary"
              size="lg"
              fullWidth
              onPress={() =>
                router.push({
                  pathname: '/roles/[id]',
                  params: { id: role.id, projectId: role.projectId, applicationId: app.id },
                } as never)
              }
            />
          ) : null}
          {timeline.canWithdraw ? (
            <Button
              label={t('applications.withdrawCta')}
              variant="destructive"
              size="lg"
              fullWidth
              loading={withdrawing}
              disabled={withdrawing}
              onPress={onWithdraw}
            />
          ) : null}
        </View>
      </ScrollView>
    </DetailShell>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: space[6] },
  headerOnly: { paddingHorizontal: space[4], paddingTop: space[2] },
  content: { paddingHorizontal: space[4], paddingTop: space[2], gap: space[4] },
});

export default withTalentRoute(MyApplicationScreen);
