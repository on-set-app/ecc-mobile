import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import type { TFunction } from 'i18next';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  SectionList,
  type SectionListRenderItemInfo,
  StyleSheet,
  View,
} from 'react-native';

import {
  Button,
  ScreenShell,
  Segment,
  Stack,
  Surface,
  Tag,
  Text,
  useToast,
  useConfirmSheet,
} from '@/src/design/components';
import { applicationStatusTone } from '@/src/design/status-tones';
import { StateIllustration } from '@/src/design/illustrations/StateIllustration';
import { useTheme } from '@/src/design/theme';
import { radius, size, space } from '@/src/design/tokens';
import { useTabBarInset } from '@/src/design/use-tab-bar-inset';
import { apiErrorCopy } from '@/src/lib/api-error-copy';
import { listOwnApplications } from '@/src/lib/application-client';
import { subscribeBookingDataChanged } from '@/src/lib/booking-data-events';
import { declineInvitation, listMyInvitations } from '@/src/lib/invitation-client';
import { formatDayYear } from '@/src/lib/date-format';
import { TipPlacements } from '@/src/lib/notification-tip';
import { rememberApplications } from '@/src/screens/my-application/application-cache';
import { NotificationsOffTip } from '@/src/screens/notifications/NotificationsOffTip';
import { conflictDisplay } from '@/src/lib/conflict';
import { ConflictChip } from '@/src/screens/schedule/ConflictChip';
import { VerifiedMark } from '@/src/screens/search/RoleCard';
import {
  APPLICATIONS_SEGMENT_PARAM,
  APPLICATIONS_SEGMENTS,
  isApplicationsSegment,
  type ApplicationsSegment,
} from '@/src/screens/tape/applications-segments';
import { TapesView } from '@/src/screens/tape/TapesView';
import type { ApplicationView } from '@/src/shared/dto/application';
import type { InvitationView } from '@/src/shared/dto/invitation';
import {
  ApplicationStatuses,
  InvitationStatuses,
  type ApplicationStatus,
} from '@/src/shared/enums';

// =============================================================================
// Talent Applications tab (ON-SET 2 pilot T-10 / T-13).
// -----------------------------------------------------------------------------
// Tab root: large title, then one segmented control with three views of the
// talent's casting pipeline:
//   Applied     — everything applied to, grouped "In progress" / "Closed",
//                 one inset list row each: role, project · when, status
//                 trailing (status-tones). Cursor-paginated.
//   Invitations — invite-to-apply cards (View role / Decline).
//   Tapes       — the self-tape home (TapesView). Tapes used to be its own
//                 tab; /(tabs)/tapes now redirects here with ?segment=tapes.
//
// Tap an application → its status screen (T-11, app/my-applications/[id]),
// which links on to the role, the tape request, the offer or the booking.
// =============================================================================

// Cursor pagination — first page seeds the list, onEndReached appends.
const PAGE_SIZE = 20;
// Virtualization tuning — start paginating well before the user hits the
// bottom, and keep the mounted window small.
const END_REACHED_THRESHOLD = 0.4;
const INITIAL_NUM_TO_RENDER = 8;
const WINDOW_SIZE = 7;

const MS_PER_MINUTE = 60_000;
const MINUTES_PER_HOUR = 60;
const HOURS_PER_DAY = 24;
const DAYS_PER_WEEK = 7;

// Unicode first-strong isolate: a Latin project title inside an Arabic line
// ("Last Call · 2 نوفمبر") must not reorder the words around it.
const FSI = '\u2068';
const PDI = '\u2069';
const isolate = (text: string): string => `${FSI}${text}${PDI}`;

/** Applications that are over: they sit under "Closed". */
const CLOSED_STATUSES: ReadonlySet<ApplicationStatus> = new Set([
  ApplicationStatuses.REJECTED,
  ApplicationStatuses.WITHDRAWN,
]);

