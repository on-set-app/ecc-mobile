import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ActivityIndicator,
  FlatList,
  type ListRenderItemInfo,
  Pressable,
  RefreshControl,
  StyleSheet,
  View,
} from 'react-native';

import {
  Avatar,
  Button,
  ScreenShell,
  Segment,
  Stack,
  Text,
} from '@/src/design/components';
import { StateIllustration } from '@/src/design/illustrations/StateIllustration';
import { useTheme } from '@/src/design/theme';
import { color, radius, space } from '@/src/design/tokens';
import { useTabBarInset } from '@/src/design/use-tab-bar-inset';
import { apiErrorCopy } from '@/src/lib/api-error-copy';
import { subscribeBookingDataChanged } from '@/src/lib/booking-data-events';
import { listThreads } from '@/src/lib/messaging-client';
import type { ThreadView } from '@/src/shared/dto/messaging';
import {
  type ConversationStatus,
  ConversationStatusValues,
  Roles,
} from '@/src/shared/enums';
import { useSession } from '@/src/store/session';
import { isolate } from '@/src/lib/bidi';
import { listStamp } from '@/src/screens/messaging/list-stamp';
import { TipPlacements } from '@/src/lib/notification-tip';
import { NotificationsOffTip } from '@/src/screens/notifications/NotificationsOffTip';
import { VerifiedMark } from '@/src/screens/search/RoleCard';

// =============================================================================
// Messages inbox tab — Sprint 6.
// -----------------------------------------------------------------------------
// Same screen serves talent + producer. ON-SET 2 tab root: large title with
// the unread count under it, the status Segment, then the threads as one inset
// grouped list (see ThreadRow).
//
// The title + status Segment are pinned ABOVE the list so the filter is
// always reachable, and stay mounted through loading and error states —
// a failed refetch never takes the filter away. Closed threads are
// filtered server-side (state='open' default).
//
// Not done: a "You: " prefix on the preview. ThreadView carries no sender
// for the last message (lastMessageBody/Kind only), so the client cannot
// tell whose it was without a contract change.
// =============================================================================

// Cursor pagination — first page seeds the inbox, onEndReached appends.
const PAGE_SIZE = 20;

// ON-SET Phase 2: inbox status filter — 'ALL' omits the ?status= param,
// the three ConversationStatus values pass through verbatim.
type InboxFilter = 'ALL' | ConversationStatus;
const INBOX_FILTERS = ['ALL', ...ConversationStatusValues] as const;

// One status per row, said as the first word of its context line. Pending is
// the default state of a conversation, so it says nothing; Booked and Closed
// are the two moments worth naming (PRODUCT.md vocabulary).
const STATUS_PREFIX_KEY: Record<ConversationStatus, string | null> = {
  PENDING: null,
  CONFIRMED: 'messaging.rowStatus.CONFIRMED',
  ARCHIVED: 'messaging.rowStatus.ARCHIVED',
};

const STATUS_LABEL_FALLBACK: Record<ConversationStatus, string> = {
  PENDING: 'Pending',
  CONFIRMED: 'Confirmed',
  ARCHIVED: 'Archived',
};

const FILTER_LABEL_FALLBACK: Record<InboxFilter, string> = {
  ALL: 'All',
  ...STATUS_LABEL_FALLBACK,
};

// FlatList virtualization tuning — start paginating well before the user
// hits the bottom, and keep the mounted window small.
const END_REACHED_THRESHOLD = 0.4;
const INITIAL_NUM_TO_RENDER = 8;
const WINDOW_SIZE = 7;

type Load =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | {
      status: 'ready';
      items: ThreadView[];
      totalUnreadCount: number;
      nextCursor: string | null;
    };

