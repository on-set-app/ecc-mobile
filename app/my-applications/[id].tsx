import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { IconSymbol } from '@/components/ui/icon-symbol';
import {
  Button,
  ConfirmAnchor,
  EmptyState,
  NativeHeader,
  Section,
  Surface,
  Tag,
  Text,
  useConfirmSheet,
  useToast,
  useScrollUnderNavBar,
} from '@/src/design/components';
import { applicationStatusTone } from '@/src/design/status-tones';
import { useTheme } from '@/src/design/theme';
import { space } from '@/src/design/tokens';
import { apiErrorCopy } from '@/src/lib/api-error-copy';
import { withdrawApplication } from '@/src/lib/application-client';
import { buildApplicationTimeline, timelineStages } from '@/src/lib/application-timeline';
import { getMyBooking } from '@/src/lib/booking-client';
import { withTalentRoute } from '@/src/lib/route-guard';
import { safeBack } from '@/src/lib/safe-back';
import { DetailShell } from '@/src/screens/detail/DetailShell';
import { findOwnApplication, recallApplication } from '@/src/screens/my-application/application-cache';
import { StatusTimeline } from '@/src/screens/my-application/StatusTimeline';
import type { ApplicationView } from '@/src/shared/dto/application';
import type { BookingStatus } from '@/src/shared/enums';

// =============================================================================
// Application details — the talent's view of one application.
// -----------------------------------------------------------------------------
// The design's page: Back and "Application details"; a card with "Role ·
// Project" and the ONE status chip; "Timeline", the design's three stages
// (src/lib/application-timeline.ts timelineStages: received, review,
// offer or booking; nothing claimed the data does not show), whose last row
// opens the offer or the booking when there is one; then, in the page,
// "Message producer" with the chat glyph (the chat exists from the
// shortlist on) and Withdraw while the API allows it (SUBMITTED /
// SHORTLISTED, never once booked).
//
// The API has no talent-side GET /applications/:id, so the application is
// found in GET /applications/me (the row the talent tapped paints first,
// from application-cache).
// =============================================================================

/** The chat glyph on Message producer. */
const CHAT_ICON = 18;

interface Detail {
  app: ApplicationView;
  booking: BookingStatus | null;
}

type Load =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; detail: Detail };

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

  const underNavBar = useScrollUnderNavBar();
  const header = <NativeHeader title={t('myApplication.title')} backFallback="/my-applications" />;

  if (load.status !== 'ready') {
    return (
      <DetailShell>
        {header}
        <View style={styles.center} accessibilityLiveRegion="polite">
          {load.status === 'loading' ? (
            <ActivityIndicator color={theme.text.secondary} accessibilityLabel={t('common.loading')} />
          ) : (
            <EmptyState message={load.message} action={{ label: t('common.back'), onPress: goBack }} />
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
  // Both next steps (view the offer, view the booking) open the booking.
  const runNext = () => {
    if (app.activeBookingId) {
      router.push({ pathname: '/bookings/[id]', params: { id: app.activeBookingId } } as never);
    }
  };

  const onWithdraw = () => {
    confirmSheet.show({
      anchor: 'withdraw',
      title: t('applications.withdrawConfirmTitle'),
      message: t('applications.withdrawConfirmBody'),
      cancelLabel: t('common.cancel'),
      actions: [
        {
          label: t('applications.withdrawCta'),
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

  const stages = timelineStages(timeline);
  const outcome = stages.find((stage) => stage.key === 'outcome');
  // The chip says where it stands: "Offer" while an offer waits, else the status.
  const statusLabel =
    outcome && outcome.key === 'outcome' && outcome.detail === 'offer'
      ? t('applications.rowOffer')
      : t(`applications.status.${app.status}`, { defaultValue: app.status });

  return (
    <DetailShell underNavBar>
      <ScrollView {...underNavBar} contentContainerStyle={[styles.content, { paddingBottom: space[8] + safeBottom }]}>
        {header}

        {/* The role and project, then the one status chip. */}
        <Surface padding={4} style={{ gap: space[3] }}>
          <Text variant="title2" accessibilityRole="header" uiDirection>
            {role ? `${role.title} · ${role.projectTitle}` : t('myApplication.title')}
          </Text>
          <Tag label={statusLabel} tone={applicationStatusTone(app.status)} alignSelf="flex-start" />
        </Surface>

        <Section title={t('myApplication.timeline')}>
          <StatusTimeline stages={stages} onOpenOutcome={timeline.next ? runNext : undefined} />
        </Section>

        {/* In the page: Message producer (the chat exists from the shortlist
            on), then Withdraw while the API allows it. */}
        {app.threadId || timeline.canWithdraw ? (
          <View style={{ gap: space[3] }}>
            {app.threadId ? (
              <Button
                label={t('myApplication.messageProducer')}
                variant="secondary"
                size="lg"
                fullWidth
                leadingIcon={<IconSymbol name="bubble.left" size={CHAT_ICON} color={theme.text.primary} />}
                onPress={() =>
                  router.push({ pathname: '/threads/[id]', params: { id: app.threadId as string } } as never)
                }
              />
            ) : null}
            {timeline.canWithdraw ? (
              <ConfirmAnchor id="withdraw">
                <Button
                  label={t('applications.withdrawCta')}
                  variant="destructive"
                  size="lg"
                  fullWidth
                  loading={withdrawing}
                  disabled={withdrawing}
                  onPress={onWithdraw}
                />
              </ConfirmAnchor>
            ) : null}
          </View>
        ) : null}
      </ScrollView>
    </DetailShell>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, justifyContent: 'center', padding: space[4] },
  content: { paddingHorizontal: space[4], paddingTop: space[2], gap: space[4] },
});

export default withTalentRoute(MyApplicationScreen);