type Load =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; items: ApplicationView[]; nextCursor: string | null };

type TalentRow = ApplicationView | InvitationView;

interface RowSection {
  key: string;
  title: string | null;
  data: TalentRow[];
}

export default function MyApplicationsScreen() {
  const { t, i18n } = useTranslation();
  const lang: 'en' | 'ar' = i18n.language === 'en' ? 'en' : 'ar';
  const theme = useTheme(lang);
  const tabBar = useTabBarInset();
  const router = useRouter();
  const toast = useToast();
  const confirmSheet = useConfirmSheet();
  const params = useLocalSearchParams<{ [APPLICATIONS_SEGMENT_PARAM]?: string }>();
  const segmentParam = isApplicationsSegment(params.segment) ? params.segment : null;

  const [load, setLoad] = useState<Load>({ status: 'idle' });
  // Pending invites — independent slice so an invitation API hiccup never
  // blocks the applications list (and vice versa).
  const [invites, setInvites] = useState<InvitationView[]>([]);
  const [section, setSection] = useState<ApplicationsSegment>(
    segmentParam ?? APPLICATIONS_SEGMENTS.APPLIED,
  );
  // A deep link (/(tabs)/tapes → ?segment=tapes) selects a segment; adjusted
  // during render so the first frame already shows it.
  const [seenSegmentParam, setSeenSegmentParam] = useState(segmentParam);
  if (segmentParam !== seenSegmentParam) {
    setSeenSegmentParam(segmentParam);
    if (segmentParam) setSection(segmentParam);
  }
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const hasLoadedRef = useRef(false);
  // Synchronous in-flight guard for pagination — useState read in
  // onEndReached is subject to stale closures, so the lock lives in a ref.
  const loadingMoreRef = useRef(false);

  // Consume the param once applied, so the next link to the same segment
  // still registers as a change after the talent switched segments by hand.
  useEffect(() => {
    if (segmentParam) router.setParams({ [APPLICATIONS_SEGMENT_PARAM]: undefined });
  }, [router, segmentParam]);

  const refreshInvites = useCallback(async () => {
    try {
      const result = await listMyInvitations();
      // The /me endpoint is the pending inbox, but filter defensively so a
      // just-declined row racing a refresh never re-renders.
      setInvites(
        result.items.filter((invite) => invite.status === InvitationStatuses.Pending),
      );
    } catch {
      // Silent — keep whatever invites were rendered; pull-to-refresh recovers.
    }
  }, []);

  const refresh = useCallback(async () => {
    void refreshInvites();
    try {
      const result = await listOwnApplications({ limit: PAGE_SIZE });
      setLoad({
        status: 'ready',
        items: result.items,
        nextCursor: result.nextCursor,
      });
      hasLoadedRef.current = true;
    } catch (err) {
      if (!hasLoadedRef.current) {
        const message = apiErrorCopy(err, t, { fallbackKey: 'applications.errors.load' });
        setLoad({ status: 'error', message });
      }
    }
  }, [refreshInvites, t]);

  useFocusEffect(
    useCallback(() => {
      if (load.status === 'idle') setLoad({ status: 'loading' });
      void refresh();
    }, [load.status, refresh]),
  );
  // A block elsewhere cancels bookings and closes chats: re-read now, not
  // only on the next focus (booking-data-events.ts).
  useEffect(() => subscribeBookingDataChanged(() => void refresh()), [refresh]);

  const onRefresh = async () => {
    setRefreshing(true);
    await refresh();
    setRefreshing(false);
  };

  const loadMore = useCallback(async () => {
    if (load.status !== 'ready' || !load.nextCursor) return;
    if (loadingMoreRef.current) return;
    loadingMoreRef.current = true;
    setLoadingMore(true);
    const cursor = load.nextCursor;
    try {
      const result = await listOwnApplications({ cursor, limit: PAGE_SIZE });
      setLoad((prev) => {
        // Drop the page if a refresh replaced the list while in flight.
        if (prev.status !== 'ready' || prev.nextCursor !== cursor) return prev;
        // Append + dedupe by id — a refresh racing a page fetch (or a row
        // shifting pages as new applications land) must not double-render.
        const seen = new Set(prev.items.map((item) => item.id));
        return {
          status: 'ready',
          items: [...prev.items, ...result.items.filter((item) => !seen.has(item.id))],
          nextCursor: result.nextCursor,
        };
      });
    } catch {
      // Silent — user can pull-to-refresh to recover.
    } finally {
      loadingMoreRef.current = false;
      setLoadingMore(false);
    }
  }, [load]);

  const onDeclineInvite = useCallback(
    (invite: InvitationView) => {
      confirmSheet.show({
        title: t('invitations.declineConfirmTitle', { defaultValue: 'Decline this invitation?' }),
        message: t('invitations.declineConfirmBody', {
          defaultValue: "The producer won't be able to invite you to this role again.",
        }),
        cancelLabel: t('common.cancel'),
        actions: [
          {
            label: t('invitations.declineCta', { defaultValue: 'Decline' }),
            variant: 'destructive',
            onPress: () => {
              void (async () => {
                try {
                  await declineInvitation(invite.id);
                  setInvites((prev) => prev.filter((row) => row.id !== invite.id));
                  toast.showSuccess(
                    t('invitations.declineSuccess', { defaultValue: 'Invitation declined.' }),
                  );
                } catch (err) {
                  toast.showServerError(
                    apiErrorCopy(err, t, { fallbackKey: 'invitations.errors.declineFailed' }),
                  );
                }
              })();
            },
          },
        ],
      });
    },
    [confirmSheet, t, toast],
  );

  const openApplication = useCallback(
    (app: ApplicationView) => {
      // Pilot T-11: every row opens the application's own status screen
      // (timeline + next step). The booking and the role are one tap from
      // there. The row is remembered so that screen paints immediately.
      rememberApplications([app]);
      router.push({ pathname: '/my-applications/[id]', params: { id: app.id } });
    },
    [router],
  );

  const renderRow = useCallback(
    ({ item, index, section: rowSection }: SectionListRenderItemInfo<TalentRow, RowSection>) => {
      if (section === APPLICATIONS_SEGMENTS.INVITATIONS) {
        return (
          <InvitationCard
            invite={item as InvitationView}
            lang={lang}
            onViewRole={(roleId) =>
              router.push({ pathname: '/roles/[id]', params: { id: roleId } } as never)
            }
            onDecline={onDeclineInvite}
          />
        );
      }
      return (
        <ApplicationRow
          app={item as ApplicationView}
          lang={lang}
          isFirst={index === 0}
          isLast={index === rowSection.data.length - 1}
          onPress={openApplication}
        />
      );
    },
    [section, lang, router, onDeclineInvite, openApplication],
  );

  const segmentOptions = [
    {
      value: APPLICATIONS_SEGMENTS.APPLIED,
      label: t('applications.segmentApplied'),
    },
    {
      value: APPLICATIONS_SEGMENTS.INVITATIONS,
      // The one count worth showing: invitations wait on the talent.
      label:
        invites.length > 0
          ? `${t('applications.segmentInvitations')} (${invites.length})`
          : t('applications.segmentInvitations'),
    },
    { value: APPLICATIONS_SEGMENTS.TAPES, label: t('applications.segmentTapes') },
  ];

  const header = (
    <View style={{ gap: space[4] }}>
      <Text variant="largeTitle" accessibilityRole="header">
        {t('tabs.applicationsTab')}
      </Text>
      <Segment<ApplicationsSegment>
        value={section}
        onChange={setSection}
        options={segmentOptions}
        widths="content"
      />
      {/* C2: shown once an application was sent this session. */}
      <NotificationsOffTip placement={TipPlacements.ApplicationSent} />
    </View>
  );

  if (section === APPLICATIONS_SEGMENTS.TAPES) {
    return (
      <ScreenShell underTabBar>
        <TapesView header={header} />
      </ScreenShell>
    );
  }

  const sections: RowSection[] =
    section === APPLICATIONS_SEGMENTS.INVITATIONS
      ? invites.length > 0
        ? [{ key: 'invitations', title: null, data: invites }]
        : []
      : groupApplications(load.status === 'ready' ? load.items : [], t);

  return (
    <ScreenShell underTabBar>
      <SectionList<TalentRow, RowSection>
        sections={sections}
        extraData={section}
        keyExtractor={(item) => item.id}
        renderItem={renderRow}
        renderSectionHeader={({ section: rowSection }) =>
          rowSection.title ? <SectionHeader label={rowSection.title} /> : null
        }
        stickySectionHeadersEnabled={false}
        ItemSeparatorComponent={
          section === APPLICATIONS_SEGMENTS.INVITATIONS ? CardGap : undefined
        }
        scrollIndicatorInsets={tabBar.scrollIndicatorInsets}
        contentContainerStyle={{
          paddingHorizontal: space[4],
          paddingTop: space[4],
          paddingBottom: space[16] + tabBar.overlap,
          flexGrow: 1,
        }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={theme.text.secondary}
          />
        }
        onEndReached={
          section === APPLICATIONS_SEGMENTS.APPLIED ? () => void loadMore() : undefined
        }
        onEndReachedThreshold={END_REACHED_THRESHOLD}
        initialNumToRender={INITIAL_NUM_TO_RENDER}
        windowSize={WINDOW_SIZE}
        ListHeaderComponent={
          <View style={{ marginBottom: section === APPLICATIONS_SEGMENTS.INVITATIONS ? space[6] : 0 }}>
            {header}
          </View>
        }
        ListEmptyComponent={
          <EmptyBody
            section={section}
            load={load}
            onRetry={() => {
              setLoad({ status: 'loading' });
              void refresh();
            }}
            onExplore={() => router.replace('/(tabs)/explore' as never)}
          />
        }
        ListFooterComponent={
          section === APPLICATIONS_SEGMENTS.APPLIED && loadingMore ? (
            <View style={{ paddingVertical: space[4], marginTop: space[3] }}>
              <ActivityIndicator color={theme.text.secondary} />
            </View>
          ) : undefined
        }
      />
    </ScreenShell>
  );
}

