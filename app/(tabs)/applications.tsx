import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  type ListRenderItemInfo,
  Pressable,
  RefreshControl,
  View,
} from 'react-native';

import {
  Button,
  DrillInIcon,
  GlassBackdrop,
  NotificationBell,
  Stack,
  Surface,
  Tag,
  type TagTone,
  Text,
  useToast,
} from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { space } from '@/src/design/tokens';
import { ApiError } from '@/src/lib/api';
import { listOwnApplications } from '@/src/lib/application-client';
import { declineInvitation, listMyInvitations } from '@/src/lib/invitation-client';
import { listMyTapeRequests } from '@/src/lib/tape-client';
import { TapeRequestCard } from '@/src/screens/tape/TapeRequestCard';
import type { ApplicationView } from '@/src/shared/dto/application';
import type { InvitationView } from '@/src/shared/dto/invitation';
import type { TapeRequestView } from '@/src/shared/dto/tape-request';
import {
  InvitationStatuses,
  TapeRequestStatuses,
  type ApplicationStatus,
} from '@/src/shared/enums';

// =============================================================================
// Talent "my applications" tab — Sprint 4 polish.
// -----------------------------------------------------------------------------
// Lists everything the talent has applied to, newest first. Each row carries
// the embedded role+project preview returned by GET /v1/applications/me, so
// no per-row fetching is needed.
//
// Tap a row → routes to the role detail screen so the talent can see the
// role they applied to (with the Apply CTA disabled if they're already in
// the application list there — handled server-side by the unique-pair
// guard which prevents re-applies).
// =============================================================================

// Cursor pagination — first page seeds the list, onEndReached appends.
const PAGE_SIZE = 20;
// FlatList virtualization tuning — start paginating well before the user
// hits the bottom, and keep the mounted window small.
const END_REACHED_THRESHOLD = 0.4;
const INITIAL_NUM_TO_RENDER = 8;
const WINDOW_SIZE = 7;

type Load =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; items: ApplicationView[]; nextCursor: string | null };

// Map ApplicationStatus → Tag tone. Gold accent for "good news"
// (SHORTLISTED, BOOKED). Danger for REJECTED. Neutral for in-flight or
// terminal-without-progress (SUBMITTED, WITHDRAWN).
const STATUS_TONE: Record<ApplicationStatus, TagTone> = {
  SUBMITTED: 'neutral',
  SHORTLISTED: 'accent',
  BOOKED: 'success',
  REJECTED: 'danger',
  WITHDRAWN: 'neutral',
};

