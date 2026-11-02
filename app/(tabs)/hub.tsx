import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { IconSymbol } from '@/components/ui/icon-symbol';
import {
  Button,
  NotificationBell,
  Stack,
  Surface,
  Text,
  useToast,
  useConfirmSheet,
} from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { MIN_TOUCH_TARGET, radius, space } from '@/src/design/tokens';
import { ApiError } from '@/src/lib/api';
import { apiErrorCopy } from '@/src/lib/api-error-copy';
import { formatDayRange } from '@/src/lib/calendar-days';
import { hasConflict } from '@/src/lib/conflict';
import { listMyBookings } from '@/src/lib/booking-client';
import { getHub } from '@/src/lib/hub-client';
import { pendingOffersOf } from '@/src/lib/pending-offers';
import { declineInvitation } from '@/src/lib/invitation-client';
import {
  CounterGrid,
  DeadlineCard,
  InvitationCard,
  InvitationsEmpty,
  NextShootCard,
  type CounterTile,
} from '@/src/screens/hub/HubCards';
import { PayBadge } from '@/src/design/components/PayBadge';
import type { BookingView } from '@/src/shared/dto/booking';
import type { HubInvitation, HubView } from '@/src/shared/dto/hub';
import { isolate } from '@/src/lib/bidi';

// =============================================================================
// Home (ON-SET Phase 8) — the talent's landing screen.
// -----------------------------------------------------------------------------
// One request answers the whole screen. `GET /talents/me/hub` returns the next
// shoot, the next saved deadline, pending invitations and four counters
// together, because a home screen that paints in five stages reads as a
// broken app rather than a fast one.
//
// Nothing here paginates. Every card is a summary that deep-links to the
// surface that owns the full list — this screen answers "what needs me
// today", and the tabs answer everything else.
//
// The route is `hub` rather than `index`: `index` is the profile ("Me") and
// persisted Notification.actionRoute rows point at the tab paths that already
// exist. Nothing was renamed. `app/index.tsx` sends talents here on launch.
// =============================================================================

type Load =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; hub: HubView };