/** In progress first, then the closed ones; empty groups are dropped. */
function groupApplications(items: ApplicationView[], t: TFunction): RowSection[] {
  const active = items.filter((app) => app.role && !CLOSED_STATUSES.has(app.status));
  const closed = items.filter((app) => app.role && CLOSED_STATUSES.has(app.status));
  return [
    { key: 'active', title: t('applications.sectionInProgress'), data: active },
    { key: 'closed', title: t('applications.sectionClosed'), data: closed },
  ].filter((group) => group.data.length > 0);
}

function SectionHeader({ label }: { label: string }) {
  return (
    <Text
      variant="footnote"
      tone="secondary"
      accessibilityRole="header"
      style={{ paddingHorizontal: space[4], paddingTop: space[6], paddingBottom: space[2] }}
    >
      {label}
    </Text>
  );
}

function CardGap() {
  return <View style={{ height: space[3] }} />;
}

// =============================================================================
// EmptyBody — loading, error and empty states under the header. No box
// around them: a box is only for something the talent can act on.
// =============================================================================
function EmptyBody({
  section,
  load,
  onRetry,
  onExplore,
}: {
  section: ApplicationsSegment;
  load: Load;
  onRetry: () => void;
  onExplore: () => void;
}) {
  const { t } = useTranslation();
  const theme = useTheme();

  if (section === APPLICATIONS_SEGMENTS.INVITATIONS) {
    return (
      <EmptyMessage
        illustrated
        title={t('applications.invitationsEmpty')}
        body={t('applications.invitationsEmptyHint')}
      />
    );
  }
  if (load.status === 'loading' || load.status === 'idle') {
    return (
      <View style={{ paddingVertical: space[8], alignItems: 'center' }}>
        <ActivityIndicator color={theme.text.secondary} />
      </View>
    );
  }
  if (load.status === 'error') {
    return (
      <EmptyMessage title={t('applications.errors.load')} body={load.message}>
        <Button label={t('explore.retry')} variant="secondary" size="md" onPress={onRetry} />
      </EmptyMessage>
    );
  }
  return (
    <EmptyMessage illustrated title={t('applications.myEmpty')} body={t('applications.myEmptyHint')}>
      <Button label={t('explore.title')} variant="primary" size="md" onPress={onExplore} />
    </EmptyMessage>
  );
}

