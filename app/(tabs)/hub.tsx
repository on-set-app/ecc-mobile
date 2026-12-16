import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  BookingOfferCard,
  Button,
  NotificationBell,
  Stack,
  Text,
  useToast,
  useConfirmSheet,
} from '@/src/design/components';
import { StateIllustration } from '@/src/design/illustrations/StateIllustration';
import { useTheme } from '@/src/design/theme';
import { MIN_TOUCH_TARGET, space } from '@/src/design/tokens';
import { useTabBarInset } from '@/src/design/use-tab-bar-inset';
import { ApiError } from '@/src/lib/api';
import { apiErrorCopy } from '@/src/lib/api-error-copy';
import { formatSpan } from '@/src/screens/schedule/day-date';
import { toConflictBadge } from '@/src/lib/conflict';
import { listMyBookings } from '@/src/lib/booking-client';
import { getHub } from '@/src/lib/hub-client';
import { pendingOffersOf } from '@/src/lib/pending-offers';
import { declineInvitation } from '@/src/lib/invitation-client';
import {
  DeadlineCard,
  HubShortcuts,
  InvitationList,
  NextShootCard,
} from '@/src/screens/hub/HubCards';
import type { BookingView } from '@/src/shared/dto/booking';
import type { HubInvitation, HubView } from '@/src/shared/dto/hub';
import { isolate } from '@/src/lib/bidi';
import { markProfileMissing, useSession } from '@/src/store/session';
import { withTalentRoute } from '@/src/lib/route-guard';

// =============================================================================
// Today (ON-SET Phase 8, restyled for ON-SET 2 / T-01) — the talent's
// landing screen.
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

function HubScreen() {
  const { t, i18n } = useTranslation();
  const lang: 'en' | 'ar' = i18n.language.startsWith('ar') ? 'ar' : 'en';
  const theme = useTheme();
  const tabBar = useTabBarInset();
  const router = useRouter();
  const session = useSession();
  const userId = session.status === 'signed-in' ? session.pair.user.id : null;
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
        if (userId) markProfileMissing(userId);
        router.replace('/talent-onboarding');
        return;
      }
      setLoad({
        status: 'error',
        message: apiErrorCopy(err, t, { fallbackKey: 'common.errorGeneric' }),
      });
    }
  }, [router, t, userId]);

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
      const badge = toConflictBadge(invitation.conflict);
      if (badge.tone !== 'clash') {
        viewRole(invitation.roleId);
        return;
      }
      // Self-blocked days are already dropped (src/lib/conflict.ts).
      const clash = badge.primary;
      confirmSheet.show({
        title: t('home.invites.clashTitle'),
        message: clash
          ? t('home.invites.clashBody', {
              title: isolate(clash.projectTitle ?? t('schedule.conflict.anotherJob')),
              when: formatSpan(clash.start, clash.end, lang),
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

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <SafeAreaView style={{ flex: 1 }} edges={['top']}>
        <ScrollView
          scrollIndicatorInsets={tabBar.scrollIndicatorInsets}
          contentContainerStyle={{
            paddingHorizontal: space[4],
            paddingTop: space[2],
            paddingBottom: space[16] + tabBar.overlap,
            gap: space[6],
          }}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => void onRefresh()}
              tintColor={theme.text.secondary}
            />
          }
        >
          {/* Tab root: large title with the bell trailing on the same row.
              The bell lives on Today only. */}
          <Stack gap={1}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[3] }}>
              <Text variant="largeTitle" accessibilityRole="header" style={{ flex: 1 }}>
                {t('home.title')}
              </Text>
              <NotificationBell />
            </View>
            {/* The greeting slot: what needs the talent, in one sentence. */}
            {offers.length > 0 ? (
              <Text variant="callout" tone="secondary">
                {t('home.offers.title', { count: offers.length })}
              </Text>
            ) : null}
          </Stack>

          {load.status === 'loading' ? (
            <View style={{ paddingVertical: space[10], alignItems: 'center' }}>
              <ActivityIndicator color={theme.text.secondary} />
            </View>
          ) : load.status === 'error' ? (
            <Stack gap={3} style={{ alignItems: 'center', paddingVertical: space[8] }}>
              <Text variant="callout" tone="secondary" align="center">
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
          ) : load.status === 'ready' ? (
            <>
              {/* Only sections with something in them (HIG audit #1). */}
              {offers.map((offer, i) => (
                <PendingOffer
                  key={offer.id}
                  offer={offer}
                  // One primary per screen: only the first offer gets the
                  // amber button; any others are tinted.
                  primary={i === 0}
                  onPress={() =>
                    router.push({ pathname: '/bookings/[id]', params: { id: offer.id } })
                  }
                />
              ))}

              {load.hub.nextShoot ? (
                <NextShootCard
                  shoot={load.hub.nextShoot}
                  onPress={(bookingId) =>
                    router.push({ pathname: '/bookings/[id]', params: { id: bookingId } })
                  }
                />
              ) : null}

              {load.hub.invitations.length > 0 ? (
                <InvitationList invitations={load.hub.invitations} onPress={openInvitation} />
              ) : null}

              {load.hub.nextDeadline ? (
                <DeadlineCard
                  deadline={load.hub.nextDeadline}
                  onPress={(roleId) =>
                    router.push({ pathname: '/roles/[id]', params: { id: roleId } })
                  }
                />
              ) : null}

              {/* Nothing needs the talent: say so once, quietly, with the one
                  place to go next. */}
              {offers.length === 0 &&
              !load.hub.nextShoot &&
              load.hub.invitations.length === 0 &&
              !load.hub.nextDeadline ? (
                <Stack gap={3} style={{ alignItems: 'center' }}>
                  <StateIllustration kind="next-scene" />
                  <Text align="center" variant="callout" tone="secondary">
                    {t('home.allClear')}
                  </Text>
                  <Pressable
                    onPress={() => router.push('/(tabs)/explore')}
                    accessibilityRole="button"
                    style={{ minHeight: MIN_TOUCH_TARGET, justifyContent: 'center' }}
                  >
                    <Text variant="label" tone="accent">
                      {t('home.deadline.emptyCta')}
                    </Text>
                  </Pressable>
                </Stack>
              ) : null}

              <HubShortcuts
                tapesRequested={load.hub.counters.tapesRequested}
                onOpenTapes={() => router.push('/(tabs)/tapes')}
              />
            </>
          ) : null}
        </ScrollView>
      </SafeAreaView>
    </View>
  );
}

/**
 * One offer awaiting the talent's answer (T-01): the offer ticket, read-only,
 * with one button under it that opens the booking to decide. Decline lives on
 * the offer screen, never on Today.
 */
function PendingOffer({
  offer,
  primary,
  onPress,
}: {
  offer: BookingView;
  primary: boolean;
  onPress: () => void;
}) {
  const { t } = useTranslation();
  return (
    <Stack gap={3}>
      <BookingOfferCard
        booking={offer}
        viewerRole="TALENT"
        actionable={false}
        showStatus={false}
        showDecline={false}
      />
      <Button
        label={t('home.offers.cta')}
        variant={primary ? 'primary' : 'tinted'}
        size="lg"
        fullWidth
        accessibilityHint={t('home.offers.openHint')}
        onPress={onPress}
      />
    </Stack>
  );
}

export default withTalentRoute(HubScreen);
