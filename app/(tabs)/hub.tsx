import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, RefreshControl, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button, NotificationBell, Stack, Text } from '@/src/design/components';
import { StateIllustration } from '@/src/design/illustrations/StateIllustration';
import { useTheme } from '@/src/design/theme';
import { MIN_TOUCH_TARGET, space } from '@/src/design/tokens';
import { useTabBarInset } from '@/src/design/use-tab-bar-inset';
import { useBookingDataChanged } from '@/src/lib/booking-data-events';
import { ApiError } from '@/src/lib/api';
import { apiErrorCopy } from '@/src/lib/api-error-copy';
import { listMyBookings } from '@/src/lib/booking-client';
import { collectPages } from '@/src/lib/collect-pages';
import { listOpenRoles } from '@/src/lib/discovery-client';
import { getHub } from '@/src/lib/hub-client';
import { pendingOffersOf } from '@/src/lib/pending-offers';
import { withTalentRoute } from '@/src/lib/route-guard';
import {
  HOME_LIST_MAX_PAGES,
  HOME_LIST_PAGE_LIMIT,
  HOME_ROLE_FETCH_LIMIT,
  homeRoleSuggestions,
  offerCard,
  roleRows,
  todayLayout,
  upNextRows,
  type UpNextRow,
} from '@/src/lib/talent-home';
import { getOwnTalentProfile } from '@/src/lib/talent-client';
import {
  createReadGuard,
  promptsToShow,
  reconcileResolved,
} from '@/src/lib/talent-prompt-sync';
import {
  OfferCard,
  RetryLine,
  RolesForYou,
  TodaySkeleton,
  UpNextCard,
} from '@/src/screens/hub/TodaySections';
import { TalentPromptCards } from '@/src/screens/hub/TalentPromptCards';
import type { BookingView } from '@/src/shared/dto/booking';
import type { DiscoverRoleView } from '@/src/shared/dto/discovery';
import type { HubView } from '@/src/shared/dto/hub';
import type { TalentPublicView } from '@/src/shared/dto/talent';
import type { TalentPrompt } from '@/src/shared/enums';
import { markProfileMissing, useSession } from '@/src/store/session';

// =============================================================================
// Today: the talent's landing screen (simplification step 5, mockup
// "TalentToday").
// -----------------------------------------------------------------------------
// One ordered list under the large title, in the order of what needs the
// talent first:
//   1. the offer waiting longest for an answer: a card with the amber
//      "View offer" button (the screen's one primary action),
//   2. "Up next": next shoot, invitations to apply (open Apps on its
//      Invitations segment), the saved role closing soonest, the profile
//      nudge; rows with nothing to say are left out, an empty card is not
//      drawn,
//   3. one-time profile questions (round 4 set 3), answered in place,
//   4. "Roles for you" with "See all" (the Roles tab).
// The ordering and wording live in src/lib/talent-home.ts (tested).
//
// `GET /talents/me/hub` answers the shoot, the deadline and the invitations;
// offers, roles and the own profile are read beside it and painted with it,
// each best-effort: a failure hides that section, never the screen.
//
// The route is `hub` rather than `index`: `index` is the profile ("Me") and
// persisted Notification.actionRoute rows point at the tab paths that already
// exist. `app/index.tsx` sends talents here on launch.
// =============================================================================

type Load =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | {
      status: 'ready';
      /** Null when the hub read failed; `hubError` then says why. */
      hub: HubView | null;
      hubError: string | null;
      offersFailed: boolean;
      rolesFailed: boolean;
    };

/** Today's invitations row opens the Apps tab on its Invitations segment. */
const APPS_INVITATIONS = {
  pathname: '/(tabs)/applications',
  params: { segment: 'invitations' },
} as const;