export default function MyApplicationsScreen() {
  const { t, i18n } = useTranslation();
  const lang: 'en' | 'ar' = i18n.language === 'en' ? 'en' : 'ar';
  const theme = useTheme(lang);
  const router = useRouter();
  const toast = useToast();
  const [load, setLoad] = useState<Load>({ status: 'idle' });
  // Pending invites — independent slice so an invitation API hiccup never
  // blocks the applications list (and vice versa).
  const [invites, setInvites] = useState<InvitationView[]>([]);
  // Sprint 11: open self-tape requests inbox. Same isolation rule. A card
  // a talent just answered stays in local state (SUBMITTED/DECLINED view)
  // until the next focus refresh replaces the list with open ones only.
  const [tapeRequests, setTapeRequests] = useState<TapeRequestView[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const hasLoadedRef = useRef(false);
  // Synchronous in-flight guard for pagination — useState read in
  // onEndReached is subject to stale closures, so the lock lives in a ref.
  const loadingMoreRef = useRef(false);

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

  const refreshTapeRequests = useCallback(async () => {
    try {
      const result = await listMyTapeRequests();
      setTapeRequests(result.items);
    } catch {
      // Silent — keep whatever cards were rendered; pull-to-refresh recovers.
    }
  }, []);

  const refresh = useCallback(async () => {
    void refreshInvites();
    void refreshTapeRequests();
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
        const message =
          err instanceof ApiError ? err.message : t('applications.errors.load');
        setLoad({ status: 'error', message });
      }
    }
  }, [refreshInvites, refreshTapeRequests, t]);

  useFocusEffect(
    useCallback(() => {
      if (load.status === 'idle') setLoad({ status: 'loading' });
      void refresh();
    }, [load.status, refresh]),
  );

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
          items: [
            ...prev.items,
            ...result.items.filter((item) => !seen.has(item.id)),
          ],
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
      Alert.alert(
        t('invitations.declineConfirmTitle', { defaultValue: 'Decline this invitation?' }),
        t('invitations.declineConfirmBody', {
          defaultValue: "The producer won't be able to invite you to this role again.",
        }),
        [
          { text: t('common.cancel'), style: 'cancel' },
          {
            text: t('invitations.declineCta', { defaultValue: 'Decline' }),
            style: 'destructive',
            onPress: () => {
              void (async () => {
                try {
                  await declineInvitation(invite.id);
                  setInvites((prev) => prev.filter((row) => row.id !== invite.id));
                } catch (err) {
                  toast.showServerError(
                    err instanceof ApiError
                      ? err.message
                      : t('invitations.errors.declineFailed', {
                          defaultValue: 'Could not decline the invitation.',
                        }),
                  );
                }
              })();
            },
          },
        ],
      );
    },
    [t, toast],
  );

  const renderApplicationRow = useCallback(
    ({ item }: ListRenderItemInfo<ApplicationView>) => (
      <ApplicationRow
        app={item}
        lang={lang}
        onPress={() => {
          // Sprint 9 UX: when the application has graduated
          // into a booking (BOOKED + activeBookingId set),
          // tap routes directly to the booking detail. Until
          // then, tap goes to the role detail so the talent
          // can re-read what they applied to. This makes the
          // booking reachable without notifications and
          // matches the "applications graduate into bookings"
          // mental model.
          if (item.status === 'BOOKED' && item.activeBookingId) {
            router.push({
              pathname: '/bookings/[id]',
              params: { id: item.activeBookingId },
            } as never);
            return;
          }
          if (item.role) {
            router.push({
              pathname: '/roles/[id]',
              params: {
                id: item.role.id,
                projectId: item.role.projectId,
              },
            } as never);
          }
        }}
      />
    ),
    [lang, router],
  );

  if (load.status === 'loading' || load.status === 'idle') {
    return (
      <GlassBackdrop>
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <ActivityIndicator color={theme.accent} />
        </View>
      </GlassBackdrop>
    );
  }

  if (load.status === 'error') {
    return (
      <GlassBackdrop>
        <View
          style={{
            flex: 1,
            alignItems: 'center',
            justifyContent: 'center',
            paddingHorizontal: space[5],
          }}
        >
          <Stack gap={4} style={{ alignItems: 'center' }}>
            <Text variant="h3" tone="primary" align="center">
              {t('applications.errors.load')}
            </Text>
            <Text variant="body" tone="secondary" align="center">
              {load.message}
            </Text>
            <Button
              label={t('explore.retry')}
              variant="secondary"
              size="md"
              onPress={() => {
                setLoad({ status: 'loading' });
                void refresh();
              }}
            />
          </Stack>
        </View>
      </GlassBackdrop>
    );
  }

  return (
    <GlassBackdrop>
      <FlatList
        data={load.items}
        keyExtractor={(item) => item.id}
        renderItem={renderApplicationRow}
        contentContainerStyle={{
          paddingHorizontal: space[5],
          paddingTop: space[5],
          paddingBottom: space[16],
          flexGrow: 1,
        }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={theme.accent}
          />
        }
        onEndReached={() => void loadMore()}
        onEndReachedThreshold={END_REACHED_THRESHOLD}
        initialNumToRender={INITIAL_NUM_TO_RENDER}
        windowSize={WINDOW_SIZE}
        ItemSeparatorComponent={RowGap}
        ListHeaderComponent={
          <>
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'flex-start',
                justifyContent: 'space-between',
                gap: space[3],
                marginBottom: space[5],
              }}
            >
              <Stack gap={2} style={{ flex: 1 }}>
                <Text variant="display" tone="primary">
                  {t('applications.myTitle')}
                </Text>
                {load.items.length > 0 ? (
                  <Text variant="body" tone="secondary">
                    {t('applications.subtitle', {
                      defaultValue: 'Tap any to revisit the role.',
                    })}
                  </Text>
                ) : null}
              </Stack>
              <View style={{ paddingTop: space[2] }}>
                <NotificationBell />
              </View>
            </View>
            {tapeRequests.length > 0 ? (
              <TapeRequestsSection
                requests={tapeRequests}
                onUpdated={(updated) =>
                  setTapeRequests((prev) =>
                    prev.map((row) => (row.id === updated.id ? updated : row)),
                  )
                }
                onStale={() => void refreshTapeRequests()}
              />
            ) : null}
            {invites.length > 0 ? (
              <InvitationsSection
                invites={invites}
                lang={lang}
                onViewRole={(roleId) =>
                  router.push({
                    pathname: '/roles/[id]',
                    params: { id: roleId },
                  } as never)
                }
                onDecline={onDeclineInvite}
              />
            ) : null}
          </>
        }
        ListEmptyComponent={
          <Surface padding={5} radiusKey="lg" variant="solid">
            <Stack gap={3} style={{ alignItems: 'center' }}>
              <Text variant="h3" tone="primary" align="center">
                {t('applications.myEmpty')}
              </Text>
              <Text variant="body" tone="secondary" align="center">
                {t('applications.myEmptyHint')}
              </Text>
              <Button
                label={t('explore.title')}
                variant="primary"
                size="md"
                onPress={() => router.replace('/(tabs)/explore' as never)}
              />
            </Stack>
          </Surface>
        }
        ListFooterComponent={
          loadingMore ? (
            <View style={{ paddingVertical: space[4], marginTop: space[3] }}>
              <ActivityIndicator color={theme.accent} />
            </View>
          ) : null
        }
      />
    </GlassBackdrop>
  );
}

