import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  FloatingActionBar,
  ListGroup,
  ListRow,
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
import { detailFactCells, shootFact } from '@/src/lib/detail-layout';
import { withTalentRoute } from '@/src/lib/route-guard';
import { safeBack } from '@/src/lib/safe-back';
import { DetailSection, FactsRow, SectionCard } from '@/src/screens/detail/DetailCards';
import { DetailTopBar, useDetailTopInset } from '@/src/screens/detail/DetailTopBar';
import { recallApplication, rememberApplications } from '@/src/screens/my-application/application-cache';
import { StatusTimeline } from '@/src/screens/my-application/StatusTimeline';
import type { ApplicationView } from '@/src/shared/dto/application';
import type { BookingStatus } from '@/src/shared/enums';

// =============================================================================
// Application status (pilot T-11) — the talent's view of one application.
// -----------------------------------------------------------------------------
// UI pass (RoleDetail board shape): round Back floats on top. The lead card
// carries the role's category tag with the ONE status Tag at the trailing
// edge, the role title, the project, a sentence saying what the status
// means and the shoot-dates fact. Then the honest timeline
// (src/lib/application-timeline.ts: "Seen" only once the producer has
// looked; future steps inactive and undated), what the talent sent, and the
// rows: the chat with the producer (it exists from the shortlist on), the
// role, and Withdraw while the API allows it (SUBMITTED / SHORTLISTED —
// never once booked). The next step, when there is one, is the single amber
// primary in the floating action bar: the offer or the booking.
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
  // Room for the floating round buttons on top and the action bar below.
  const topInset = useDetailTopInset();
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

  const goBack = () => safeBack(router, '/(tabs)/applications');

  if (load.status !== 'ready') {
    return (
      <View style={{ flex: 1, backgroundColor: theme.bg }}>
        <DetailTopBar onBack={goBack} />
        <View style={styles.center}>
          {load.status === 'loading' ? (
            <ActivityIndicator color={theme.text.secondary} />
          ) : (
            <Text variant="callout" tone="secondary" align="center">
              {load.message}
            </Text>
          )}
        </View>
      </View>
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
  const facts = detailFactCells({ pay: null, shoot: role ? shootFact(role, lang) : null, place: null }, t);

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

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <DetailTopBar onBack={goBack} />
      <ScrollView
        contentInsetAdjustmentBehavior="never"
        scrollIndicatorInsets={timeline.next ? barInset.scrollIndicatorInsets : undefined}
        contentContainerStyle={[
          styles.content,
          {
            paddingTop: topInset,
            paddingBottom: timeline.next ? barInset.contentPadding : space[8] + safeBottom,
          },
        ]}
      >
        <SectionCard gap={3}>
          <View style={styles.tags}>
            {role ? (
              <Tag
                label={t(`projects.role.categoryOptions.${role.category}`, { defaultValue: role.category })}
              />
            ) : (
              <View />
            )}
            <Tag
              label={t(`applications.status.${app.status}`, { defaultValue: app.status })}
              tone={applicationStatusTone(app.status)}
            />
          </View>
          <View style={{ gap: 2 }}>
            <Text variant="title1" accessibilityRole="header" uiDirection>
              {role?.title ?? t('myApplication.title')}
            </Text>
            {role ? (
              <Text variant="headline" tone="secondary" uiDirection>
                {role.projectTitle}
              </Text>
            ) : null}
          </View>
          <Text variant="body">{lineFor(currentKey)}</Text>
          <FactsRow cells={facts} />
        </SectionCard>

        <SectionCard>
          <StatusTimeline steps={timeline.steps} />
        </SectionCard>

        {app.note ? (
          <DetailSection title={t('myApplication.whatYouSent')}>
            <SectionCard>
              {/* Isolated: the talent's own words keep their direction. */}
              <Text variant="callout">{isolateLines(app.note)}</Text>
            </SectionCard>
          </DetailSection>
        ) : null}

        <ListGroup>
          {app.threadId ? (
            <ListRow
              title={t('myApplication.messageProducer')}
              onPress={() =>
                router.push({ pathname: '/threads/[id]', params: { id: app.threadId as string } } as never)
              }
            />
          ) : null}
          {role ? (
            <ListRow
              title={t('myApplication.viewRole')}
              onPress={() =>
                router.push({
                  pathname: '/roles/[id]',
                  params: { id: role.id, projectId: role.projectId, applicationId: app.id },
                } as never)
              }
            />
          ) : null}
          {timeline.canWithdraw ? (
            <ListRow
              title={t('applications.withdrawCta')}
              tone="danger"
              chevron={false}
              disabled={withdrawing}
              onPress={onWithdraw}
            />
          ) : null}
        </ListGroup>
      </ScrollView>

      {timeline.next ? (
        <FloatingActionBar
          primary={{ label: t(`myApplication.action.${timeline.next}`), onPress: runNext }}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: space[6] },
  content: { paddingHorizontal: space[4], gap: space[5] },
  tags: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space[2] },
});

export default withTalentRoute(MyApplicationScreen);
