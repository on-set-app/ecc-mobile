import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ActivityIndicator,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  Pressable,
  RefreshControl,
  ScrollView,
  View,
} from 'react-native';

import {
  Avatar,
  Button,
  ListGroup,
  RoundButton,
  ScreenHeader,
  ScreenShell,
  SearchField,
  Segment,
  Stack,
  Text,
  useConfirmSheet,
  useToast,
} from '@/src/design/components';
import { PushPinGlyph, ReadAllGlyph } from '@/src/design/icons/glyphs';
import { StateIllustration } from '@/src/design/illustrations/StateIllustration';
import { useTheme } from '@/src/design/theme';
import { color, radius, size, space } from '@/src/design/tokens';
import { useTabBarInset } from '@/src/design/use-tab-bar-inset';
import { apiErrorCopy } from '@/src/lib/api-error-copy';
import { syncAppBadge } from '@/src/lib/app-badge';
import { isolate } from '@/src/lib/bidi';
import { useBookingDataChanged } from '@/src/lib/booking-data-events';
import {
  INBOX_TABS,
  inboxEmptyCopy,
  inboxQuery,
  type InboxTab,
  InboxTabs,
  isPinned,
  markAllRead,
  markAllReadToastKey,
  shouldRestartInbox,
  threadSearchParam,
  upsertThread,
  withPin,
} from '@/src/lib/inbox';
import {
  listThreads,
  markAllThreadsRead,
  pinThread,
  unpinThread,
} from '@/src/lib/messaging-client';
import { TipPlacements } from '@/src/lib/notification-tip';
import { useDebouncedValue } from '@/src/lib/use-debounced-value';
import { listStamp } from '@/src/screens/messaging/list-stamp';
import { NotificationsOffTip } from '@/src/screens/notifications/NotificationsOffTip';
import { VerifiedMark } from '@/src/screens/search/RoleCard';
import { THREAD_SEARCH_MAX_LENGTH, type ThreadView } from '@/src/shared/dto/messaging';
import { type ConversationStatus, Roles } from '@/src/shared/enums';
import { useSession } from '@/src/store/session';

// =============================================================================
// Messages inbox tab — both roles.
// -----------------------------------------------------------------------------
// UX B2: the large title with a round "Mark all as read" button, the unread
// count under it, a search over people, projects and messages (debounced,
// sent as the server's `q`), the tabs All / Unread / Pinned, then the threads
// as one grouped list (veiled card, never glass per row). Pinned threads lead
// (the server orders them) and carry a pin mark. A long press, or the screen
// reader's actions, pins and unpins a row, optimistically.
//
// The header stays mounted through loading and error states, so a failed
// search never takes the field or the tabs away, and the field keeps focus.
// Only the newest request may paint (request sequence, as discover.tsx).
// =============================================================================

const PAGE_SIZE = 20;
const SEARCH_DEBOUNCE_MS = 300;
/** Ask for the next page this far (pt) before the end of the list. */
const LOAD_MORE_DISTANCE = 240;
const SCROLL_EVENT_THROTTLE_MS = 100;

const AVATAR_SIZE = 52;
const COUNT_BADGE_SIZE = 20;
const PIN_MARK_SIZE = 15;
const HEADER_GLYPH_SIZE = 22;

// One status per row, said as the first word of its context line. Pending is
// the default state of a conversation, so it says nothing; Booked and Closed
// are the two moments worth naming (PRODUCT.md vocabulary).
const STATUS_PREFIX_KEY: Record<ConversationStatus, string | null> = {
  PENDING: null,
  CONFIRMED: 'messaging.rowStatus.CONFIRMED',
  ARCHIVED: 'messaging.rowStatus.ARCHIVED',
};

/** The screen reader's pin action on a row. */
const TOGGLE_PIN_ACTION = 'togglePin';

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

/** Which list is on screen: the tab and the (debounced, trimmed) search. */
function listKey(tab: InboxTab, search: string): string {
  return `${tab}|${threadSearchParam(search) ?? ''}`;
}

