import { useFocusEffect, useRouter } from 'expo-router';
import type { TFunction } from 'i18next';
import { type ReactNode, useCallback, useRef, useState } from 'react';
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
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  Button,
  DrillInIcon,
  NotificationBell,
  Segment,
  Stack,
  Surface,
  Tag,
  Text,
  useToast,
} from '@/src/design/components';
import { applicationStatusTone } from '@/src/design/status-tones';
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
import { InvitationStatuses } from '@/src/shared/enums';

// =============================================================================
// Talent "my applications" tab — Sprint 4 polish.
// -----------------------------------------------------------------------------
// Triple-duty talent inbox behind a Segment control: Applications (cursor-
// paginated list), Invitations (invite-to-apply cards), and Tapes (self-tape
// request cards). Each segment renders its own list body + empty state
// inside the single FlatList scroll container.
//
// Applications list: everything the talent has applied to, newest first.
// Each row carries the embedded role+project preview returned by
// GET /v1/applications/me, so no per-row fetching is needed.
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

// The talent view triple-duty inbox — a Segment control switches the list
// body between the three slices instead of stacking them all above the
// fold. Applications keeps its cursor pagination; invitations and tapes
// are small in-memory lists.
type TalentSection = 'applications' | 'invitations' | 'tapes';

type TalentRow = ApplicationView | InvitationView | TapeRequestView;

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
  const [section, setSection] = useState<TalentSection>('applications');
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
                  toast.showSuccess(
                    t('invitations.declineSuccess', {
                      defaultValue: 'Invitation declined.',
                    }),
                  );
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

  const onTapeUpdated = useCallback((updated: TapeRequestView) => {
    setTapeRequests((prev) =>
      prev.map((row) => (row.id === updated.id ? updated : row)),
    );
  }, []);

  // One renderItem for all three segments — the section discriminates the
  // union. Casts are safe because `rows` below is sourced per-section.
  const renderRow = useCallback(
    ({ item }: ListRenderItemInfo<TalentRow>) => {
      if (section === 'invitations') {
        return (
          <InvitationCard
            invite={item as InvitationView}
            lang={lang}
            onViewRole={(roleId) =>
              router.push({
                pathname: '/roles/[id]',
                params: { id: roleId },
              } as never)
            }
            onDecline={onDeclineInvite}
          />
        );
      }
      if (section === 'tapes') {
        return (
          <TapeRequestCard
            request={item as TapeRequestView}
            viewer="TALENT"
            onUpdated={onTapeUpdated}
            onStale={() => void refreshTapeRequests()}
          />
        );
      }
      const app = item as ApplicationView;
      return (
        <ApplicationRow
          app={app}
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
            if (app.status === 'BOOKED' && app.activeBookingId) {
              router.push({
                pathname: '/bookings/[id]',
                params: { id: app.activeBookingId },
              } as never);
              return;
            }
            if (app.role) {
              router.push({
                pathname: '/roles/[id]',
                params: {
                  id: app.role.id,
                  projectId: app.role.projectId,
                },
              } as never);
            }
          }}
        />
      );
    },
    [section, lang, router, onDeclineInvite, onTapeUpdated, refreshTapeRequests],
  );

  if (load.status === 'loading' || load.status === 'idle') {
    return (
      <ScreenShell>
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <ActivityIndicator color={theme.accent} />
        </View>
      </ScreenShell>
    );
  }

  if (load.status === 'error') {
    return (
      <ScreenShell>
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
      </ScreenShell>
    );
  }

  // Body rows for the selected segment — applications is the paginated
  // slice; invitations + tapes are the small in-memory inbox slices.
  const rows: TalentRow[] =
    section === 'applications'
      ? load.items
      : section === 'invitations'
        ? invites
        : tapeRequests;

  const withCount = (label: string, count: number) =>
    count > 0 ? `${label} (${count})` : label;

  return (
    <ScreenShell>
      <FlatList
        data={rows}
        extraData={section}
        keyExtractor={(item) => item.id}
        renderItem={renderRow}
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
        onEndReached={
          section === 'applications' ? () => void loadMore() : undefined
        }
        onEndReachedThreshold={END_REACHED_THRESHOLD}
        initialNumToRender={INITIAL_NUM_TO_RENDER}
        windowSize={WINDOW_SIZE}
        ItemSeparatorComponent={RowGap}
        ListHeaderComponent={
          <View style={{ marginBottom: space[5], gap: space[4] }}>
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'flex-start',
                justifyContent: 'space-between',
                gap: space[3],
              }}
            >
              <Stack gap={2} style={{ flex: 1 }}>
                <Text variant="display" tone="primary">
                  {t('applications.myTitle')}
                </Text>
                {section === 'applications' && load.items.length > 0 ? (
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
            <Segment<TalentSection>
              value={section}
              onChange={setSection}
              options={[
                {
                  value: 'applications',
                  label: withCount(
                    t('applications.segmentApplications', {
                      defaultValue: 'Applications',
                    }),
                    load.items.length,
                  ),
                },
                {
                  value: 'invitations',
                  label: withCount(
                    t('applications.segmentInvitations', {
                      defaultValue: 'Invitations',
                    }),
                    invites.length,
                  ),
                },
                {
                  value: 'tapes',
                  label: withCount(
                    t('applications.segmentTapes', { defaultValue: 'Tapes' }),
                    tapeRequests.length,
                  ),
                },
              ]}
            />
          </View>
        }
        ListEmptyComponent={
          section === 'applications' ? (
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
          ) : section === 'invitations' ? (
            <Surface padding={5} radiusKey="lg" variant="solid">
              <Stack gap={3} style={{ alignItems: 'center' }}>
                <Text variant="h3" tone="primary" align="center">
                  {t('applications.invitationsEmpty', {
                    defaultValue: 'No invitations right now.',
                  })}
                </Text>
                <Text variant="body" tone="secondary" align="center">
                  {t('applications.invitationsEmptyHint', {
                    defaultValue:
                      'When a producer invites you to a role, it appears here.',
                  })}
                </Text>
              </Stack>
            </Surface>
          ) : (
            <Surface padding={5} radiusKey="lg" variant="solid">
              <Stack gap={3} style={{ alignItems: 'center' }}>
                <Text variant="h3" tone="primary" align="center">
                  {t('applications.tapesEmpty', {
                    defaultValue: 'No tape requests.',
                  })}
                </Text>
                <Text variant="body" tone="secondary" align="center">
                  {t('applications.tapesEmptyHint', {
                    defaultValue:
                      'When a producer requests a self-tape, it lands here.',
                  })}
                </Text>
              </Stack>
            </Surface>
          )
        }
        ListFooterComponent={
          section === 'applications' && loadingMore ? (
            <View style={{ paddingVertical: space[4], marginTop: space[3] }}>
              <ActivityIndicator color={theme.accent} />
            </View>
          ) : null
        }
      />
    </ScreenShell>
  );
}