export default function HubScreen() {
  const { t, i18n } = useTranslation();
  const lang: 'en' | 'ar' = i18n.language.startsWith('ar') ? 'ar' : 'en';
  const theme = useTheme();
  const router = useRouter();
  const toast = useToast();
  const confirmSheet = useConfirmSheet();

  const [load, setLoad] = useState<Load>({ status: 'loading' });
  const [refreshing, setRefreshing] = useState(false);
  // Offers waiting for an answer. Not part of the hub aggregate, so read
  // alongside it; best-effort — a failure hides the card, never the screen.
  const [offers, setOffers] = useState<BookingView[]>([]);

  const fetchHub = useCallback(async () => {
    void listMyBookings({ folder: 'active', limit: 20 })
      .then((result) => setOffers(pendingOffersOf(result.items)))
      .catch(() => undefined);
    try {
      const hub = await getHub();
      setLoad({ status: 'ready', hub });
    } catch (err) {
      // A talent with no profile yet gets a 404 here. That is a first-run
      // state, not a failure: send them to the wizard rather than showing
      // an error they cannot act on.
      if (err instanceof ApiError && err.status === 404) {
        router.replace('/talent-onboarding');
        return;
      }
      setLoad({
        status: 'error',
        message: apiErrorCopy(err, t, { fallbackKey: 'common.errorGeneric' }),
      });
    }
  }, [router, t]);

  // Refetch on every focus. The counters move whenever the user acts on any
  // other tab — applying, saving a role, sending a tape — and a stale home
  // screen is the one that gets tapped.
  useFocusEffect(
    useCallback(() => {
      void fetchHub();
    }, [fetchHub]),
  );

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await fetchHub();
    setRefreshing(false);
  }, [fetchHub]);

  const viewRole = useCallback(
    (roleId: string) => {
      router.push({ pathname: '/roles/[id]', params: { id: roleId } });
    },
    [router],
  );

  const declineInvite = useCallback(
    async (invitation: HubInvitation) => {
      // Optimistic: the card goes now. A decline that waits on a round-trip
      // reads as a dead button, and the list is re-fetched on next focus.
      setLoad((prev) =>
        prev.status === 'ready'
          ? {
              ...prev,
              hub: {
                ...prev.hub,
                invitations: prev.hub.invitations.filter(
                  (row) => row.id !== invitation.id,
                ),
              },
            }
          : prev,
      );
      try {
        await declineInvitation(invitation.id);
        toast.showSuccess(t('invitations.declineSuccess'));
      } catch (err) {
        toast.showError(
          apiErrorCopy(err, t, { fallbackKey: 'common.errorGeneric' }),
        );
        void fetchHub();
      }
    },
    [fetchHub, t, toast],
  );

  /**
   * C5 — the polite exit from an invitation that collides.
   *
   * The platform does NOT auto-decline. A talent who wants both jobs may
   * have a reason we cannot see, and declining on their behalf would
   * contradict everything else in this feature, which warns and never
   * blocks. What the collision buys them is one fewer tap to say no: the
   * choice is offered here instead of three screens deeper. An invitation
   * with no clash opens the role directly — no dialog, no friction.
   */
  const openInvitation = useCallback(
    (invitation: HubInvitation) => {
      if (!hasConflict(invitation.conflict)) {
        viewRole(invitation.roleId);
        return;
      }
      const clash = invitation.conflict?.items[0] ?? null;
      confirmSheet.show({
        title: t('home.invites.clashTitle'),
        message: clash
          ? t('home.invites.clashBody', {
              title: isolate(clash.projectTitle ?? t('schedule.conflict.anotherJob')),
              when: formatDayRange(clash.start, clash.end, lang),
            })
          : t('schedule.conflict.generic'),
        cancelLabel: t('common.cancel'),
        actions: [
          {
            label: t('invitations.viewRoleCta'),
            variant: 'primary',
            onPress: () => viewRole(invitation.roleId),
          },
          {
            label: t('invitations.declineCta'),
            variant: 'destructive',
            onPress: () => void declineInvite(invitation),
          },
        ],
      });
    },
    [confirmSheet, declineInvite, lang, t, viewRole],
  );

  const counters = (hub: HubView): CounterTile[] => [
    {
      key: 'pendingApplications',
      label: t('home.counter.pendingApplications'),
      value: hub.counters.pendingApplications,
      onPress: () => router.push('/(tabs)/applications'),
    },
    {
      key: 'savedDrafts',
      label: t('home.counter.savedDrafts'),
      value: hub.counters.savedDrafts,
      onPress: () =>
        router.push({ pathname: '/(tabs)/explore', params: { tab: 'drafts' } }),
    },
    {
      key: 'tapesRequested',
      label: t('home.counter.tapesRequested'),
      value: hub.counters.tapesRequested,
      onPress: () => router.push('/(tabs)/tapes'),
    },
    {
      key: 'completedThisMonth',
      label: t('home.counter.completedThisMonth'),
      value: hub.counters.completedThisMonth,
      // No destination on purpose: this is a "how am I doing this month"
      // statistic, and there is no surface that answers it. Linking it
      // somewhere approximate would be worse than leaving it inert.
    },
  ];

  return (
    <SafeAreaView style={{ flex: 1 }} edges={['top']}>
      <ScrollView
        contentContainerStyle={{ padding: space[4], gap: space[4] }}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={() => void onRefresh()} />
        }
      >
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'flex-start',
            justifyContent: 'space-between',
            gap: space[3],
          }}
        >
          <Text variant="displayLg" style={{ flex: 1 }}>
            {t('home.title')}
          </Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[2] }}>
            <Pressable
              onPress={() => router.push('/calendar')}
              accessibilityRole="button"
              accessibilityLabel={t('home.calendar')}
              // N-7: a 24 pt glyph in its own 44 pt box (web ignores hitSlop).
              style={{
                minWidth: MIN_TOUCH_TARGET,
                minHeight: MIN_TOUCH_TARGET,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <IconSymbol size={24} name="calendar" color={theme.text.secondary} />
            </Pressable>
            <NotificationBell />
          </View>
        </View>

        {load.status === 'loading' ? (
          <View style={{ paddingVertical: space[10], alignItems: 'center' }}>
            <ActivityIndicator color={theme.accent} />
          </View>
        ) : load.status === 'error' ? (
          <Surface padding={4} radiusKey="md" variant="outlined">
            <Stack gap={3} style={{ alignItems: 'center' }}>
              <Text variant="body" align="center">
                {load.message}
              </Text>
              <Button
                label={t('common.retry')}
                variant="secondary"
                size="md"
                onPress={() => {
                  setLoad({ status: 'loading' });
                  void fetchHub();
                }}
              />
            </Stack>
          </Surface>
        ) : load.status === 'ready' ? (
          <>
            {offers.length > 0 ? (
              <Stack gap={3}>
                <Text variant="h3" tone="secondary">
                  {t('home.offers.title', { count: offers.length })}
                </Text>
                {offers.map((offer) => (
                  <PendingOfferRow
                    key={offer.id}
                    offer={offer}
                    lang={lang}
                    onPress={() =>
                      router.push({ pathname: '/bookings/[id]', params: { id: offer.id } })
                    }
                  />
                ))}
              </Stack>
            ) : null}

            <NextShootCard
              shoot={load.hub.nextShoot}
              onPress={(bookingId) =>
                router.push({ pathname: '/bookings/[id]', params: { id: bookingId } })
              }
              onFindWork={() => router.push('/(tabs)/explore')}
            />

            <Stack gap={3}>
              <Text variant="h3" tone="secondary">
                {t('home.invites.title')}
              </Text>
              {load.hub.invitations.length === 0 ? (
                <InvitationsEmpty onBrowse={() => router.push('/(tabs)/explore')} />
              ) : (
                load.hub.invitations.map((invitation) => (
                  <InvitationCard
                    key={invitation.id}
                    invitation={invitation}
                    onPress={openInvitation}
                  />
                ))
              )}
            </Stack>

            <DeadlineCard
              deadline={load.hub.nextDeadline}
              savedCount={load.hub.counters.savedDrafts}
              onPress={(roleId) =>
                router.push({ pathname: '/roles/[id]', params: { id: roleId } })
              }
              onBrowse={() => router.push('/(tabs)/explore')}
              onViewSaved={() => router.push('/(tabs)/explore?tab=drafts' as never)}
            />

            <CounterGrid tiles={counters(load.hub)} />
          </>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

/** One offer awaiting the talent's answer — opens the booking to decide. */
function PendingOfferRow({
  offer,
  lang,
  onPress,
}: {
  offer: BookingView;
  lang: 'en' | 'ar';
  onPress: () => void;
}) {
  const { t } = useTranslation();
  const theme = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityHint={t('home.offers.openHint')}
      style={({ pressed }) => ({
        borderRadius: radius.lg,
        borderWidth: 1,
        borderColor: theme.accent,
        backgroundColor: pressed ? theme.chip : theme.surface,
        padding: space[4],
        gap: space[1],
      })}
    >
      <Text variant="h3">{offer.role ? isolate(offer.role.title) : t('home.offers.fallbackTitle')}</Text>
      {offer.role || offer.producer ? (
        <Text variant="bodySm" tone="secondary">
          {[
            offer.role ? isolate(offer.role.projectTitle) : null,
            offer.producer ? isolate(offer.producer.companyName) : null,
          ]
            .filter(Boolean)
            .join(' · ')}
        </Text>
      ) : null}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[2] }}>
        <PayBadge
          payStatus={offer.agreedPayStatus}
          payAmountEgp={offer.agreedPayAmountEgp}
          lang={lang}
        />
        <Text variant="label" tone="accent" weight="600">
          {t('home.offers.cta')}
        </Text>
      </View>
    </Pressable>
  );
}
