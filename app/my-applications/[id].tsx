import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  Button,
  ListGroup,
  ListRow,
  NativeHeader,
  Stack,
  Surface,
  Tag,
  Text,
  useConfirmSheet,
  useToast,
} from '@/src/design/components';
import { applicationStatusTone } from '@/src/design/status-tones';
import { useTheme } from '@/src/design/theme';
import { space } from '@/src/design/tokens';
import { apiErrorCopy } from '@/src/lib/api-error-copy';
import { isolate } from '@/src/lib/bidi';
import { isolateLines } from '@/src/lib/isolate-lines';
import { listOwnApplications, withdrawApplication } from '@/src/lib/application-client';
import {
  buildApplicationTimeline,
  NEXT_ACTIONS,
  TIMELINE_STEPS,
  type NextAction,
  type TimelineStepKey,
} from '@/src/lib/application-timeline';
import { getMyBooking } from '@/src/lib/booking-client';
import { formatDateRange } from '@/src/lib/date-format';
import { withTalentRoute } from '@/src/lib/route-guard';
import { listApplicationTapeRequests } from '@/src/lib/tape-client';
import { recallApplication, rememberApplications } from '@/src/screens/my-application/application-cache';
import { StatusTimeline } from '@/src/screens/my-application/StatusTimeline';
import { dueText } from '@/src/screens/tape/tape-due';
import type { ApplicationView } from '@/src/shared/dto/application';
import type { TapeRequestView } from '@/src/shared/dto/tape-request';
import type { BookingStatus } from '@/src/shared/enums';

// =============================================================================
// Application status (pilot T-11) — the talent's view of one application.
// -----------------------------------------------------------------------------
// Lead line (role; project · shoot dates) with the ONE status Tag at the
// top trailing edge, a sentence saying what it means, then the honest
// timeline (src/lib/application-timeline.ts: "Seen" only once the producer
// has looked; a tape step only when a tape was asked for; future steps
// inactive and undated). The next step, when there is one, is the single
// primary action in the bottom bar: the tape request, the offer, or the
// booking. Below: the chat with the producer (it exists from the
// shortlist on), the role, and Withdraw while the API allows it
// (SUBMITTED / SHORTLISTED — never once booked).
//
// The API has no talent-side GET /applications/:id, so the application is
// found in GET /applications/me (the row the talent tapped paints first,
// from application-cache).
// =============================================================================

const PAGE_SIZE = 50;
const MAX_PAGES = 10;

interface Detail {
  app: ApplicationView;
  tape: TapeRequestView | null;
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
  const [tapes, booking] = await Promise.all([
    listApplicationTapeRequests(app.id).catch(() => [] as TapeRequestView[]),
    app.activeBookingId
      ? getMyBooking(app.activeBookingId)
          .then((b) => b.status)
          .catch(() => null)
      : Promise.resolve(null),
  ]);
  const newest = [...tapes].sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0] ?? null;
  return { app, tape: newest, booking };
}

function MyApplicationScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t, i18n } = useTranslation();
  const lang = i18n.language === 'en' ? ('en' as const) : ('ar' as const);
  const theme = useTheme(lang);
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const toast = useToast();
  const confirmSheet = useConfirmSheet();
  const [load, setLoad] = useState<Load>(() => {
    const cached = recallApplication(id);
    return cached
      ? { status: 'ready', detail: { app: cached, tape: null, booking: null } }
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

  // On focus: a tape sent or an offer answered elsewhere moves the timeline.
  useFocusEffect(
    useCallback(() => {
      void refresh();
    }, [refresh]),
  );

  const header = <NativeHeader title={t('myApplication.title')} />;

  if (load.status !== 'ready') {
    return (
      <View style={{ flex: 1, backgroundColor: theme.bg }}>
        {header}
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

  const { app, tape, booking } = load.detail;
  const role = app.role;
  const timeline = buildApplicationTimeline({
    status: app.status,
    createdAt: app.createdAt,
    seenAt: app.producerSeenAt ?? null,
    tape: tape ? { status: tape.status, createdAt: tape.createdAt, submittedAt: tape.submittedAt } : null,
    booking,
  });
  const currentKey = timeline.steps.find((step) => step.state === 'current')?.key ?? TIMELINE_STEPS.SENT;
  const lead = [
    role ? isolate(role.projectTitle) : null,
    role?.shootStart ? formatDateRange(role.shootStart, role.shootEnd, lang) : null,
  ]
    .filter(Boolean)
    .join(' · ');

  const lineFor = (key: TimelineStepKey): string => {
    switch (key) {
      case TIMELINE_STEPS.SEEN:
        return t('myApplication.line.seen');
      case TIMELINE_STEPS.SHORTLISTED:
        return t('myApplication.line.shortlisted');
      case TIMELINE_STEPS.TAPE_REQUESTED:
        return tape?.dueAt
          ? t('myApplication.line.tapeRequested', { date: dueText(tape.dueAt, lang) })
          : t('myApplication.line.tapeRequestedNoDue');
      case TIMELINE_STEPS.TAPE_SENT:
        return t('myApplication.line.tapeSent');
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

  const runNext = (next: NextAction) => {
    if (next === NEXT_ACTIONS.OPEN_TAPE && tape) {
      router.push({ pathname: '/tape-requests/[id]', params: { id: tape.id, applicationId: app.id } });
      return;
    }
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
                  detail: { app: { ...app, status: updated.status }, tape, booking },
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
      {header}
      <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={styles.content}>
        <Stack gap={6}>
          <Stack gap={3}>
            <View style={styles.lead}>
              <View style={{ flex: 1, gap: 2 }}>
                <Text variant="title2" uiDirection>
                  {role?.title ?? t('myApplication.title')}
                </Text>
                {lead ? (
                  <Text variant="subhead" tone="secondary">
                    {lead}
                  </Text>
                ) : null}
              </View>
              <Tag
                label={t(`applications.status.${app.status}`, { defaultValue: app.status })}
                tone={applicationStatusTone(app.status)}
              />
            </View>
            <Text variant="body">{lineFor(currentKey)}</Text>
          </Stack>

          <StatusTimeline steps={timeline.steps} />

          {app.note ? (
            <Stack gap={2}>
              <Text
                variant="footnote"
                tone="secondary"
                accessibilityRole="header"
                style={{ paddingHorizontal: space[4] }}
              >
                {t('myApplication.whatYouSent')}
              </Text>
              <Surface padding={4}>
                {/* Isolated: the talent's own words keep their direction. */}
                <Text variant="callout">
                  {isolateLines(app.note)}
                </Text>
              </Surface>
            </Stack>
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
        </Stack>
      </ScrollView>

      {timeline.next ? (
        <View
          style={[
            styles.bottomBar,
            {
              backgroundColor: theme.bg,
              borderTopColor: theme.border,
              paddingBottom: insets.bottom + space[3],
            },
          ]}
        >
          <Button
            label={t(`myApplication.action.${timeline.next}`)}
            size="lg"
            fullWidth
            onPress={() => runNext(timeline.next as NextAction)}
          />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: space[6] },
  content: { paddingHorizontal: space[4], paddingTop: space[4], paddingBottom: space[8] },
  lead: { flexDirection: 'row', alignItems: 'flex-start', gap: space[3] },
  bottomBar: {
    paddingHorizontal: space[4],
    paddingTop: space[3],
    borderTopWidth: StyleSheet.hairlineWidth,
  },
});

export default withTalentRoute(MyApplicationScreen);