function EmptyMessage({
  title,
  body,
  children,
  illustrated = false,
}: {
  title: string;
  body: string;
  children?: ReactNode;
  illustrated?: boolean;
}) {
  return (
    <Stack
      gap={3}
      style={{ alignItems: 'center', paddingTop: space[10], paddingHorizontal: space[4] }}
    >
      {illustrated ? <StateIllustration kind="next-scene" /> : null}
      <Text variant="title3" align="center">
        {title}
      </Text>
      <Text variant="callout" tone="secondary" align="center">
        {body}
      </Text>
      {children}
    </Stack>
  );
}

// =============================================================================
// InvitationCard — Sprint 10 invite-to-apply inbox card, rendered as a row
// of the Invitations segment. Acceptance is implicit — "View role" routes to
// the role where applying resolves the invite server-side; only decline is
// an explicit action here.
// =============================================================================
function InvitationCard({
  invite,
  lang,
  onViewRole,
  onDecline,
}: {
  invite: InvitationView;
  lang: 'en' | 'ar';
  onViewRole: (roleId: string) => void;
  onDecline: (invite: InvitationView) => void;
}) {
  const { t } = useTranslation();
  const role = invite.role;
  const producer = invite.producer;
  if (!role) return null;

  return (
    <Surface padding={4}>
      <Stack gap={3}>
        <View style={{ gap: 2 }}>
          <Text variant="headline" numberOfLines={2} uiDirection>
            {role.title}
          </Text>
          <Text variant="subhead" tone="secondary" numberOfLines={1} uiDirection>
            {role.projectTitle}
          </Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[1] }}>
            <Text variant="footnote" tone="secondary" numberOfLines={1} style={{ flexShrink: 1 }}>
              {producer?.companyName ??
                t('invitations.unknownProducer', { defaultValue: 'A producer' })}
            </Text>
            {/* Verification is a check next to the name, not a tag. */}
            {producer?.verified ? <VerifiedMark label={t('profile.verified')} size={14} /> : null}
            <Text variant="footnote" tone="tertiary" numberOfLines={1}>
              {`· ${formatRelative(invite.createdAt, lang, t)}`}
            </Text>
          </View>
        </View>

        {invite.note ? (
          <Text variant="callout" tone="secondary" numberOfLines={3}>
            {t('invitations.noteQuote', { defaultValue: '“{{note}}”', note: invite.note })}
          </Text>
        ) : null}

        {/* Whether this collides with something the talent already holds.
            The server sends null since the Calendar went (round 4 set 2):
            the chip then draws nothing. */}
        {conflictDisplay(invite.conflict, { showClear: false }) === 'nothing' ? null : (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[1] }}>
            <ConflictChip conflict={invite.conflict} />
          </View>
        )}

        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[2] }}>
          <Button
            label={t('invitations.viewRoleCta', { defaultValue: 'View role' })}
            variant="tinted"
            size="sm"
            onPress={() => onViewRole(role.id)}
            accessibilityLabel={t('invitations.viewRoleA11y', {
              defaultValue: 'View the role you were invited to',
            })}
          />
          <Button
            label={t('invitations.declineCta', { defaultValue: 'Decline' })}
            variant="ghost"
            size="sm"
            onPress={() => onDecline(invite)}
            accessibilityLabel={t('invitations.declineA11y', {
              defaultValue: 'Decline this invitation',
            })}
          />
        </View>
      </Stack>
    </Surface>
  );
}

