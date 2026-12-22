import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, View } from 'react-native';

import {
  Button,
  ListGroup,
  ListRow,
  NotificationBell,
  ProjectStatusBadge,
  ProjectTypeTile,
  ScreenShell,
  Segment,
  Stack,
  Text,
} from '@/src/design/components';
import { PersonGlyph, PlusGlyph } from '@/src/design/icons/glyphs';
import { StateIllustration } from '@/src/design/illustrations/StateIllustration';
import { useTheme } from '@/src/design/theme';
import { radius, space } from '@/src/design/tokens';
import { useTabBarInset } from '@/src/design/use-tab-bar-inset';
import { ApiError } from '@/src/lib/api';
import { loadNeedsYou } from '@/src/screens/producer/load-producer-today';
import { NeedsYou, type NeedsYouTarget } from '@/src/screens/producer/ProducerToday';
import { locationLabel } from '@/src/lib/location-labels';
import { getOwnProducerProfile } from '@/src/lib/producer-client';
import { buildNeedsYou, type NeedsYouRow } from '@/src/lib/producer-today';
import type { ProducerVerificationSummary } from '@/src/lib/producer-verification';
import {
  producerVerificationBanner,
  type ProducerVerificationState,
} from '@/src/lib/producer-verification-state';
import { listOwnVerifications, loadProducerVerificationSummary } from '@/src/lib/verification-client';
import { listOwnProjects, listOwnProjectStats } from '@/src/lib/project-client';
import { isolate } from '@/src/lib/bidi';
import { projectPermissionOf } from '@/src/lib/project-team';
import { listMyProjectInvites } from '@/src/lib/project-team-client';
import { withProducerRoute } from '@/src/lib/route-guard';
import { VERIFY_PRODUCER_ROUTE } from '@/src/lib/verification-routes';
import {
  DEFAULT_PROJECT_SEGMENT,
  partitionProjects,
  PROJECT_SEGMENTS,
  type ProjectSegment,
} from '@/src/lib/project-segments';
import {
  hasAnyCount,
  indexStats,
  statsByProjectId,
  toCardCounters,
  type CardCounters,
  type StatsIndex,
} from '@/src/lib/project-stats';
import { BarGlyphButton } from '@/src/screens/projects/BarGlyphButton';
import { formatProjectWhen } from '@/src/screens/projects/format-date';
import { VerifyBanner, VerifyPendingNote } from '@/src/screens/projects/VerifyBanner';
import type { ProjectView } from '@/src/shared/dto/project';
import { Roles, type ProjectStatus } from '@/src/shared/enums';
import { useSession } from '@/src/store/session';
import { useProjectTypeDisplay } from '@/src/store/project-types';

// =============================================================================
// R-01 Projects — the producer's tab root and home (simplification step 4,
// design canvas "ProducerProjects").
// -----------------------------------------------------------------------------
// Large title with the bar items trailing on the same row: the bell (this is
// the producer's home tab) and a plain ink "+" for a new project. No floating
// primary on a tab root (DESIGN.md).
//
// Then "Needs you": one inset group with up to three rows (new applicants on
// a role, offers waiting for a reply, a shoot coming up or bookings to mark
// complete; src/lib/producer-today.ts), each opening the project board on the
// right segment or the booking. The list paints first; "Needs you" fills in
// after, in a slot held open on the first load so the cards are not pushed
// down under the producer's thumb (it closes if nothing needs them). The producer Bookings tab is retired: a
// project's bookings live on its board's Booked segment.
//
// Then one segmented control, Live · Drafts · Finished with their counts,
// and a card per project: the project-type tile (projects have no media),
// the title with an amber "N new" when unseen applicants wait, one meta line
// "Type · dates · place", and the funnel as a sentence ("24 applied · 5
// shortlisted · 2 booked"). A card opens the project's board. Wrapping a
// project up lives in the project's "…" menu, so cards carry no buttons.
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

/** The status a whole shelf shares: repeating it on every card is noise. */
const SHELF_STATUS: Partial<Record<ProjectSegment, ProjectStatus>> = {
  live: 'PUBLISHED',
  finished: 'CLOSED',
};

