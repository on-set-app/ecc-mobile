import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, RefreshControl, ScrollView, View } from 'react-native';

import {
  Button,
  EmptyState,
  ListRow,
  NativeHeader,
  ScreenShell,
  Section,
  Segment,
  Stack,
  TabRootScroll,
  Text,
  useNotificationBell,
} from '@/src/design/components';
import { PlusGlyph } from '@/src/design/icons/glyphs';
import { useTheme } from '@/src/design/theme';
import { space } from '@/src/design/tokens';
import { ApiError } from '@/src/lib/api';
import { loadNeedsYou } from '@/src/screens/producer/load-producer-today';
import { NeedsYou, type NeedsYouTarget } from '@/src/screens/producer/ProducerToday';
import { getOwnProducerProfile } from '@/src/lib/producer-client';
import { buildNeedsYou, type NeedsYouRow } from '@/src/lib/producer-today';
import type { ProducerVerificationSummary } from '@/src/lib/producer-verification';
import {
  producerVerificationBanner,
  type ProducerVerificationState,
} from '@/src/lib/producer-verification-state';
import { listOwnVerifications, loadProducerVerificationSummary } from '@/src/lib/verification-client';
import { listOwnProjects, listOwnProjectStats } from '@/src/lib/project-client';
import { listMyProjectInvites } from '@/src/lib/project-team-client';
import { withProducerRoute } from '@/src/lib/route-guard';
import { VERIFY_PRODUCER_ROUTE } from '@/src/lib/verification-routes';
import {
  DEFAULT_PROJECT_SEGMENT,
  parseProjectSegment,
  partitionProjects,
  PROJECT_SEGMENTS,
  takeProjectShelf,
  type ProjectSegment,
} from '@/src/lib/project-segments';
import { ProjectRow } from '@/src/screens/projects/ProjectRow';
import type { ProjectView } from '@/src/shared/dto/project';
import { Roles } from '@/src/shared/enums';
import { useSession } from '@/src/store/session';

// =============================================================================
// R-01 Projects — the producer's tab root and home (UI/UX step 4a).
// -----------------------------------------------------------------------------
// The tab's bar: the large title, the bell (this is the producer's home tab)
// and "+" for a new project as bar items. No
// floating primary on a tab root (DESIGN.md).
//
// Then "Needs you": one inset group, led by the account's rows (verify the
// account, the verification in review, project invitations), then up to three rows (new applicants on
// a role, offers waiting for a reply, a shoot coming up or bookings to mark
// complete; src/lib/producer-today.ts), each opening the project board on the
// right segment or the booking. The list paints first; "Needs you" fills in
// after, in a slot held open on the first load so the cards are not pushed
// down under the producer's thumb (it closes if nothing needs them). The producer Bookings tab is retired: a
// project's bookings live on its board's Booked segment.
//
// Then one segmented control, Live · Drafts · Finished, and a card per
// project (ProjectRow) with its status chip and, when there are any, its new
// applicants as the gold count (the Projects tab's number, per project); an archived draft says
// Archived. A card opens the project page. Finishing or archiving a project
// is in that page's "…" menu, which lands back here on the shelf it moved to
// (`?segment=drafts|finished`, applied once). Last, "Create a project".
// Talents who reach this route directly see a quiet "this is for producers"
// view; the tab bar hides the tab from them.
// =============================================================================

type Load =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; projects: ProjectView[] };

/** The summary read failed (not a 404): nothing is known about the banner. */
const SUMMARY_FAILED = 'failed';
type SummaryRead = ProducerVerificationSummary | null | typeof SUMMARY_FAILED;

const ADD_GLYPH_SIZE = 20;
/** The slot held for "Needs you" on the first load: its header and one row. */
const NEEDS_YOU_SLOT_HEIGHT = 104;

/** Null until the first read lands: the slot is held open meanwhile. */
type NeedsYouState = { rows: readonly NeedsYouRow[]; capped: boolean } | null;

function ProjectsTab() {
  const theme = useTheme();
  const session = useSession();

  // During hydration hold the screen quiet (a spinner, not the NotProducer
  // splash) so a deep link landing during app start doesn't flash "for
  // producers" before the session resolves.
  if (session.status === 'loading') {
    return (
      <ScreenShell>
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <ActivityIndicator color={theme.text.secondary} />
        </View>
      </ScreenShell>
    );
  }

  const isProducer = session.status === 'signed-in' && session.pair.user.role === Roles.PRODUCER;
  if (!isProducer) return <NotProducerView />;

  return (
    <ScreenShell underTabBar>
      <ProjectsList />
    </ScreenShell>
  );
}

