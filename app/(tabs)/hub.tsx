import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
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
import { subscribeBookingDataChanged } from '@/src/lib/booking-data-events';
import { getHub } from '@/src/lib/hub-client';
import { pendingOffersOf } from '@/src/lib/pending-offers';
import { declineInvitation } from '@/src/lib/invitation-client';
import { listOpenRoles } from '@/src/lib/discovery-client';
import { collectPages } from '@/src/lib/collect-pages';
import {
  HOME_LIST_MAX_PAGES,
  HOME_LIST_PAGE_LIMIT,
  HOME_ROLE_FETCH_LIMIT,
  homeRoleSuggestions,
  isTalentHomeEmpty,
  nextTapeDue,
  showTapesRequestedRow,
} from '@/src/lib/talent-home';
import { listMyTapeRequests } from '@/src/lib/tape-client';
import { getOwnTalentProfile } from '@/src/lib/talent-client';
import {
  createReadGuard,
  promptsToShow,
  reconcileResolved,
} from '@/src/lib/talent-prompt-sync';
import { DeadlineCard, HubShortcuts, InvitationList } from '@/src/screens/hub/HubCards';
import { HubSmallCards, OfferBanner, RolesForYouHeader } from '@/src/screens/hub/HubDashboard';
import { TalentPromptCards } from '@/src/screens/hub/TalentPromptCards';
import { RoleCard } from '@/src/screens/search/RoleCard';
import type { BookingView } from '@/src/shared/dto/booking';
import type { DiscoverRoleView } from '@/src/shared/dto/discovery';
import type { TapeRequestView } from '@/src/shared/dto/tape-request';
import type { HubInvitation, HubView } from '@/src/shared/dto/hub';
import type { TalentPublicView } from '@/src/shared/dto/talent';
import type { TalentPrompt } from '@/src/shared/enums';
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
// Round 4 (design canvas "Talent Home B, picked, no media"): a dashboard.
// The offer banner when an offer awaits the talent's answer, the "Next shoot"
// and "Tape due" small cards when there is data for them, then text-first
// role cards for matching roles (the Roles feed's best-match first page).
// Offers, tapes and roles are read beside the hub and painted with it, each
// best-effort: a failure hides that section, never the screen.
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
  const [tapeDue, setTapeDue] = useState<TapeRequestView | null>(null);
  const [roles, setRoles] = useState<DiscoverRoleView[]>([]);
  // Round 4 set 3 (§1.3): the own profile, for its one-time prompts. Read
  // beside the hub, best-effort like the rest; a pre-set-3 server sends no
  // prompts, so no card shows.
  const [profile, setProfile] = useState<TalentPublicView | null>(null);
  // Prompts answered or dismissed this session: hidden until a later read
  // confirms the server dropped them. The guard drops a profile read that
  // started before the last successful answer or dismiss, so a focus
  // refetch in flight can't bring an answered card back.
  const [resolvedPrompts, setResolvedPrompts] = useState<ReadonlySet<TalentPrompt>>(
    () => new Set(),
  );
  const readGuard = useRef(createReadGuard());

  const fetchHub = useCallback(async () => {
    // Everything the screen shows is read together and painted together: the
    // empty state and the tape row must not flash before the side reads land
    // ("don't paint in stages"). Offers, tapes and roles are best-effort: a
    // failed read keeps what was shown (nothing, on first load).
    const profileToken = readGuard.current.beginRead();
    const [hubRead, offersRead, tapesRead, rolesRead, profileRead] = await Promise.allSettled([
      getHub(),
      collectPages(
        (cursor) => listMyBookings({ folder: 'active', limit: HOME_LIST_PAGE_LIMIT, cursor }),
        HOME_LIST_MAX_PAGES,
      ),
      collectPages(
        (cursor) => listMyTapeRequests({ limit: HOME_LIST_PAGE_LIMIT, cursor }),
        HOME_LIST_MAX_PAGES,
      ),
      listOpenRoles({ sort: 'MATCH', limit: HOME_ROLE_FETCH_LIMIT }),
      getOwnTalentProfile(),
    ]);

    if (hubRead.status === 'rejected') {
      const err: unknown = hubRead.reason;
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
      return;
    }
    if (offersRead.status === 'fulfilled') setOffers(pendingOffersOf(offersRead.value.items));
    if (tapesRead.status === 'fulfilled') setTapeDue(nextTapeDue(tapesRead.value.items));
    if (rolesRead.status === 'fulfilled') setRoles(homeRoleSuggestions(rolesRead.value.items));
    if (profileRead.status === 'fulfilled' && readGuard.current.isFresh(profileToken)) {
      const fresh = profileRead.value;
      setProfile(fresh);
      setResolvedPrompts((prev) => reconcileResolved(prev, fresh));
    }
    setLoad({ status: 'ready', hub: hubRead.value });
  }, [router, t, userId]);

  // Refetch on every focus. The counters move whenever the user acts on any
  // other tab — applying, saving a role, sending a tape — and a stale home
  // screen is the one that gets tapped.
  useFocusEffect(
    useCallback(() => {
      void fetchHub();
    }, [fetchHub]),
  );
  // A block elsewhere cancels bookings and closes chats: re-read now, not
  // only on the next focus (booking-data-events.ts).
  useEffect(() => subscribeBookingDataChanged(() => void fetchHub()), [fetchHub]);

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
            gap: space[4],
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
              <OfferBanner
                offers={offers}
                onPress={(bookingId) =>
                  router.push({ pathname: '/bookings/[id]', params: { id: bookingId } })
                }
              />

              <HubSmallCards
                shoot={load.hub.nextShoot}
                tape={tapeDue}
                onOpenShoot={(bookingId) =>
                  router.push({ pathname: '/bookings/[id]', params: { id: bookingId } })
                }
                onOpenTape={(tape) =>
                  router.push({ pathname: '/tape-requests/[id]', params: { id: tape.id } })
                }
              />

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

              {/* The count row leads to every requested tape: alone when no
                  tape has a deadline, beside the Tape due card when more
                  than that one tape is waiting. */}
              {showTapesRequestedRow(load.hub.counters.tapesRequested, tapeDue !== null) ? (
                <HubShortcuts
                  tapesRequested={load.hub.counters.tapesRequested}
                  onOpenTapes={() => router.push('/(tabs)/tapes')}
                />
              ) : null}

              {profile ? (
                <TalentPromptCards
                  profile={profile}
                  resolved={resolvedPrompts}
                  onAnswered={(prompt, next) => {
                    readGuard.current.noteWrite();
                    setProfile(next);
                    setResolvedPrompts((prev) => new Set(prev).add(prompt));
                  }}
                  onDismissed={(prompt) => {
                    readGuard.current.noteWrite();
                    setResolvedPrompts((prev) => new Set(prev).add(prompt));
                  }}
                />
              ) : null}

              {roles.length > 0 ? (
                <Stack gap={3}>
                  <RolesForYouHeader onSeeAll={() => router.push('/(tabs)/explore')} />
                  {roles.map((role) => (
                    <RoleCard
                      key={role.id}
                      role={role}
                      lang={lang}
                      onPress={() => viewRole(role.id)}
                    />
                  ))}
                </Stack>
              ) : null}

              {/* Nothing needs the talent: say so once, quietly, with the one
                  place to go next. */}
              {isTalentHomeEmpty({
                offers: offers.length,
                nextShoot: load.hub.nextShoot !== null,
                tapeDue: tapeDue !== null,
                invitations: load.hub.invitations.length,
                nextDeadline: load.hub.nextDeadline !== null,
                roles: roles.length,
                prompts: profile ? promptsToShow(profile, resolvedPrompts).length : 0,
              }) ? (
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
            </>
          ) : null}
        </ScrollView>
      </SafeAreaView>
    </View>
  );
}

export default withTalentRoute(HubScreen);
