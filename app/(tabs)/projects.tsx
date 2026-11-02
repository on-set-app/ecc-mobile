import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ActivityIndicator,
  I18nManager,
  Pressable,
  RefreshControl,
  ScrollView,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  Button,
  NotificationBell,
  ProjectStatusBadge,
  ScreenShell,
  Segment,
  Stack,
  Surface,
  Text,
  useToast,
  useConfirmSheet,
} from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { space } from '@/src/design/tokens';
import { ApiError } from '@/src/lib/api';
import { listProducerBookings } from '@/src/lib/booking-client';
import {
  blockersFromBookings,
  parseCloseBlockers,
  unnamedBlockerCount,
  type CloseBlockers,
} from '@/src/lib/close-blockers';
import { locationLabel } from '@/src/lib/location-labels';
import { getOwnProducerProfile } from '@/src/lib/producer-client';
import {
  producerVerificationState,
  type ProducerVerificationState,
} from '@/src/lib/producer-verification-state';
import { listOwnVerifications } from '@/src/lib/verification-client';
import {
  closeProject,
  listOwnProjects,
  listOwnProjectStats,
} from '@/src/lib/project-client';
import {
  DEFAULT_PROJECT_SEGMENT,
  isClosable,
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
import type { ProjectView } from '@/src/shared/dto/project';
import { Roles } from '@/src/shared/enums';
import { useSession } from '@/src/store/session';
import { isolate } from '@/src/lib/bidi';

// =============================================================================
// Producer's projects dashboard. Talents who navigate to /(tabs)/projects
// directly land on a quiet "this is for producers" view — but the tab bar
// in _layout.tsx hides this tab from talent users so it shouldn't normally
// be reachable.
// =============================================================================

type Load =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; projects: ProjectView[] };

/** One page of live bookings is enough to name the blockers (server max 50). */
const CLOSE_PRECHECK_LIMIT = 50;

export default function ProjectsTab() {
  const theme = useTheme();
  const router = useRouter();
  const session = useSession();

  // Three states matter here. During hydration we hold the screen quiet
  // (a spinner, not the NotProducer splash) so a deep link landing during
  // app start doesn't flash "for producers" before the session resolves.
  if (session.status === 'loading') {
    return (
      <ScreenShell>
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <ActivityIndicator color={theme.accent} />
        </View>
      </ScreenShell>
    );
  }

  const isProducer = session.status === 'signed-in' && session.pair.user.role === Roles.PRODUCER;

  if (!isProducer) {
    return <NotProducerView />;
  }

  const onCreate = () => router.push('/projects/new' as never);

  return (
    <ScreenShell>
      <ProjectsList
        onCreate={onCreate}
        onOpen={(id) => router.push({ pathname: '/projects/[id]', params: { id } } as never)}
        onVerify={() => router.push('/verify-producer' as never)}
        accent={theme.accent}
      />
      {/* Sprint 6 polish: persistent accent FAB anchored to the trailing
          edge. Visible whether the projects list is empty or populated;
          discovers the primary action without competing with project
          titles. RTL-safe via I18nManager.isRTL switch on left/right. */}
      <NewProjectFab onPress={onCreate} />
    </ScreenShell>
  );
}

function NewProjectFab({ onPress }: { onPress: () => void }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  // Clear the bottom tab bar (≈49pt iOS / 56dp Android) on top of the
  // home-indicator inset.
  const TAB_BAR_HEIGHT = 56;
  const bottom = insets.bottom + TAB_BAR_HEIGHT + space[3];
  const horizontal = space[5];
  return (
    <Pressable
      onPress={onPress}
      hitSlop={8}
      accessibilityRole="button"
      accessibilityLabel={t('projects.newCta')}
      style={({ pressed }) => ({
        position: 'absolute',
        bottom,
        // RTL-aware: parks on the trailing edge in both directions.
        ...(I18nManager.isRTL ? { left: horizontal } : { right: horizontal }),
        height: 56,
        paddingHorizontal: space[5],
        borderRadius: 28,
        backgroundColor: theme.accent,
        flexDirection: 'row',
        alignItems: 'center',
        gap: space[2],
        shadowColor: '#000',
        shadowOpacity: 0.25,
        shadowRadius: 12,
        shadowOffset: { width: 0, height: 6 },
        elevation: 8,
        transform: [{ scale: pressed ? 0.97 : 1 }],
      })}
    >
      <Text variant="label" tone="onAccent" weight="700">
        ＋  {t('projects.newCta')}
      </Text>
    </Pressable>
  );
}