function ProjectsList() {
  const { t } = useTranslation();
  const theme = useTheme();
  const bell = useNotificationBell();
  const router = useRouter();
  const [load, setLoad] = useState<Load>({ status: 'loading' });
  const [refreshing, setRefreshing] = useState(false);
  const [segment, setSegment] = useState<ProjectSegment>(DEFAULT_PROJECT_SEGMENT);
  // The project page's "…" menu lands here on the shelf a project moved to. The param
  // is applied once and cleared, so the next visit keeps the producer's pick.
  const params = useLocalSearchParams<{ segment?: string }>();
  const [seenSegment, setSeenSegment] = useState<string | undefined>(undefined);
  if (params.segment !== seenSegment) {
    setSeenSegment(params.segment);
    const landing = parseProjectSegment(params.segment);
    if (landing) setSegment(landing);
  }
  useEffect(() => {
    if (params.segment !== undefined) router.setParams({ segment: undefined });
  }, [router, params.segment]);
  // "Needs you" rows. Best-effort like the stats: a failed read leaves its
  // row out, never the screen or the other rows.
  const [needsYou, setNeedsYou] = useState<NeedsYouState>(null);
  // The latest "Needs you" read: an older one landing late is dropped.
  const needsRequestRef = useRef(0);
  // Q2.2 (P-17): whether the producer's own account is verified yet. Kept
  // separate from `load` — a failure to fetch it must not block the list,
  // and `null` (still loading / unknown) intentionally renders no banner
  // rather than flashing an incorrect "verify" prompt.
  const [verification, setVerification] = useState<ProducerVerificationState | null>(null);
  // UX phase B6: pending invitations onto other producers' projects. A row
  // above the list while there are any; best-effort, like the stats.
  const [projectInvites, setProjectInvites] = useState(0);
  // Each project's new applicants (its stats' newCount), shown on its card.
  // Kept from the last read that answered.
  const [newByProject, setNewByProject] = useState<ReadonlyMap<string, number>>(() => new Map());
  const hasLoadedRef = useRef(false);

  const onCreate = useCallback(() => router.push('/projects/new' as never), [router]);
  const onOpen = useCallback(
    (id: string) => router.push({ pathname: '/projects/[id]', params: { id } } as never),
    [router],
  );
  const onOpenNeed = useCallback(
    (target: NeedsYouTarget) => {
      if (target.kind === 'booking') {
        router.push({ pathname: '/bookings/[id]', params: { id: target.bookingId } } as never);
        return;
      }
      router.push({
        pathname: '/projects/[id]',
        params: {
          id: target.projectId,
          segment: target.segment,
          ...(target.roleId ? { roleId: target.roleId } : {}),
        },
      } as never);
    },
    [router],
  );

  const refresh = useCallback(async () => {
    try {
      // The list is awaited; the stats (for Needs you) and the rest settle
      // alongside, and a failure there never takes the screen down.
      const [projects, statRows, profile, verifications, summary, inviteCount] = await Promise.all([
        listOwnProjects(),
        listOwnProjectStats().catch(() => null),
        getOwnProducerProfile().catch(() => null),
        listOwnVerifications().catch(() => null),
        // Null = a server without the summary (404): the set-1 rules below.
        loadProducerVerificationSummary().catch((): SummaryRead => SUMMARY_FAILED),
        // Project invitations (B6): a failed read shows no row.
        listMyProjectInvites()
          .then((result) => result.items.length)
          .catch(() => 0),
      ]);
      setLoad({ status: 'ready', projects });
      setProjectInvites(inviteCount);
      if (statRows) setNewByProject(new Map(statRows.map((row) => [row.projectId, row.newCount])));
      // "Needs you" needs the projects (live ones only) and the stats. Read
      // after the list paints, into its held slot; each row settles on its
      // own and the read never throws.
      needsRequestRef.current += 1;
      const request = needsRequestRef.current;
      void loadNeedsYou(projects, statRows)
        .then((needs) => ({ rows: buildNeedsYou(needs), capped: !needs.bookingsComplete }))
        .catch(() => ({ rows: [], capped: false }))
        .then((next) => {
          if (request === needsRequestRef.current) setNeedsYou(next);
        });
      // The summary decides when the server has one (the same read as the
      // Me row and the go-live note); a failed read of it says nothing new,
      // so the banner on screen stays as it is.
      if (summary !== SUMMARY_FAILED) {
        const banner = producerVerificationBanner({
          summary,
          verified: profile ? profile.verified : null,
          verifications,
        });
        if (banner !== null || summary !== null) setVerification(banner);
      }
      hasLoadedRef.current = true;
    } catch (err) {
      if (!hasLoadedRef.current) {
        const message = err instanceof ApiError ? err.message : t('projects.errors.load');
        setLoad({ status: 'error', message });
      }
      // else: keep existing data (stale-while-revalidate)
    }
  }, [t]);

  useFocusEffect(
    useCallback(() => {
      // A project page's Finish, Archive or Delete draft asked for a shelf.
      const shelf = takeProjectShelf();
      if (shelf) setSegment(shelf);
      void refresh();
    }, [refresh]),
  );

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await refresh();
    setRefreshing(false);
  }, [refresh]);

  const projects = load.status === 'ready' ? load.projects : null;
  const shelves = useMemo(() => partitionProjects(projects ?? []), [projects]);

  // The account's own rows, first in Needs you (the design draws no banner):
  // Q2.2 (P-17) says up front that verification gates publishing, before a
  // producer walks the whole composer and gets refused at Submit (only once
  // we know for sure, never during the first fetch); B6's invitations onto
  // other producers' projects follow.
  const accountRows: ReactElement[] = [];
  if (verification === 'none') {
    accountRows.push(
      <ListRow
        key="verify"
        icon="lock"
        title={t('projects.verifyBanner.title')}
        subtitle={t('projects.needsYou.verifySubtitle')}
        onPress={() => router.push(VERIFY_PRODUCER_ROUTE as never)}
      />,
    );
  } else if (verification === 'pending') {
    accountRows.push(
      <ListRow
        key="verify-pending"
        icon="clock"
        title={t('projects.verifyBanner.pendingTitle')}
        subtitle={t('projects.needsYou.verifyPendingSubtitle')}
      />,
    );
  }
  if (projectInvites > 0) {
    accountRows.push(
      <ListRow
        key="invites"
        icon="paperplane"
        title={t('projectInvites.row', { count: projectInvites })}
        subtitle={t('projectInvites.rowSubtitle')}
        onPress={() => router.push('/project-invites' as never)}
      />,
    );
  }

  // The bar: the large title, the bell and "+". "+" hides on the empty
  // state, whose own button says the same.
  const titleBar = (
    <NativeHeader
      title={t('projects.title')}
      items={[
        bell,
        projects !== null && projects.length > 0 && {
          type: 'button',
          label: t('projects.addA11y'),
          sf: 'plus',
          glyph: (color) => <PlusGlyph size={ADD_GLYPH_SIZE} color={color} />,
          onPress: onCreate,
        },
      ]}
    />
  );

  if (load.status === 'loading') {
    return (
      <View
        style={{
          flex: 1,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        {titleBar}
        <ActivityIndicator color={theme.text.secondary} />
      </View>
    );
  }
  if (load.status === 'error') {
    return (
      <View
        style={{
          flex: 1,
          alignItems: 'center',
          justifyContent: 'center',
          paddingHorizontal: space[6],
        }}
      >
        {titleBar}
        <Stack gap={3} style={{ alignItems: 'center' }}>
          <Text variant="title3" align="center">
            {t('projects.errors.title')}
          </Text>
          <Text variant="callout" tone="secondary" align="center">
            {load.message}
          </Text>
          <Button label={t('projects.errors.retry')} variant="secondary" size="md" onPress={refresh} />
        </Stack>
      </View>
    );
  }

  return (
    // The bar follows this list: the large title collapses as it scrolls.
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
          onRefresh={onRefresh}
          tintColor={theme.text.secondary}
          colors={[theme.text.secondary]}
        />
      }
    >
      {titleBar}

      {needsYou ? (
        <NeedsYou rows={needsYou.rows} capped={needsYou.capped} onOpen={onOpenNeed} accountRows={accountRows} />
      ) : (
        <View
          style={{ minHeight: NEEDS_YOU_SLOT_HEIGHT, alignItems: 'center', justifyContent: 'center' }}
          accessible
          accessibilityLabel={t('common.loading')}
        >
          <ActivityIndicator color={theme.text.secondary} />
        </View>
      )}

      {load.projects.length === 0 ? (
        <EmptyState message={t('projects.empty')} />
      ) : (
        <Stack gap={3}>
          {/* No counts on the segments: an empty shelf says so in its own
              line. A card carries its project's new applicants. */}
          <Segment
            value={segment}
            onChange={setSegment}
            options={PROJECT_SEGMENTS.map((key) => ({
              value: key,
              label: t(`projects.segments.${key}`),
            }))}
          />
          {shelves[segment].length === 0 ? (
            <EmptyState message={t(`projects.segmentEmpty.${segment}`)} />
          ) : (
            <Stack gap={3}>
              {shelves[segment].map((p) => (
                <ProjectRow
                  key={p.id}
                  project={p}
                  newCount={newByProject.get(p.id)}
                  onPress={() => onOpen(p.id)}
                />
              ))}
            </Stack>
          )}
        </Stack>
      )}

      {/* The way to a first project, and to every next one. */}
      <Section title={t('projects.createSection')}>
        <Button
          label={t('projects.createCta')}
          variant="secondary"
          size="lg"
          fullWidth
          leadingIcon={<PlusGlyph size={16} color={theme.text.primary} />}
          onPress={onCreate}
        />
      </Section>
    </ScrollView>
    </TabRootScroll>
  );
}

function NotProducerView() {
  const { t } = useTranslation();
  return (
    <ScreenShell>
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: space[6] }}>
        <Stack gap={3} style={{ alignItems: 'center', maxWidth: 360 }}>
          <Text variant="title2" align="center" accessibilityRole="header">
            {t('projects.notProducer.title')}
          </Text>
          <Text variant="callout" tone="secondary" align="center">
            {t('projects.notProducer.subtitle')}
          </Text>
        </Stack>
      </View>
    </ScreenShell>
  );
}

export default withProducerRoute(ProjectsTab);