function HubScreen() {
  const { t, i18n } = useTranslation();
  const lang: 'en' | 'ar' = i18n.language.startsWith('ar') ? 'ar' : 'en';
  const theme = useTheme();
  const tabBar = useTabBarInset();
  const router = useRouter();
  const session = useSession();
  const userId = session.status === 'signed-in' ? session.pair.user.id : null;

  const [load, setLoad] = useState<Load>({ status: 'loading' });
  const [refreshing, setRefreshing] = useState(false);
  // Offers waiting for an answer, oldest first. Not part of the hub
  // aggregate, so read alongside it.
  const [offers, setOffers] = useState<BookingView[]>([]);
  const [roles, setRoles] = useState<DiscoverRoleView[]>([]);
  // The own profile: its completeness nudge and its one-time prompts.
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
    // Everything is read together and painted together: the empty state
    // must not flash before the side reads land. A failed side read keeps
    // what was shown (nothing, on first load).
    const profileToken = readGuard.current.beginRead();
    const [hubRead, offersRead, rolesRead, profileRead] = await Promise.allSettled([
      getHub(),
      collectPages(
        (cursor) => listMyBookings({ folder: 'active', limit: HOME_LIST_PAGE_LIMIT, cursor }),
        HOME_LIST_MAX_PAGES,
      ),
      listOpenRoles({ sort: 'MATCH', limit: HOME_ROLE_FETCH_LIMIT }),
      getOwnTalentProfile(),
    ]);

    let hubError: string | null = null;
    if (hubRead.status === 'rejected') {
      const err: unknown = hubRead.reason;
      // A talent with no profile yet gets a 404 here. That is a first-run
      // state, not a failure: send them to the wizard.
      if (err instanceof ApiError && err.status === 404) {
        if (userId) markProfileMissing(userId);
        router.replace('/talent-onboarding');
        return;
      }
      hubError = apiErrorCopy(err, t, { fallbackKey: 'common.errorGeneric' });
    }
    const reads = {
      hubFailed: hubError !== null,
      offersFailed: offersRead.status === 'rejected',
      rolesFailed: rolesRead.status === 'rejected',
    };
    // Every list read failed: one full-screen error (todayLayout decides).
    if (todayLayout(reads, { offers: 0, upNext: 0, roles: 0, prompts: 0 }).kind === 'error') {
      setLoad({ status: 'error', message: hubError ?? t('common.errorGeneric') });
      return;
    }
    if (offersRead.status === 'fulfilled') setOffers(pendingOffersOf(offersRead.value.items));
    if (rolesRead.status === 'fulfilled') setRoles(homeRoleSuggestions(rolesRead.value.items));
    if (profileRead.status === 'fulfilled' && readGuard.current.isFresh(profileToken)) {
      const fresh = profileRead.value;
      setProfile(fresh);
      setResolvedPrompts((prev) => reconcileResolved(prev, fresh));
    }
    setLoad({
      status: 'ready',
      hub: hubRead.status === 'fulfilled' ? hubRead.value : null,
      hubError,
      offersFailed: reads.offersFailed,
      rolesFailed: reads.rolesFailed,
    });
  }, [router, t, userId]);

  // Refetch on every focus: answering an offer, applying or editing the
  // profile on another screen changes what Today should say.
  useFocusEffect(
    useCallback(() => {
      void fetchHub();
    }, [fetchHub]),
  );
  // A block elsewhere cancels bookings and closes chats: re-read now, not
  // only on the next focus (booking-data-events.ts).
  useBookingDataChanged(() => void fetchHub());

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await fetchHub();
    setRefreshing(false);
  }, [fetchHub]);

  const openBooking = useCallback(
    (bookingId: string) => router.push({ pathname: '/bookings/[id]', params: { id: bookingId } }),
    [router],
  );
  const openRole = useCallback(
    (roleId: string) => router.push({ pathname: '/roles/[id]', params: { id: roleId } }),
    [router],
  );
  const openRolesTab = useCallback(() => router.navigate('/(tabs)/explore'), [router]);

  const openUpNext = useCallback(
    (row: UpNextRow) => {
      switch (row.kind) {
        case 'shoot':
          openBooking(row.bookingId);
          return;
        case 'invitations':
          router.navigate(APPS_INVITATIONS);
          return;
        case 'deadline':
          openRole(row.roleId);
          return;
        case 'profile':
          router.push('/profile-complete' as never);
          return;
      }
    },
    [openBooking, openRole, router],
  );

  const hub = load.status === 'ready' ? load.hub : null;
  const offer = useMemo(() => offerCard(offers, lang, t), [offers, lang, t]);
  const upNext = useMemo(
    () =>
      hub
        ? upNextRows(
            {
              nextShoot: hub.nextShoot,
              invitations: hub.invitations,
              pendingInvitations: hub.counters.pendingInvitations,
              nextDeadline: hub.nextDeadline,
              profile,
            },
            lang,
            t,
          )
        : [],
    [hub, profile, lang, t],
  );
  const roleList = useMemo(() => roleRows(roles, lang, t), [roles, lang, t]);
  const promptCount = profile ? promptsToShow(profile, resolvedPrompts).length : 0;
  const layout =
    load.status === 'ready'
      ? todayLayout(
          {
            hubFailed: load.hub === null,
            offersFailed: load.offersFailed,
            rolesFailed: load.rolesFailed,
          },
          {
            offers: offers.length,
            upNext: upNext.length,
            roles: roleList.length,
            prompts: promptCount,
          },
        )
      : null;
  // Full-screen retry goes back to the skeleton; an inline retry keeps
  // what is drawn and repaints when the reads land.
  const retry = () => {
    setLoad({ status: 'loading' });
    void fetchHub();
  };
  const retryInline = () => void fetchHub();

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
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[3] }}>
            <Text variant="largeTitle" accessibilityRole="header" style={{ flex: 1 }}>
              {t('home.title')}
            </Text>
            <NotificationBell />
          </View>

          {load.status === 'loading' ? (
            <TodaySkeleton />
          ) : load.status === 'error' || layout?.kind !== 'list' ? (
            <Stack gap={3} style={{ alignItems: 'center', paddingVertical: space[8] }}>
              <Text variant="callout" tone="secondary" align="center">
                {load.status === 'error' ? load.message : t('common.errorGeneric')}
              </Text>
              <Button label={t('common.retry')} variant="secondary" size="md" onPress={retry} />
            </Stack>
          ) : (
            <>
              {offer ? <OfferCard offer={offer} onOpen={openBooking} /> : null}

              {/* The hub read failed: its retry stands where Up next would be. */}
              {layout.upNextError ? (
                <RetryLine
                  message={load.status === 'ready' ? (load.hubError ?? '') : ''}
                  onRetry={retryInline}
                />
              ) : (
                <UpNextCard rows={upNext} onPress={openUpNext} />
              )}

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

              <RolesForYou roles={roleList} onOpen={openRole} onSeeAll={openRolesTab} />

              {/* Nothing needs the talent: say so once, quietly, with the one
                  place to go next. Never while a read failed: then retry. */}
              {layout.footer === 'allClear' ? (
                <Stack gap={3} style={{ alignItems: 'center' }}>
                  <StateIllustration kind="next-scene" />
                  <Text align="center" variant="callout" tone="secondary">
                    {t('home.allClear')}
                  </Text>
                  <Pressable
                    onPress={openRolesTab}
                    accessibilityRole="button"
                    style={{ minHeight: MIN_TOUCH_TARGET, justifyContent: 'center' }}
                  >
                    <Text variant="label" tone="accent">
                      {t('home.allClearCta')}
                    </Text>
                  </Pressable>
                </Stack>
              ) : layout.footer === 'retry' ? (
                <RetryLine message={t('home.partialError')} onRetry={retryInline} />
              ) : null}
            </>
          )}
        </ScrollView>
      </SafeAreaView>
    </View>
  );
}

export default withTalentRoute(HubScreen);