export default function MessagesTab() {
  const { t, i18n } = useTranslation();
  const lang: 'en' | 'ar' = i18n.language === 'en' ? 'en' : 'ar';
  const theme = useTheme(lang);
  const tabBar = useTabBarInset();
  const router = useRouter();
  const toast = useToast();
  const confirmSheet = useConfirmSheet();
  // The inbox is shared by both roles, so the empty state has to know who is
  // looking — the talent copy ("when a producer shortlists you…") is wrong
  // advice for a producer.
  const session = useSession();
  const isProducer =
    session.status === 'signed-in' && session.pair.user.role === Roles.PRODUCER;

  const [load, setLoad] = useState<Load>({ status: 'idle' });
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [markingAll, setMarkingAll] = useState(false);
  const [tab, setTab] = useState<InboxTab>(InboxTabs.All);
  const [searchText, setSearchText] = useState('');
  const search = useDebouncedValue(searchText, SEARCH_DEBOUNCE_MS);
  const key = listKey(tab, search);

  // The list the rows on screen belong to (null before the first answer).
  // A failed request for another list shows the error state rather than
  // letting the old rows pass for its answer.
  const loadedKeyRef = useRef<string | null>(null);
  // Only the newest request may paint (responses can land out of order).
  const requestSeqRef = useRef(0);
  // The request (by requestSeqRef) that already restarted after a stale
  // cursor: a second refusal falls back to the silent page failure.
  const restartedSeqRef = useRef(-1);
  // Synchronous in-flight guard for pagination (state is a stale closure
  // inside onScroll).
  const loadingMoreRef = useRef(false);
  // The current list, for answers that land after the person moved on.
  const keyRef = useRef(key);
  const tabRef = useRef(tab);
  useEffect(() => {
    keyRef.current = key;
    tabRef.current = tab;
  }, [key, tab]);

  const refresh = useCallback(async () => {
    const seq = ++requestSeqRef.current;
    try {
      const result = await listThreads(inboxQuery(tab, search, { limit: PAGE_SIZE }));
      if (seq !== requestSeqRef.current) return;
      setLoad({
        status: 'ready',
        items: result.items,
        totalUnreadCount: result.totalUnreadCount,
        nextCursor: result.nextCursor,
      });
      loadedKeyRef.current = key;
    } catch (err) {
      if (seq !== requestSeqRef.current) return;
      // A refresh of the list already on screen fails quietly (pull to
      // refresh again); a new tab or search says it failed.
      if (loadedKeyRef.current !== key) {
        loadedKeyRef.current = null;
        setLoad({
          status: 'error',
          message: apiErrorCopy(err, t, { fallbackKey: 'messaging.errors.loadInbox' }),
        });
      }
    }
  }, [key, search, t, tab]);

  // Runs on focus and whenever `refresh` changes identity (the tab or the
  // search changed): exactly one request each time. The current rows stay
  // up while the new list loads (the tab thumb and the field are the
  // feedback).
  useFocusEffect(
    useCallback(() => {
      setLoad((prev) => (prev.status === 'idle' ? { status: 'loading' } : prev));
      void refresh();
    }, [refresh]),
  );
  // A block elsewhere cancels bookings and closes chats: re-read now, not
  // only on the next focus (booking-data-events.ts).
  useBookingDataChanged(() => void refresh());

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
    const seqAtStart = requestSeqRef.current;
    try {
      const result = await listThreads(inboxQuery(tab, search, { limit: PAGE_SIZE, cursor }));
      if (seqAtStart !== requestSeqRef.current) return;
      setLoad((prev) => {
        if (prev.status !== 'ready' || prev.nextCursor !== cursor) return prev;
        // Append + dedupe by id: a thread that moved up between pages must
        // not render twice.
        const seen = new Set(prev.items.map((item) => item.id));
        return {
          status: 'ready',
          items: [...prev.items, ...result.items.filter((item) => !seen.has(item.id))],
          totalUnreadCount: result.totalUnreadCount,
          nextCursor: result.nextCursor,
        };
      });
    } catch (err) {
      // A cursor the server no longer reads (400 "Invalid pagination
      // cursor") restarts this list from page 1, quietly, once.
      if (
        seqAtStart === requestSeqRef.current &&
        shouldRestartInbox(err, cursor, restartedSeqRef.current === seqAtStart)
      ) {
        setLoad((prev) => (prev.status === 'ready' ? { ...prev, nextCursor: null } : prev));
        void refresh();
        restartedSeqRef.current = requestSeqRef.current;
      }
      // Otherwise silent: pull to refresh recovers.
    } finally {
      loadingMoreRef.current = false;
      setLoadingMore(false);
    }
  }, [load, refresh, search, tab]);

  const onScroll = useCallback(
    ({ nativeEvent }: NativeSyntheticEvent<NativeScrollEvent>) => {
      const { layoutMeasurement, contentOffset, contentSize } = nativeEvent;
      const distanceFromEnd = contentSize.height - (layoutMeasurement.height + contentOffset.y);
      if (distanceFromEnd < LOAD_MORE_DISTANCE) void loadMore();
    },
    [loadMore],
  );

  // Pin / unpin: the row moves at once; the server's answer replaces it, and
  // a failure puts it back as it was, with a toast.
  const togglePin = useCallback(
    async (thread: ThreadView) => {
      const pin = !isPinned(thread);
      const keyAtStart = keyRef.current;
      const apply = (next: ThreadView) =>
        setLoad((prev) =>
          prev.status === 'ready' && keyRef.current === keyAtStart
            ? { ...prev, items: upsertThread(prev.items, next, tabRef.current) }
            : prev,
        );
      apply(withPin(thread, pin, new Date().toISOString()));
      try {
        const answer = pin ? await pinThread(thread.id) : await unpinThread(thread.id);
        apply(answer);
        toast.showSuccess(t(pin ? 'messaging.pin.done' : 'messaging.pin.undone'));
      } catch (err) {
        apply(thread);
        toast.showError(
          apiErrorCopy(err, t, {
            fallbackKey: pin ? 'messaging.pin.errors.pin' : 'messaging.pin.errors.unpin',
          }),
        );
      }
    },
    [t, toast],
  );

  const openRowMenu = useCallback(
    (thread: ThreadView) => {
      confirmSheet.show({
        presentation: 'menu',
        title: thread.counterparty.displayName,
        cancelLabel: t('common.cancel'),
        actions: [
          {
            label: isPinned(thread) ? t('messaging.pin.unpin') : t('messaging.pin.pin'),
            onPress: () => void togglePin(thread),
          },
        ],
      });
    },
    [confirmSheet, t, togglePin],
  );

  const onMarkAllRead = async () => {
    if (markingAll) return;
    setMarkingAll(true);
    try {
      const { count } = await markAllThreadsRead();
      setLoad((prev) =>
        prev.status === 'ready'
          ? { ...prev, items: markAllRead(prev.items, tabRef.current), totalUnreadCount: 0 }
          : prev,
      );
      const message = t(markAllReadToastKey(count));
      if (count > 0) toast.showSuccess(message);
      else toast.showInfo(message);
      // The thread half of the app-icon badge is gone now.
      void syncAppBadge();
    } catch (err) {
      toast.showServerError(apiErrorCopy(err, t, { fallbackKey: 'messaging.errors.markAllRead' }));
    } finally {
      setMarkingAll(false);
    }
  };

  const onTabChange = (next: InboxTab) => {
    if (next !== tab) setTab(next);
  };

  const header = (
    <View
      style={{
        paddingHorizontal: space[4],
        paddingTop: space[4],
        paddingBottom: space[4],
        gap: space[3],
      }}
    >
      {/* Tab root: large title, the deciding fact (unread) in one line under
          it, and the one round button. */}
      <Stack gap={0}>
        <ScreenHeader
          title={t('messaging.title')}
          style={{ marginBottom: 0 }}
          actions={
            <RoundButton
              accessibilityLabel={t('messaging.markAllRead.cta')}
              accessibilityState={{ busy: markingAll }}
              disabled={markingAll}
              onPress={() => void onMarkAllRead()}
            >
              {({ color: ink }) => <ReadAllGlyph size={HEADER_GLYPH_SIZE} color={ink} />}
            </RoundButton>
          }
        />
        {load.status === 'ready' && load.totalUnreadCount > 0 ? (
          <Text variant="subhead" tone="secondary">
            {t('messaging.unreadSubtitle', { count: load.totalUnreadCount })}
          </Text>
        ) : null}
      </Stack>
      <SearchField
        value={searchText}
        onChangeText={setSearchText}
        placeholder={t('messaging.searchPlaceholder')}
        clearLabel={t('messaging.searchClear')}
        maxLength={THREAD_SEARCH_MAX_LENGTH}
      />
      <Segment<InboxTab>
        value={tab}
        onChange={onTabChange}
        options={INBOX_TABS.map((value) => ({ value, label: t(`messaging.filter.${value}`) }))}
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
              {t('messaging.errors.loadInbox')}
            </Text>
            <Text variant="callout" tone="secondary" align="center">
              {load.message}
            </Text>
            <Button
              label={t('common.retry')}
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

  const empty = inboxEmptyCopy(tab, search, isProducer);
  const query = threadSearchParam(search) ?? '';

  return (
    <ScreenShell underTabBar>
      {header}
      <ScrollView
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        scrollIndicatorInsets={tabBar.scrollIndicatorInsets}
        contentContainerStyle={{
          paddingHorizontal: space[4],
          paddingBottom: space[16] + tabBar.overlap,
          flexGrow: 1,
        }}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={theme.text.secondary} />
        }
        onScroll={onScroll}
        scrollEventThrottle={SCROLL_EVENT_THROTTLE_MS}
      >
        {load.items.length === 0 ? (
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
                {t(empty.titleKey, { query: isolate(query) })}
              </Text>
              <Text variant="callout" tone="secondary" align="center">
                {t(empty.hintKey)}
              </Text>
            </Stack>
          </View>
        ) : (
          <ListGroup>
            {load.items.map((item) => (
              <ThreadRow
                key={item.id}
                thread={item}
                lang={lang}
                onPress={() =>
                  router.push({ pathname: '/threads/[id]', params: { id: item.id } } as never)
                }
                onLongPress={() => openRowMenu(item)}
                onTogglePin={() => void togglePin(item)}
              />
            ))}
          </ListGroup>
        )}
        {loadingMore ? (
          <View style={{ paddingVertical: space[4], marginTop: space[2] }}>
            <ActivityIndicator color={theme.text.secondary} />
          </View>
        ) : null}
      </ScrollView>
    </ScreenShell>
  );
}