const ADD_GLYPH_SIZE = 22;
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
  const tabBar = useTabBarInset();
  const router = useRouter();
  const [load, setLoad] = useState<Load>({ status: 'loading' });
  const [refreshing, setRefreshing] = useState(false);
  const [segment, setSegment] = useState<ProjectSegment>(DEFAULT_PROJECT_SEGMENT);
  const [stats, setStats] = useState<StatsIndex | null>(null);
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
      // Counts are decoration on a list that must render without them. The
      // list is awaited; the stats settle alongside and a failure there
      // leaves the cards countless rather than taking the screen down.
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
      if (statRows) setStats(indexStats(statRows));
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

  // The title row is the screen's bar: large title leading, bell and "+"
  // trailing. "+" hides on the empty state, whose own button says the same.
  const titleRow = (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[1] }}>
      <Text variant="largeTitle" accessibilityRole="header" numberOfLines={1} style={{ flex: 1 }}>
        {t('projects.title')}
      </Text>
      <NotificationBell />
      {projects && projects.length > 0 ? (
        <BarGlyphButton accessibilityLabel={t('projects.addA11y')} onPress={onCreate}>
          <PlusGlyph size={ADD_GLYPH_SIZE} color={theme.text.primary} />
        </BarGlyphButton>
      ) : null}
    </View>
  );

  // The shell lets this list run under the floating tab bar, so the two
  // states that do not scroll keep themselves above it.
  if (load.status === 'loading') {
    return (
      <View
        style={{
          flex: 1,
          alignItems: 'center',
          justifyContent: 'center',
          paddingBottom: tabBar.overlap,
        }}
      >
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
          paddingBottom: tabBar.overlap,
        }}
      >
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
          onRefresh={onRefresh}
          tintColor={theme.text.secondary}
          colors={[theme.text.secondary]}
        />
      }
    >
      {titleRow}

      {/* Q2.2 (P-17): say up front that verification gates publishing,
          before a producer walks the whole composer and gets refused at
          Submit. Only once we know for sure — never during the first fetch. */}
      {verification === 'none' ? (
        <VerifyBanner onPress={() => router.push(VERIFY_PRODUCER_ROUTE as never)} />
      ) : null}
      {verification === 'pending' ? <VerifyPendingNote /> : null}

      {projectInvites > 0 ? (
        <ListGroup>
          <ListRow
            title={t('projectInvites.row', { count: projectInvites })}
            subtitle={t('projectInvites.rowSubtitle')}
            leading={<PersonGlyph size={20} color={theme.text.primary} />}
            chevron
            onPress={() => router.push('/project-invites' as never)}
          />
        </ListGroup>
      ) : null}

      {needsYou ? (
        <NeedsYou rows={needsYou.rows} capped={needsYou.capped} onOpen={onOpenNeed} />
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
        <EmptyState onCreate={onCreate} />
      ) : (
        <Stack gap={3}>
          {/* Counts live on the segments so an empty shelf reads as "nothing
              here yet" rather than "the list failed to load". */}
          <Segment
            value={segment}
            onChange={setSegment}
            options={PROJECT_SEGMENTS.map((key) => ({
              value: key,
              label: `${t(`projects.segments.${key}`)} ${shelves[key].length}`,
            }))}
          />
          {shelves[segment].length === 0 ? (
            <Stack gap={3} style={{ alignItems: 'center', paddingVertical: space[8], paddingHorizontal: space[4] }}>
              <StateIllustration kind="next-scene" />
              <Text variant="callout" tone="secondary" align="center">
                {t(`projects.segmentEmpty.${segment}`)}
              </Text>
            </Stack>
          ) : (
            <Stack gap={3}>
              {shelves[segment].map((p) => (
                <ProjectCard
                  key={p.id}
                  project={p}
                  showStatus={SHELF_STATUS[segment] !== p.status}
                  counters={stats ? toCardCounters(statsByProjectId(stats, p.id)) : null}
                  onPress={() => onOpen(p.id)}
                />
              ))}
            </Stack>
          )}
        </Stack>
      )}
    </ScrollView>
  );
}

