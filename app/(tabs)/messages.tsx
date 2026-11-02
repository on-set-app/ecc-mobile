import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ActivityIndicator,
  FlatList,
  type ListRenderItemInfo,
  Pressable,
  RefreshControl,
  View,
} from 'react-native';

import {
  Avatar,
  Button,
  NotificationBell,
  ScreenShell,
  Segment,
  Stack,
  Surface,
  Tag,
  Text,
  type TagTone,
} from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { space } from '@/src/design/tokens';
import { apiErrorCopy } from '@/src/lib/api-error-copy';
import { listThreads } from '@/src/lib/messaging-client';
import type { ThreadView } from '@/src/shared/dto/messaging';
import {
  type ConversationStatus,
  ConversationStatusValues,
  Roles,
} from '@/src/shared/enums';
import { useSession } from '@/src/store/session';
import { isolate } from '@/src/lib/bidi';
import { inboxStamp } from '@/src/lib/chat-time';

// =============================================================================
// Messages inbox tab — Sprint 6.
// -----------------------------------------------------------------------------
// Same screen serves talent + producer. Each row is a single thread:
//   - Counterparty avatar (talent's photo or producer's company initial)
//   - Counterparty display name
//   - Role · Project context line
//   - Last message excerpt (with "system" tone for system messages)
//   - Relative stamp (time today, then yesterday / weekday / date)
//   - Unread: bold name + bold preview + accent dot (logical `end`, RTL-safe)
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