// =============================================================================
// ThreadRow — one row of the inbox's grouped list.
// -----------------------------------------------------------------------------
// Avatar leading (with the verified check beside the name, never a tag), name
// on the first line, then "Role · Project" and the last message, two lines at
// most. One status per row: a booked conversation says "Booked" and a closed
// one "Closed" at the start of its context line; pending says nothing.
// Trailing: the stamp, then the pin mark and the unread count. Unread: a
// semibold name and the tally count. The group card draws the veil and the
// separators; the row draws only its pressed fill.
// =============================================================================

function ThreadRow({
  thread,
  lang,
  onPress,
  onLongPress,
  onTogglePin,
}: {
  thread: ThreadView;
  lang: 'en' | 'ar';
  onPress: () => void;
  onLongPress: () => void;
  onTogglePin: () => void;
}) {
  const { t } = useTranslation();
  const theme = useTheme(lang);
  const isUnread = thread.unreadCount > 0;
  const pinned = isPinned(thread);
  const lastMessage = thread.lastMessageBody ?? '';
  const stampText = listStamp(thread.lastMessageAt, lang, t);
  const statusWord = thread.conversationStatus ? STATUS_PREFIX_KEY[thread.conversationStatus] : null;
  const context = [
    statusWord ? t(statusWord) : null,
    isolate(thread.context.roleTitle),
    isolate(thread.context.projectTitle),
  ]
    .filter(Boolean)
    .join(' · ');
  const pinLabel = pinned ? t('messaging.pin.unpin') : t('messaging.pin.pin');

  return (
    <Pressable
      onPress={onPress}
      onLongPress={onLongPress}
      accessibilityRole="button"
      accessibilityLabel={[
        t('messaging.openThreadA11y', { name: isolate(thread.counterparty.displayName) }),
        pinned ? t('messaging.pin.mark') : null,
        thread.counterparty.verified ? t('explore.verified') : null,
        context,
        isUnread ? t('messaging.unreadSubtitle', { count: thread.unreadCount }) : null,
        stampText,
      ]
        .filter(Boolean)
        .join(', ')}
      accessibilityActions={[{ name: TOGGLE_PIN_ACTION, label: pinLabel }]}
      onAccessibilityAction={(e) => {
        if (e.nativeEvent.actionName === TOGGLE_PIN_ACTION) onTogglePin();
      }}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: space[3],
        minHeight: size.row,
        paddingHorizontal: space[3] + 2,
        paddingVertical: space[3],
        backgroundColor: pressed ? theme.pressedFill : undefined,
      })}
    >
      <Avatar
        photoUrl={thread.counterparty.avatarUrl}
        name={thread.counterparty.displayName}
        size={AVATAR_SIZE}
      />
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
          {thread.counterparty.verified ? <VerifiedMark label={t('explore.verified')} /> : null}
        </View>
        {/* Line 2: what the conversation is about, one line. Line 3: the
            last message, up to two. Server and user text is isolated so its
            punctuation stays on its own end in either direction. */}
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
        {pinned || isUnread ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[1] }}>
            {pinned ? (
              <View accessible accessibilityRole="image" accessibilityLabel={t('messaging.pin.mark')}>
                <PushPinGlyph size={PIN_MARK_SIZE} color={theme.accentText} filled />
              </View>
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
        ) : null}
      </View>
    </Pressable>
  );
}