export default function MessagesTab() {
  const { t, i18n } = useTranslation();
  const lang: 'en' | 'ar' = i18n.language === 'en' ? 'en' : 'ar';
  const theme = useTheme(lang);
  const tabBar = useTabBarInset();
  const router = useRouter();
  // The inbox is shared by both roles, so the empty state has to know who is
  // looking — the talent copy ("when a producer shortlists you…") is wrong
  // advice for a producer.
  const session = useSession();
  const isProducer =
    session.status === 'signed-in' && session.pair.user.role === Roles.PRODUCER;
  const [load, setLoad] = useState<Load>({ status: 'idle' });
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [statusFilter, setStatusFilter] = useState<InboxFilter>('ALL');
  const hasLoadedRef = useRef(false);
  // Synchronous in-flight guard for pagination — useState read in
  // onEndReached is subject to stale closures, so the lock lives in a ref.
  const loadingMoreRef = useRef(false);
  const refreshSeqRef = useRef(0);

  const refresh = useCallback(async () => {
    // Supersession guard: switching filters fires overlapping refreshes,
    // and a slow response for the OLD filter must never overwrite the
    // list after a newer refresh already resolved.
    const seq = ++refreshSeqRef.current;
    try {
      const result = await listThreads({
        limit: PAGE_SIZE,
        ...(statusFilter !== 'ALL' ? { status: statusFilter } : null),
      });
      if (seq !== refreshSeqRef.current) return;
      setLoad({
        status: 'ready',
        items: result.items,
        totalUnreadCount: result.totalUnreadCount,
        nextCursor: result.nextCursor,
      });
      hasLoadedRef.current = true;
    } catch (err) {
      if (seq !== refreshSeqRef.current) return;
      if (!hasLoadedRef.current) {
        const message =
          apiErrorCopy(err, t, { fallbackKey: 'messaging.errors.loadInbox' });
        setLoad({ status: 'error', message });
      }
    }
  }, [statusFilter, t]);

  // Switching the status filter refetches with the new ?status= param.
  // Stale-while-revalidate: the current list stays mounted (the Segment
  // thumb is the immediate feedback) and the useFocusEffect below re-runs
  // because `refresh` changed identity. Resetting hasLoadedRef lets a
  // failed refetch surface the error state instead of silently keeping
  // the previous filter's rows.
  const onFilterChange = useCallback(
    (next: InboxFilter) => {
      if (next === statusFilter) return;
      hasLoadedRef.current = false;
      setStatusFilter(next);
    },
    [statusFilter],
  );

  // Runs on focus and whenever `refresh` changes identity (= the filter
  // changed) — exactly one request each time. It used to depend on
  // `load.status` too, so setting 'loading' re-ran the effect and every
  // first focus fired two requests; the functional update reads the status
  // without making it a dependency.
  useFocusEffect(
    useCallback(() => {
      setLoad((prev) => (prev.status === 'idle' ? { status: 'loading' } : prev));
      void refresh();
    }, [refresh]),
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
      const result = await listThreads({
        cursor,
        limit: PAGE_SIZE,
        ...(statusFilter !== 'ALL' ? { status: statusFilter } : null),
      });
      setLoad((prev) => {
        // Drop the page if a refresh replaced the list while in flight.
        if (prev.status !== 'ready' || prev.nextCursor !== cursor) return prev;
        // Append + dedupe by id — a thread bumped to page one by a new
        // message must not render twice when its old position pages in.
        const seen = new Set(prev.items.map((item) => item.id));
        return {
          status: 'ready',
          items: [
            ...prev.items,
            ...result.items.filter((item) => !seen.has(item.id)),
          ],
          // Canonical total across ALL open threads on every response —
          // keep the unread badge in sync with the freshest value.
          totalUnreadCount: result.totalUnreadCount,
          nextCursor: result.nextCursor,
        };
      });
    } catch {
      // Silent — user can pull-to-refresh to recover.
    } finally {
      loadingMoreRef.current = false;
      setLoadingMore(false);
    }
  }, [load, statusFilter]);

  const renderThreadRow = useCallback(
    ({ item, index }: ListRenderItemInfo<ThreadView>, lastIndex: number) => (
      <ThreadRow
        thread={item}
        lang={lang}
        first={index === 0}
        last={index === lastIndex}
        onPress={() =>
          router.push({
            pathname: '/threads/[id]',
            params: { id: item.id },
          } as never)
        }
      />
    ),
    [lang, router],
  );

  const header = (
    <View
      style={{
        paddingHorizontal: space[4],
        paddingTop: space[4],
        paddingBottom: space[4],
        gap: space[4],
      }}
    >
      {/* Tab root: large title, the deciding fact (unread) in one line under
          it. No bell here — the bell lives on the home tab only. */}
      <Stack gap={1}>
        <Text variant="largeTitle" accessibilityRole="header">
          {t('messaging.title', { defaultValue: 'Messages' })}
        </Text>
        {load.status === 'ready' && load.totalUnreadCount > 0 ? (
          <Text variant="subhead" tone="secondary">
            {t('messaging.unreadSubtitle', {
              defaultValue: '{{count}} unread',
              count: load.totalUnreadCount,
            })}
          </Text>
        ) : null}
      </Stack>
      {/* ON-SET Phase 2: conversation-status filter. 'ALL' drops the
          ?status= param; the rest pass through verbatim. */}
      <Segment<InboxFilter>
        widths="content"
        value={statusFilter}
        onChange={onFilterChange}
        options={INBOX_FILTERS.map((value) => ({
          value,
          label: t(`messaging.filter.${value}`, {
            defaultValue: FILTER_LABEL_FALLBACK[value],
          }),
        }))}
      />
      {/* C2: a "moment" tip while notifications are off. */}
      <NotificationsOffTip placement={TipPlacements.Messages} />
    </View>
  );

  if (load.status === 'loading' || load.status === 'idle') {
    return (
      <ScreenShell>
        {header}
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <ActivityIndicator color={theme.text.secondary} />
        </View>
      </ScreenShell>
    );
  }

  if (load.status === 'error') {
    return (
      <ScreenShell>
        {header}
        <View
          style={{
            flex: 1,
            alignItems: 'center',
            justifyContent: 'center',
            paddingHorizontal: space[6],
          }}
        >
          <Stack gap={3} style={{ alignItems: 'center' }}>
            <Text variant="headline" align="center">
              {t('messaging.errors.loadInbox', {
                defaultValue: 'Could not load messages.',
              })}
            </Text>
            <Text variant="callout" tone="secondary" align="center">
              {load.message}
            </Text>
            <Button
              label={t('common.retry', { defaultValue: 'Try again' })}
              variant="secondary"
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

  const lastIndex = load.items.length - 1;

  return (
    <ScreenShell underTabBar>
      {header}
      <FlatList
        data={load.items}
        keyExtractor={(item) => item.id}
        renderItem={(info) => renderThreadRow(info, lastIndex)}
        scrollIndicatorInsets={tabBar.scrollIndicatorInsets}
        contentContainerStyle={{
          paddingHorizontal: space[4],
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
        onEndReached={() => void loadMore()}
        onEndReachedThreshold={END_REACHED_THRESHOLD}
        initialNumToRender={INITIAL_NUM_TO_RENDER}
        windowSize={WINDOW_SIZE}
        ListEmptyComponent={
          <View
            style={{
              flex: 1,
              alignItems: 'center',
              justifyContent: 'center',
              paddingHorizontal: space[6],
              paddingVertical: space[12],
            }}
          >
            <Stack gap={2} style={{ alignItems: 'center' }}>
              <StateIllustration kind="quiet-on-set" />
              <Text variant="headline" align="center">
                {t('messaging.empty', {
                  defaultValue: 'No conversations yet',
                })}
              </Text>
              <Text variant="callout" tone="secondary" align="center">
                {statusFilter !== 'ALL'
                  ? t('messaging.emptyFiltered', {
                      defaultValue: 'No conversations match this filter.',
                    })
                  : isProducer
                  ? t('messaging.emptyHintProducer', {
                      defaultValue: 'Shortlist an applicant to start a conversation.',
                    })
                  : t('messaging.emptyHint', {
                      defaultValue:
                        'When a producer shortlists you, the conversation lands here.',
                    })}
              </Text>
            </Stack>
          </View>
        }
        ListFooterComponent={
          loadingMore ? (
            <View style={{ paddingVertical: space[4], marginTop: space[2] }}>
              <ActivityIndicator color={theme.text.secondary} />
            </View>
          ) : undefined
        }
      />
    </ScreenShell>
  );
}

// =============================================================================
// ThreadRow — one row of the inbox's inset grouped list.
// -----------------------------------------------------------------------------
// Avatar leading (with the verified check beside the name, never a tag), name
// + stamp on the first line, then "Role · Project" in ink and the last
// message in secondary, two lines at most. One status per row: a booked
// conversation says "Booked" and an archived one "Closed" at the start of its
// context line; pending says nothing (it is the default). Unread: semibold
// name and a tally count under the stamp.
//
// The FlatList draws the rows as one rounded group: the first row rounds its
// top corners, the last its bottom ones, and a hairline inset to the text
// separates neighbours.
// =============================================================================

const AVATAR_SIZE = 52;
const COUNT_BADGE_SIZE = 20;

function ThreadRow({
  thread,
  lang,
  first,
  last,
  onPress,
}: {
  thread: ThreadView;
  lang: 'en' | 'ar';
  first: boolean;
  last: boolean;
  onPress: () => void;
}) {
  const { t } = useTranslation();
  const theme = useTheme(lang);
  const isUnread = thread.unreadCount > 0;
  const lastMessage = thread.lastMessageBody ?? '';
  const stampText = listStamp(thread.lastMessageAt, lang, t);
  const statusWord = thread.conversationStatus
    ? STATUS_PREFIX_KEY[thread.conversationStatus]
    : null;
  const context = [
    statusWord ? t(statusWord) : null,
    isolate(thread.context.roleTitle),
    isolate(thread.context.projectTitle),
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={[
        t('messaging.openThreadA11y', {
          defaultValue: 'Open conversation with {{name}}',
          name: isolate(thread.counterparty.displayName),
        }),
        thread.counterparty.verified ? t('explore.verified') : null,
        context,
        isUnread
          ? t('messaging.unreadSubtitle', { count: thread.unreadCount })
          : null,
        stampText,
      ]
        .filter(Boolean)
        .join(', ')}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: space[3],
        paddingStart: space[4],
        backgroundColor: pressed ? theme.pressedFill : theme.surface,
        borderTopStartRadius: first ? radius.lg : 0,
        borderTopEndRadius: first ? radius.lg : 0,
        borderBottomStartRadius: last ? radius.lg : 0,
        borderBottomEndRadius: last ? radius.lg : 0,
      })}
    >
      <View style={{ paddingVertical: space[3] }}>
        <Avatar
          photoUrl={thread.counterparty.avatarUrl}
          name={thread.counterparty.displayName}
          size={AVATAR_SIZE}
        />
      </View>
      <View
        style={{
          flex: 1,
          flexDirection: 'row',
          gap: space[2],
          paddingVertical: space[3],
          paddingEnd: space[4],
          borderTopWidth: first ? 0 : StyleSheet.hairlineWidth,
          borderTopColor: theme.border,
        }}
      >
        <View style={{ flex: 1, gap: 2 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[1] }}>
            <Text
              variant="rowTitle"
              weight={isUnread ? '600' : undefined}
              numberOfLines={1}
              style={{ flexShrink: 1 }}
            >
              {isolate(thread.counterparty.displayName)}
            </Text>
            {thread.counterparty.verified ? (
              <VerifiedMark label={t('explore.verified')} />
            ) : null}
          </View>
          {/* Line 2: what the conversation is about, one line. Line 3: the
              last message, up to two. Server and user text is isolated so
              its punctuation stays on its own end in either direction. */}
          <Text variant="subhead" weight="500" tone="secondary" numberOfLines={1} uiDirection>
            {context}
          </Text>
          {lastMessage ? (
            <Text variant="subhead" tone="secondary" numberOfLines={2} uiDirection>
              {isolate(lastMessage)}
            </Text>
          ) : null}
        </View>
        <View style={{ alignItems: 'flex-end', gap: space[2], paddingTop: 2 }}>
          {stampText ? (
            <Text variant="footnote" tone={isUnread ? 'primary' : 'tertiary'} tabular numberOfLines={1}>
              {stampText}
            </Text>
          ) : null}
          {isUnread ? (
            <View
              style={{
                minWidth: COUNT_BADGE_SIZE,
                height: COUNT_BADGE_SIZE,
                paddingHorizontal: 6,
                borderRadius: radius.pill,
                backgroundColor: theme.tally,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Text variant="caption" compact tabular style={{ color: color.onMedia.primary }}>
                {thread.unreadCount}
              </Text>
            </View>
          ) : null}
        </View>
      </View>
    </Pressable>
  );
}