// One project, tapped as a whole: the project-type tile leading, then the
// title with an amber "N new" trailing, one meta line "Type · dates · place",
// and the funnel as a sentence. A status tag only where it tells the producer
// something the shelf does not.
function ProjectCard({
  project,
  showStatus,
  counters,
  onPress,
}: {
  project: ProjectView;
  showStatus: boolean;
  /** Null while the stats load or when they failed: no counts line. */
  counters: CardCounters | null;
  onPress: () => void;
}) {
  const { t, i18n } = useTranslation();
  const describeType = useProjectTypeDisplay();
  const lang: 'en' | 'ar' = i18n.language === 'en' ? 'en' : 'ar';
  const theme = useTheme();

  const typeDisplay = describeType(project);
  const when = formatProjectWhen(project, lang, t);
  // Round 2 (decision 6): a draft may have neither dates nor a place yet;
  // say so rather than leave the line at the type alone.
  const place = locationLabel(project.city, project.governorate, lang);
  const meta = [
    typeDisplay.label,
    when,
    place || (project.status === 'DRAFT' ? t('projects.detail.noLocation') : null),
  ]
    .filter(Boolean)
    .join(' · ');

  // "24 applied · 5 shortlisted · 2 booked" once the call has been out;
  // a call nobody has answered yet says so. Drafts have no funnel.
  const hasFunnel = project.status === 'PUBLISHED' || project.status === 'CLOSED';
  const counts =
    counters && hasFunnel
      ? hasAnyCount(counters)
        ? [
            t('projects.counts.applied', { count: counters.applied }),
            t('projects.counts.shortlisted', { count: counters.shortlisted }),
            t('projects.counts.booked', { count: counters.booked }),
          ].join(' · ')
        : t('projects.dashboard.roleApplied', { count: 0 })
      : null;
  const fresh =
    counters && counters.newCount > 0
      ? t('projects.dashboard.roleNew', { count: counters.newCount })
      : null;
  const statusLabel = showStatus ? t(`projects.status.${project.status}`) : null;
  // B6: a project the producer joined says whose it is and their role.
  const permission = projectPermissionOf(project);
  const shared =
    permission !== 'OWNER' && project.ownerName
      ? t('projects.sharedBy', {
          owner: isolate(project.ownerName),
          permission: t(`projectTeam.permission.${permission}`),
        })
      : null;

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={[project.title, statusLabel, fresh, meta, shared, counts].filter(Boolean).join(', ')}
      style={({ pressed }) => ({
        flexDirection: 'row',
        gap: space[3],
        padding: space[4],
        borderRadius: radius.lg,
        backgroundColor: pressed ? theme.pressedFill : theme.surface,
      })}
    >
      {/* Projects have no photo or video: the type tile stands in for a
          poster. The type is also written on the meta line. */}
      <ProjectTypeTile type={typeDisplay.tileType} size="lg" />
      <View style={{ flex: 1, gap: space[1], justifyContent: 'center' }}>
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: space[2] }}>
          <Text variant="rowTitle" numberOfLines={2} uiDirection style={{ flex: 1 }}>
            {project.title}
          </Text>
          {fresh ? (
            <Text variant="footnote" weight="600" tone="accent" style={{ paddingTop: 2 }}>
              {fresh}
            </Text>
          ) : null}
          {showStatus ? (
            <View style={{ paddingTop: 2 }}>
              <ProjectStatusBadge status={project.status} />
            </View>
          ) : null}
        </View>
        <Text variant="subhead" tone="secondary" numberOfLines={2}>
          {meta}
        </Text>
        {shared ? (
          <Text variant="footnote" tone="secondary" numberOfLines={1}>
            {shared}
          </Text>
        ) : null}
        {counts ? (
          <Text variant="footnote" tone="secondary" numberOfLines={2}>
            {counts}
          </Text>
        ) : null}
      </View>
    </Pressable>
  );
}

function EmptyState({ onCreate }: { onCreate: () => void }) {
  const { t } = useTranslation();
  return (
    <Stack gap={3} style={{ alignItems: 'center', paddingTop: space[10], paddingHorizontal: space[4] }}>
      <StateIllustration kind="next-scene" />
      <Text variant="title3" align="center">
        {t('projects.empty.title')}
      </Text>
      <Text variant="callout" tone="secondary" align="center">
        {t('projects.empty.subtitle')}
      </Text>
      <View style={{ paddingTop: space[2] }}>
        <Button label={t('projects.addA11y')} variant="primary" size="md" onPress={onCreate} />
      </View>
    </Stack>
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