// Row separator — reproduces the Stack gap={3} spacing the pre-FlatList
// layout used between cards.
function RowGap() {
  return <View style={{ height: space[3] }} />;
}

// =============================================================================
// TapeRequestsSection — Sprint 11 self-tape inbox.
// -----------------------------------------------------------------------------
// Open tape requests stacked above the invitations + applications list
// (inside ListHeaderComponent so the outer FlatList stays the single scroll
// container). All actions (upload+submit / decline) live inside
// TapeRequestCard; this section only owns the list slice.
// =============================================================================
function TapeRequestsSection({
  requests,
  onUpdated,
  onStale,
}: {
  requests: TapeRequestView[];
  onUpdated: (updated: TapeRequestView) => void;
  onStale: () => void;
}) {
  const { t } = useTranslation();
  const openCount = requests.filter(
    (row) => row.status === TapeRequestStatuses.Requested,
  ).length;

  return (
    <View style={{ marginBottom: space[6] }}>
      <Stack gap={3}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[2] }}>
          <Text
            variant="caption"
            tone="tertiary"
            weight="600"
            style={{ letterSpacing: 0.6 }}
          >
            {t('tape.inboxTitle').toUpperCase()}
          </Text>
          {openCount > 0 ? (
            <Tag label={String(openCount)} tone="accent" size="sm" />
          ) : null}
        </View>
        {requests.map((request) => (
          <TapeRequestCard
            key={request.id}
            request={request}
            viewer="TALENT"
            onUpdated={onUpdated}
            onStale={onStale}
          />
        ))}
      </Stack>
    </View>
  );
}

// =============================================================================
// InvitationsSection — Sprint 10 invite-to-apply inbox.
// -----------------------------------------------------------------------------
// Stacked cards above the applications list (inside ListHeaderComponent so
// the outer FlatList stays the single scroll container). Acceptance is
// implicit — "View role" routes to the role where applying resolves the
// invite server-side; only decline is an explicit action here.
// =============================================================================
function InvitationsSection({
  invites,
  lang,
  onViewRole,
  onDecline,
}: {
  invites: InvitationView[];
  lang: 'en' | 'ar';
  onViewRole: (roleId: string) => void;
  onDecline: (invite: InvitationView) => void;
}) {
  const { t } = useTranslation();

  return (
    <View style={{ marginBottom: space[6] }}>
      <Stack gap={3}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[2] }}>
          <Text
            variant="caption"
            tone="tertiary"
            weight="600"
            style={{ letterSpacing: 0.6 }}
          >
            {t('invitations.sectionTitle', { defaultValue: 'Invitations' }).toUpperCase()}
          </Text>
          <Tag label={String(invites.length)} tone="accent" size="sm" />
        </View>
        {invites.map((invite) => (
          <InvitationCard
            key={invite.id}
            invite={invite}
            lang={lang}
            onViewRole={onViewRole}
            onDecline={onDecline}
          />
        ))}
      </Stack>
    </View>
  );
}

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
    <Surface padding={4} radiusKey="lg" variant="solid">
      <Stack gap={3}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[2] }}>
          <Text variant="caption" tone="secondary" weight="600" numberOfLines={1} style={{ flexShrink: 1 }}>
            {producer?.companyName ??
              t('invitations.unknownProducer', { defaultValue: 'A producer' })}
          </Text>
          {producer?.verified ? (
            <Tag label={t('profile.verified')} tone="success" size="sm" />
          ) : null}
          <View style={{ flex: 1 }} />
          <Text variant="caption" tone="tertiary" numberOfLines={1}>
            {formatInviteRelative(invite.createdAt, lang)}
          </Text>
        </View>

        <View style={{ gap: 2 }}>
          <Text variant="h3" tone="primary" weight="600" numberOfLines={1}>
            {role.title}
          </Text>
          <Text
            variant="caption"
            tone="tertiary"
            weight="600"
            style={{ letterSpacing: 0.6 }}
            numberOfLines={1}
          >
            {role.projectTitle.toUpperCase()}
          </Text>
        </View>

        {invite.note ? (
          <Text variant="body" tone="secondary" numberOfLines={3}>
            {t('invitations.noteQuote', {
              defaultValue: '“{{note}}”',
              note: invite.note,
            })}
          </Text>
        ) : null}

        <View style={{ flexDirection: 'row', gap: space[2] }}>
          <View style={{ flex: 1 }}>
            <Button
              label={t('invitations.viewRoleCta', { defaultValue: 'View role' })}
              variant="primary"
              size="md"
              fullWidth
              onPress={() => onViewRole(role.id)}
              accessibilityLabel={t('invitations.viewRoleA11y', {
                defaultValue: 'View the role you were invited to',
              })}
            />
          </View>
          <View style={{ flex: 1 }}>
            <Button
              label={t('invitations.declineCta', { defaultValue: 'Decline' })}
              variant="ghost"
              size="md"
              fullWidth
              onPress={() => onDecline(invite)}
              accessibilityLabel={t('invitations.declineA11y', {
                defaultValue: 'Decline this invitation',
              })}
            />
          </View>
        </View>
      </Stack>
    </Surface>
  );
}

