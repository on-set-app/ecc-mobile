import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { RefreshControl, ScrollView } from 'react-native';

import { EmptyState, NativeHeader, ScreenShell, TabRootScroll, useNotificationBell } from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { space } from '@/src/design/tokens';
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
  sampleOffer,
  sampleRole,
  sampleUpNextRow,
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
  SampleOfferCard,
  SampleRoles,
  TodaySkeleton,
  UpNextCard,
} from '@/src/screens/hub/TodaySections';
import { TalentPromptCards } from '@/src/screens/hub/TalentPromptCards';
import type { BookingView } from '@/src/shared/dto/booking';
import type { DiscoverRoleView } from '@/src/shared/dto/discovery';
import type { HubView } from '@/src/shared/dto/hub';
import type { TalentPublicView } from '@/src/shared/dto/talent';
import type { TalentPrompt } from '@/src/shared/enums';
import { useBadges } from '@/src/store/badges';
import { markProfileMissing, useSession } from '@/src/store/session';

// =============================================================================
// Today: the talent's landing screen.
// -----------------------------------------------------------------------------
// The tab's native bar (large title, the bell bar item), then one
// ordered list, in the order of what needs the talent first:
//   1. the offer waiting longest for an answer: a card with the gold
//      "View offer" button (the screen's one primary action),
//   2. "Up next": next shoot, invitations to apply (the Invitations
//      screen), the saved role closing soonest, the profile nudge, then
//      My applications; rows with nothing to say are left out,
//   3. one-time profile questions (round 4 set 3), answered in place,
//   4. "Roles for you": four role tiles in two columns, "See all" (the
//      Roles tab).
// A section with nothing real shows one sample instead, tagged "Example"
// and never opened as a real item, with a button to somewhere real: the
// offer's goes to My applications, the role's to the Roles tab; Up next's
// sample row sits above My applications (talent-home's homeSamples).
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

function HubScreen() {
  const { t, i18n } = useTranslation();
  const lang: 'en' | 'ar' = i18n.language.startsWith('ar') ? 'ar' : 'en';
  const theme = useTheme();
  const bell = useNotificationBell();
  const router = useRouter();
  const session = useSession();
  const badges = useBadges();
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
  const openApplications = useCallback(() => router.push('/my-applications' as never), [router]);

  const openUpNext = useCallback(
    (row: UpNextRow) => {
      switch (row.kind) {
        case 'shoot':
          openBooking(row.bookingId);
          return;
        case 'invitations':
          router.push('/invitations' as never);
          return;
        case 'deadline':
          openRole(row.roleId);
          return;
        case 'profile':
          // The editor that adds what the row names (talent-home's route).
          router.push(row.route as never);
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
              nextDeadline: hub.nextDeadline,
              profile,
            },
            lang,
            t,
          )
        : [],
    [hub, profile, lang, t],
  );
  // The samples are dated from today, so they never look old.
  const samples = useMemo(
    () => ({
      offer: sampleOffer(lang, t),
      upNext: sampleUpNextRow(lang, t),
      role: sampleRole(lang, t),
    }),
    [lang, t],
  );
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
            roles: roles.length,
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
    <ScreenShell underTabBar>
      {/* The bar follows this list: the large title collapses as it scrolls. */}
      <TabRootScroll>
      <ScrollView
        // The large title collapses into the bar as the list scrolls.
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{
          paddingHorizontal: space[4],
          paddingTop: space[2],
          paddingBottom: space[16],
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

        {load.status === 'loading' ? (
          <TodaySkeleton />
        ) : load.status === 'error' || layout?.kind !== 'list' ? (
          <EmptyState
            message={load.status === 'error' ? load.message : t('common.errorGeneric')}
            action={{ label: t('common.retry'), onPress: retry }}
          />
        ) : (
          <>
            {offer ? (
              <OfferCard offer={offer} onOpen={openBooking} />
            ) : layout.samples.offer ? (
              <SampleOfferCard sample={samples.offer} onCta={openApplications} />
            ) : null}

            {/* The hub read failed: its retry stands above Up next, which
                keeps the way to My applications (it needs no read). */}
            {layout.upNextError ? (
              <RetryLine
                message={load.status === 'ready' ? (load.hubError ?? '') : ''}
                onRetry={retryInline}
              />
            ) : null}
            <UpNextCard
              rows={layout.upNextError ? [] : upNext}
              newInvitations={badges.roles}
              sample={layout.samples.upNext ? samples.upNext : null}
              onPress={openUpNext}
              onOpenApplications={openApplications}
            />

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

            {layout.samples.roles ? (
              <SampleRoles sample={samples.role} onCta={openRolesTab} />
            ) : (
              <RolesForYou roles={roles} lang={lang} onOpen={openRole} onSeeAll={openRolesTab} />
            )}

            {/* Nothing real drawn because a side read failed: say so, with
                Retry. (Nothing failed: the samples are the empty Today.) */}
            {layout.footer === 'retry' ? (
              <RetryLine message={t('home.partialError')} onRetry={retryInline} />
            ) : null}
          </>
        )}
      </ScrollView>
      </TabRootScroll>
      <NativeHeader title={t('home.title')} items={[bell]} />
    </ScreenShell>
  );
}

export default withTalentRoute(HubScreen);