// Compact relative timestamp, matching the notifications feed treatment.
// Copy comes from the time.* i18n namespace (CLDR plural forms handled by
// i18next per-locale) instead of hardcoded EN/AR literals.
function formatRelative(iso: string, lang: 'en' | 'ar', t: TFunction): string {
  const min = Math.floor((Date.now() - new Date(iso).getTime()) / MS_PER_MINUTE);
  if (min < 1) return t('time.justNow', { defaultValue: 'Just now' });
  if (min < MINUTES_PER_HOUR)
    return t('time.minutesAgo', { defaultValue: '{{count}}m ago', count: min });
  const hr = Math.floor(min / MINUTES_PER_HOUR);
  if (hr < HOURS_PER_DAY) return t('time.hoursAgo', { defaultValue: '{{count}}h ago', count: hr });
  const day = Math.floor(hr / HOURS_PER_DAY);
  if (day < DAYS_PER_WEEK)
    return t('time.daysAgo', { defaultValue: '{{count}}d ago', count: day });
  return formatDayYear(iso, lang);
}

// =============================================================================
// ApplicationRow — one row of the inset grouped list (pilot T-10): role
// title, "project · when" under it, the status as one Tag trailing. The
// group's rounded corners and hairlines are drawn here because a
// SectionList renders rows one by one.
// =============================================================================
function ApplicationRow({
  app,
  lang,
  isFirst,
  isLast,
  onPress,
}: {
  app: ApplicationView;
  lang: 'en' | 'ar';
  isFirst: boolean;
  isLast: boolean;
  onPress: (app: ApplicationView) => void;
}) {
  const { t } = useTranslation();
  const theme = useTheme(lang);
  const role = app.role;
  if (!role) return null;
  const statusLabel = t(`applications.status.${app.status}`, { defaultValue: app.status });
  const subtitle = `${isolate(role.projectTitle)} · ${formatRelative(app.updatedAt, lang, t)}`;

  return (
    <View
      style={{
        backgroundColor: theme.surface,
        overflow: 'hidden',
        borderTopLeftRadius: isFirst ? radius.lg : 0,
        borderTopRightRadius: isFirst ? radius.lg : 0,
        borderBottomLeftRadius: isLast ? radius.lg : 0,
        borderBottomRightRadius: isLast ? radius.lg : 0,
      }}
    >
      {isFirst ? null : (
        <View
          style={{
            height: StyleSheet.hairlineWidth,
            backgroundColor: theme.border,
            marginStart: space[4],
          }}
        />
      )}
      <Pressable
        onPress={() => onPress(app)}
        accessibilityRole="button"
        accessibilityLabel={`${role.title}, ${subtitle}, ${statusLabel}`}
        style={({ pressed }) => ({
          minHeight: size.row,
          flexDirection: 'row',
          alignItems: 'center',
          gap: space[3],
          paddingHorizontal: space[4],
          paddingVertical: space[3],
          backgroundColor: pressed ? theme.pressedFill : 'transparent',
        })}
      >
        <View style={{ flex: 1, gap: 2 }}>
          <Text variant="rowTitle" numberOfLines={1} uiDirection>
            {role.title}
          </Text>
          <Text variant="subhead" tone="secondary" numberOfLines={1} uiDirection>
            {subtitle}
          </Text>
        </View>
        <Tag label={statusLabel} tone={applicationStatusTone(app.status)} />
      </Pressable>
    </View>
  );
}