// Compact relative timestamp, matching the notifications feed treatment.
function formatInviteRelative(iso: string, lang: 'en' | 'ar'): string {
  const ms = Date.now() - new Date(iso).getTime();
  const min = Math.floor(ms / 60_000);
  if (min < 1) return lang === 'ar' ? 'الآن' : 'Just now';
  if (min < 60) return lang === 'ar' ? `قبل ${min} دقيقة` : `${min}m ago`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return lang === 'ar' ? `قبل ${hr} ساعة` : `${hr}h ago`;
  const day = Math.floor(hr / 24);
  if (day < 7) return lang === 'ar' ? `قبل ${day} يوم` : `${day}d ago`;
  const date = new Date(iso);
  return date.toLocaleDateString(lang === 'ar' ? 'ar-EG' : 'en-GB', {
    day: 'numeric',
    month: 'short',
  });
}

// =============================================================================
// ApplicationRow — single talent-side application card. Status tag in the
// top-right corner, project context line above the role title.
// =============================================================================
function ApplicationRow({
  app,
  lang,
  onPress,
}: {
  app: ApplicationView;
  lang: 'en' | 'ar';
  onPress: () => void;
}) {
  const { t } = useTranslation();
  const role = app.role;
  if (!role) return null;
  const statusLabel = t(`applications.status.${app.status}`, {
    defaultValue: app.status,
  });

  return (
    <Pressable onPress={onPress} hitSlop={4}>
      <Surface padding={4} radiusKey="lg" variant="solid">
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[3] }}>
          <View style={{ flex: 1, gap: 4 }}>
            <Text
              variant="caption"
              tone="tertiary"
              weight="600"
              style={{ letterSpacing: 0.6 }}
              numberOfLines={1}
            >
              {role.projectTitle.toUpperCase()}
            </Text>
            <Text variant="h3" tone="primary" weight="600" numberOfLines={1}>
              {role.title}
            </Text>
            <View
              style={{
                flexDirection: 'row',
                gap: space[2],
                marginTop: 4,
                alignItems: 'center',
              }}
            >
              <Tag label={statusLabel} tone={STATUS_TONE[app.status]} />
            </View>
            {/* Sprint 9 UX: when the application has graduated into a
                booking, surface a "View booking" cue so the talent
                knows the row routes to the booking detail (not the
                role). Visually distinct from the status tag so the
                tap target intent is unambiguous. */}
            {app.status === 'BOOKED' && app.activeBookingId ? (
              <Text
                variant="caption"
                tone="accent"
                weight="600"
                style={{ marginTop: space[1], letterSpacing: 0.4 }}
              >
                {t('applications.row.viewBooking', {
                  defaultValue: 'View booking',
                })}
              </Text>
            ) : null}
          </View>
          <DrillInIcon direction="forward" size={24} />
        </View>
      </Surface>
    </Pressable>
  );
}