// ON-SET flat tab-screen chrome — plain theme.bg canvas + safe area.
// Replaces the glass-era GlassBackdrop gradient wash.
function ScreenShell({ children }: { children?: ReactNode }) {
  const theme = useTheme();
  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <SafeAreaView style={{ flex: 1 }}>{children}</SafeAreaView>
    </View>
  );
}

// Row separator — reproduces the Stack gap={3} spacing the pre-FlatList
// layout used between cards.
function RowGap() {
  return <View style={{ height: space[3] }} />;
}

// =============================================================================
// InvitationCard — Sprint 10 invite-to-apply inbox card, now rendered as a
// row of the Invitations segment. Acceptance is implicit — "View role"
// routes to the role where applying resolves the invite server-side; only
// decline is an explicit action here.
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
            {formatInviteRelative(invite.createdAt, lang, t)}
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
// Copy comes from the time.* i18n namespace (CLDR plural forms handled by
// i18next per-locale) instead of hardcoded EN/AR literals.
function formatInviteRelative(
  iso: string,
  lang: 'en' | 'ar',
  t: TFunction,
): string {
  const ms = Date.now() - new Date(iso).getTime();
  const min = Math.floor(ms / 60_000);
  if (min < 1) return t('time.justNow', { defaultValue: 'Just now' });
  if (min < 60)
    return t('time.minutesAgo', { defaultValue: '{{count}}m ago', count: min });
  const hr = Math.floor(min / 60);
  if (hr < 24)
    return t('time.hoursAgo', { defaultValue: '{{count}}h ago', count: hr });
  const day = Math.floor(hr / 24);
  if (day < 7)
    return t('time.daysAgo', { defaultValue: '{{count}}d ago', count: day });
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
              <Tag label={statusLabel} tone={applicationStatusTone(app.status)} />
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