function ProjectsList({
  onCreate,
  onOpen,
  onVerify,
  accent,
}: {
  onCreate: () => void;
  onOpen: (id: string) => void;
  onVerify: () => void;
  accent: string;
}) {
  const { t } = useTranslation();
  const toast = useToast();
  const confirmSheet = useConfirmSheet();
  const [load, setLoad] = useState<Load>({ status: 'loading' });
  const [refreshing, setRefreshing] = useState(false);
  const [segment, setSegment] = useState<ProjectSegment>(DEFAULT_PROJECT_SEGMENT);
  const [closingId, setClosingId] = useState<string | null>(null);
  const [stats, setStats] = useState<StatsIndex | null>(null);
  // Q2.2 (P-17): whether the producer's own account is verified yet. Kept
  // separate from `load` — a failure to fetch it must not block the list,
  // and `null` (still loading / unknown) intentionally renders no banner
  // rather than flashing an incorrect "verify" prompt.
  const [verification, setVerification] = useState<ProducerVerificationState | null>(null);
  const hasLoadedRef = useRef(false);

  const refresh = useCallback(async () => {
    try {
      // Counts are decoration on a list that must render without them. The
      // list is awaited; the stats settle alongside and a failure there
      // leaves the cards countless rather than taking the screen down.
      const [projects, statRows, profile, verifications] = await Promise.all([
        listOwnProjects(),
        listOwnProjectStats().catch(() => null),
        getOwnProducerProfile().catch(() => null),
        listOwnVerifications().catch(() => null),
      ]);
      setLoad({ status: 'ready', projects });
      if (statRows) setStats(indexStats(statRows));
      // If the verification list fails, show no banner rather than risk
      // inviting a second submission over a pending one.
      if (profile && verifications) {
        setVerification(producerVerificationState(profile.verified, verifications));
      } else if (profile?.verified) {
        setVerification('verified');
      }
      hasLoadedRef.current = true;
    } catch (err) {
      if (!hasLoadedRef.current) {
        const message =
          err instanceof ApiError ? err.message : t('projects.errors.load');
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

  // Close is a two-step: confirm, then handle the server's refusal by NAMING
  // the bookings in the way. A bare "couldn't close" would leave the producer
  // guessing which of a dozen bookings to deal with.
  const showCloseBlocked = useCallback(
    (blockers: CloseBlockers) => {
      const extra = unnamedBlockerCount(blockers);
      const lines = blockers.named.map((b) =>
        t('projects.close.blockerLine', {
          talent: isolate(b.talentDisplayName),
          role: isolate(b.roleTitle),
        }),
      );
      if (extra > 0) {
        lines.push(t('projects.close.blockerMore', { count: extra }));
      }
      confirmSheet.show({
        title: t('projects.close.blockedTitle', { count: blockers.total }),
        message: `${t('projects.close.blockedBody')}\n\n${lines.join('\n')}`,
        actions: [{ label: t('common.ok'), variant: 'secondary' }],
      });
    },
    [confirmSheet, t],
  );

  const onClose = useCallback(
    async (project: ProjectView) => {
      // QA 2026-11-02: name the live bookings BEFORE asking "are you sure?",
      // instead of confirming an action that was always going to fail. A
      // failed pre-check just falls through to the confirm; the server's
      // 409 still names the blockers then.
      try {
        const active = await listProducerBookings({
          folder: 'active',
          projectId: project.id,
          limit: CLOSE_PRECHECK_LIMIT,
        });
        const blockers = blockersFromBookings(active.items);
        if (blockers) {
          showCloseBlocked(blockers);
          return;
        }
      } catch {
        // Fall through to the confirm.
      }
      confirmSheet.show({
        title: t('projects.close.confirmTitle'),
        message: t('projects.close.confirmBody', { title: isolate(project.title) }),
        cancelLabel: t('common.cancel'),
        actions: [
          {
            label: t('projects.close.confirmCta'),
            variant: 'destructive',
            onPress: async () => {
              setClosingId(project.id);
              try {
                await closeProject(project.id);
                await refresh();
                // Land the producer where the project just went, so the
                // card does not appear to have vanished.
                setSegment('finished');
                toast.showSuccess(t('projects.close.done'));
              } catch (err) {
                const blockers = parseCloseBlockers(err);
                if (blockers) {
                  showCloseBlocked(blockers);
                } else {
                  toast.showError(
                    err instanceof ApiError ? err.message : t('common.errorGeneric'),
                  );
                }
              } finally {
                setClosingId(null);
              }
            },
          },
        ],
      });
    },
    [confirmSheet, refresh, showCloseBlocked, t, toast],
  );

  if (load.status === 'loading') {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        <ActivityIndicator color={accent} />
      </View>
    );
  }
  if (load.status === 'error') {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: space[5] }}>
        <Stack gap={4} style={{ alignItems: 'center' }}>
          <Text variant="h3" tone="primary">
            {t('projects.errors.title')}
          </Text>
          <Text variant="body" tone="secondary" align="center">
            {load.message}
          </Text>
          <Button label={t('projects.errors.retry')} variant="primary" size="md" onPress={refresh} />
        </Stack>
      </View>
    );
  }

  return (
    <ScrollView
      contentContainerStyle={{
        paddingHorizontal: space[5],
        paddingTop: space[3],
        paddingBottom: space[16],
      }}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={accent} />
      }
    >
      <Stack gap={5}>
        {/* Single header row — display title with the NotificationBell on
            the same line, matching the explore/discover tab header
            structure. The old tiny eyebrow row above it was retired. The
            primary "new project" action lives in <NewProjectFab/> in the
            parent. */}
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'flex-start',
            justifyContent: 'space-between',
            gap: space[3],
          }}
        >
          <Text variant="display" tone="primary" style={{ flex: 1 }}>
            {t('projects.title')}
          </Text>
          <View style={{ paddingTop: space[2] }}>
            <NotificationBell />
          </View>
        </View>

        {/* Q2.2 (P-17): say up front that verification gates publishing,
            before a producer walks the whole wizard and gets refused at
            Submit. Only rendered once we know for sure the account is
            unverified with nothing pending, never during the initial
            fetch. */}
        {verification === 'none' ? <VerifyBanner onPress={onVerify} /> : null}
        {verification === 'pending' ? <VerifyPendingBanner /> : null}

        {load.projects.length === 0 ? (
          <EmptyState onCreate={onCreate} />
        ) : (
          <Stack gap={4}>
            {/* Counts live on the tabs so an empty shelf reads as "nothing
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
              <SegmentEmpty segment={segment} />
            ) : (
              <Stack gap={3}>
                {shelves[segment].map((p) => (
                  <Pressable key={p.id} onPress={() => onOpen(p.id)}>
                    <ProjectListItem
                      project={p}
                      counters={toCardCounters(statsByProjectId(stats, p.id))}
                      onClose={isClosable(p) ? () => void onClose(p) : undefined}
                      closing={closingId === p.id}
                    />
                  </Pressable>
                ))}
              </Stack>
            )}
          </Stack>
        )}
      </Stack>
    </ScrollView>
  );
}

// Q2.2 (P-17): unverified producers previously discovered the verification
// requirement only after walking the full 4-step wizard and getting a 403
// at Submit. This banner says it up front, on the tab they land on first.
function VerifyBanner({ onPress }: { onPress: () => void }) {
  const { t } = useTranslation();
  const theme = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={t('projects.verifyBanner.cta')}
    >
      <Surface padding={4} radiusKey="lg" variant="outlined">
        <Stack gap={1}>
          <Text variant="body" tone="primary" weight="600">
            {t('projects.verifyBanner.title')}
          </Text>
          <Text variant="caption" tone="secondary">
            {t('projects.verifyBanner.body')}
          </Text>
          <View style={{ paddingTop: space[2] }}>
            <Text variant="label" tone="accent" weight="700" style={{ color: theme.accent }}>
              {t('projects.verifyBanner.cta')}
            </Text>
          </View>
        </Stack>
      </Surface>
    </Pressable>
  );
}

// A submitted verification waiting for an admin: nothing to tap, just the
// state, so the producer is not sent to submit a second one (QA 2026-11-02).
function VerifyPendingBanner() {
  const { t } = useTranslation();
  return (
    <Surface padding={4} radiusKey="lg" variant="outlined">
      <Stack gap={1}>
        <Text variant="body" tone="primary" weight="600">
          {t('projects.verifyBanner.pendingTitle')}
        </Text>
        <Text variant="caption" tone="secondary">
          {t('projects.verifyBanner.pendingBody')}
        </Text>
      </Stack>
    </Surface>
  );
}

// A shelf with nothing on it. Distinct from the whole-dashboard empty state
// above: that one sells posting a first project, this one just says the
// producer has nothing at this stage right now.
function SegmentEmpty({ segment }: { segment: ProjectSegment }) {
  const { t } = useTranslation();
  return (
    <Surface padding={5} radiusKey="lg" variant="outlined">
      <Text variant="body" tone="secondary" align="center">
        {t(`projects.segmentEmpty.${segment}`)}
      </Text>
    </Surface>
  );
}

function ProjectListItem({
  project,
  counters,
  onClose,
  closing = false,
}: {
  project: ProjectView;
  counters: CardCounters;
  /** Omitted when the project is not closable — the server enforces this too. */
  onClose?: () => void;
  closing?: boolean;
}) {
  const { t, i18n } = useTranslation();
  const lang: 'en' | 'ar' = i18n.language === 'en' ? 'en' : 'ar';
  const theme = useTheme();
  const meta = [
    locationLabel(project.city, project.governorate, lang),
    project.roles.length === 0
      ? t('projects.list.noRoles')
      : t('projects.list.roleCount', { count: project.roles.length }),
  ]
    .filter(Boolean)
    .join(' · ');
  return (
    <Surface padding={4} radiusKey="lg" variant="outlined">
      <Stack gap={2}>
        <View
          style={{
            flexDirection: 'row',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: space[3],
          }}
        >
          <Text
            variant="h3"
            tone="primary"
            weight="600"
            numberOfLines={1}
            uiDirection
            style={{ flex: 1 }}
          >
            {project.title}
          </Text>
          {counters.newCount > 0 ? (
            // Unseen applicants are the one number worth interrupting for —
            // a badge, beside the status, not buried in the meta line.
            <View
              style={{
                minWidth: 22,
                paddingHorizontal: space[2],
                paddingVertical: 2,
                borderRadius: 11,
                backgroundColor: theme.accent,
              }}
              accessibilityLabel={t('projects.counts.newA11y', { count: counters.newCount })}
            >
              <Text variant="caption" tone="onAccent" weight="700" align="center">
                {counters.newCount}
              </Text>
            </View>
          ) : null}
          <ProjectStatusBadge status={project.status} />
        </View>
        <Text variant="caption" tone="secondary" numberOfLines={1}>
          {meta}
        </Text>
        {hasAnyCount(counters) ? (
          <Text variant="caption" tone="tertiary" numberOfLines={1}>
            {[
              t('projects.counts.applied', { count: counters.applied }),
              t('projects.counts.shortlisted', { count: counters.shortlisted }),
              t('projects.counts.booked', { count: counters.booked }),
            ].join(' · ')}
          </Text>
        ) : null}
        {onClose ? (
          // Secondary, and never the whole card's tap target — the card
          // opens the project; wrapping it is a deliberate, separate press.
          <View style={{ alignSelf: 'flex-start', paddingTop: space[1] }}>
            <Button
              label={closing ? t('projects.close.working') : t('projects.close.cta')}
              variant="ghost"
              size="sm"
              disabled={closing}
              onPress={onClose}
            />
          </View>
        ) : null}
      </Stack>
    </Surface>
  );
}

function EmptyState({ onCreate }: { onCreate: () => void }) {
  const { t } = useTranslation();
  return (
    <Surface padding={5} radiusKey="lg" variant="outlined">
      <Stack gap={3} style={{ alignItems: 'center' }}>
        <Text variant="h2" tone="primary" weight="700" align="center">
          {t('projects.empty.title')}
        </Text>
        <Text variant="body" tone="secondary" align="center">
          {t('projects.empty.subtitle')}
        </Text>
        <Button
          label={t('projects.newCta')}
          variant="primary"
          size="md"
          onPress={onCreate}
        />
      </Stack>
    </Surface>
  );
}

function NotProducerView() {
  const { t } = useTranslation();
  return (
    <ScreenShell>
      <View
        style={{
          flex: 1,
          alignItems: 'center',
          justifyContent: 'center',
          paddingHorizontal: space[6],
        }}
      >
        <Stack gap={3} style={{ alignItems: 'center', maxWidth: 360 }}>
          <Text variant="display" tone="primary" align="center">
            {t('projects.notProducer.title')}
          </Text>
          <Text variant="body" tone="secondary" align="center">
            {t('projects.notProducer.subtitle')}
          </Text>
        </Stack>
      </View>
    </ScreenShell>
  );
}