// Status Tag tone mapping — ON-SET soft+ink pairs (Tag resolves each tone
// to the theme's soft bg / ink text): CONFIRMED = successSoft/successInk,
// PENDING = warningSoft/warningInk, ARCHIVED = chip/neutral ink.
const STATUS_TONE: Record<ConversationStatus, TagTone> = {
  PENDING: 'warning',
  CONFIRMED: 'success',
  ARCHIVED: 'neutral',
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
    ({ item }: ListRenderItemInfo<ThreadView>) => (
      <ThreadRow
        thread={item}
        lang={lang}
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
        paddingHorizontal: space[5],
        paddingTop: space[5],
        paddingBottom: space[4],
      }}
    >
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'flex-start',
          justifyContent: 'space-between',
          gap: space[3],
          marginBottom: space[4],
        }}
      >
        <Stack gap={2} style={{ flex: 1 }}>
          <Text variant="display" tone="primary">
            {t('messaging.title', { defaultValue: 'Messages' })}
          </Text>
          {load.status === 'ready' && load.totalUnreadCount > 0 ? (
            <Text variant="body" tone="secondary">
              {t('messaging.unreadSubtitle', {
                defaultValue: '{{count}} unread',
                count: load.totalUnreadCount,
              })}
            </Text>
          ) : null}
        </Stack>
        <View style={{ paddingTop: space[2] }}>
          <NotificationBell />
        </View>
      </View>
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
    </View>
  );

  if (load.status === 'loading' || load.status === 'idle') {
    return (
      <ScreenShell>
        {header}
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <ActivityIndicator color={theme.accent} />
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
            paddingHorizontal: space[5],
          }}
        >
          <Stack gap={4} style={{ alignItems: 'center' }}>
            <Text variant="h3" tone="primary" align="center">
              {t('messaging.errors.loadInbox', {
                defaultValue: 'Could not load messages.',
              })}
            </Text>
            <Text variant="body" tone="secondary" align="center">
              {load.message}
            </Text>
            <Button
              label={t('common.retry', { defaultValue: 'Try again' })}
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

  return (
    <ScreenShell>
      {header}
      <FlatList
        data={load.items}
        keyExtractor={(item) => item.id}
        renderItem={renderThreadRow}
        contentContainerStyle={{
          paddingHorizontal: space[5],
          paddingTop: space[1],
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
        ListEmptyComponent={
          <Surface padding={5} radiusKey="lg" variant="outlined">
            <Stack gap={2} style={{ alignItems: 'center' }}>
              <Text variant="h3" tone="primary" align="center">
                {t('messaging.empty', {
                  defaultValue: 'No conversations yet',
                })}
              </Text>
              <Text variant="body" tone="secondary" align="center">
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
          </Surface>
        }
        ListFooterComponent={
          loadingMore ? (
            <View style={{ paddingVertical: space[4], marginTop: space[2] }}>
              <ActivityIndicator color={theme.accent} />
            </View>
          ) : undefined
        }
      />
    </ScreenShell>
  );
}

// Row separator — reproduces the Stack gap={2} spacing the pre-FlatList
// layout used between cards.
function RowGap() {
  return <View style={{ height: space[2] }} />;
}

// =============================================================================
// ThreadRow — single inbox card.
// =============================================================================
function ThreadRow({
  thread,
  lang,
  onPress,
}: {
  thread: ThreadView;
  lang: 'en' | 'ar';
  onPress: () => void;
}) {
  const { t } = useTranslation();
  const theme = useTheme(lang);
  const isUnread = thread.unreadCount > 0;
  const lastMessage = thread.lastMessageBody ?? '';
  const isSystem = thread.lastMessageKind === 'SYSTEM';
  const stamp = inboxStamp(thread.lastMessageAt, lang);
  const stampText =
    stamp.kind === 'yesterday'
      ? t('messaging.yesterday')
      : stamp.kind === 'today'
      ? t('messaging.today')
      : stamp.text;
  // Latin small-caps idiom only — letterSpacing breaks Arabic joining.
  const roleTitle =
    lang === 'ar' ? thread.context.roleTitle : thread.context.roleTitle.toUpperCase();

  return (
    <Pressable
      onPress={onPress}
      hitSlop={4}
      accessibilityRole="button"
      accessibilityLabel={[
        t('messaging.openThreadA11y', {
          defaultValue: 'Open conversation with {{name}}',
          name: isolate(thread.counterparty.displayName),
        }),
        isUnread
          ? t('messaging.unreadSubtitle', { count: thread.unreadCount })
          : null,
      ]
        .filter(Boolean)
        .join(', ')}
    >
      <Surface padding={4} radiusKey="lg" variant="outlined">
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[3] }}>
          <View>
            <Avatar
              photoUrl={thread.counterparty.avatarUrl}
              name={thread.counterparty.displayName}
              size={56}
            />
            {isUnread ? (
              <View
                style={{
                  position: 'absolute',
                  // Logical edge: top-end corner of the avatar in both
                  // directions.
                  end: 0,
                  top: 0,
                  width: 14,
                  height: 14,
                  borderRadius: 7,
                  backgroundColor: theme.accent,
                  borderWidth: 2,
                  borderColor: theme.surface,
                }}
              />
            ) : null}
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: space[2],
              }}
            >
              <Text
                variant="h3"
                tone="primary"
                weight={isUnread ? '700' : '400'}
                numberOfLines={2}
                style={{ flex: 1 }}
              >
                {isolate(thread.counterparty.displayName)}
              </Text>
              {stampText ? (
                <Text
                  variant="caption"
                  tone={isUnread ? 'accent' : 'tertiary'}
                  weight={isUnread ? '600' : '400'}
                  numberOfLines={1}
                >
                  {stampText}
                </Text>
              ) : null}
            </View>
            {/* Tags on their own wrapping row: sharing the name's line, they
                squeezed the counterpart's name to nothing at 320 pt or with
                large text (QA 2026-11-02). */}
            {thread.counterparty.verified || thread.conversationStatus ? (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[1] }}>
                {thread.counterparty.verified ? (
                  <Tag
                    label={t('explore.verified', { defaultValue: 'Verified' })}
                    tone="success"
                    size="sm"
                  />
                ) : null}
                {/* Defensive: older cached payloads may predate
                    conversationStatus — render no tag rather than guess. */}
                {thread.conversationStatus ? (
                  <Tag
                    label={t(`messaging.status.${thread.conversationStatus}`, {
                      defaultValue: STATUS_LABEL_FALLBACK[thread.conversationStatus],
                    })}
                    tone={STATUS_TONE[thread.conversationStatus]}
                    size="sm"
                  />
                ) : null}
              </View>
            ) : null}
            <Text
              variant="caption"
              tone="tertiary"
              weight="600"
              numberOfLines={1}
              uiDirection
              style={lang === 'ar' ? undefined : { letterSpacing: 0.6 }}
            >
              {`${isolate(roleTitle)} · ${isolate(thread.context.projectTitle)}`}
            </Text>
            {lastMessage ? (
              <Text
                variant="body"
                tone={isUnread ? 'primary' : isSystem ? 'tertiary' : 'secondary'}
                weight={isUnread ? '600' : '400'}
                numberOfLines={2}
                style={{
                  marginTop: 2,
                  fontStyle: isSystem ? 'italic' : 'normal',
                }}
              >
                {lastMessage}
              </Text>
            ) : null}
          </View>
        </View>
      </Surface>
    </Pressable>
  );
}
