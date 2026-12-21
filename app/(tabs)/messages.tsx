import { useFocusEffect, useRouter } from 'expo-router';
import { memo, useCallback, useLayoutEffect, useRef, useState } from 'react';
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
  ListGroupCell,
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
  applyPinFields,
  INBOX_TABS,
  inboxEmptyCopy,
  inboxPageFailure,
  inboxQuery,
  type InboxTab,
  InboxTabs,
  isPinned,
  markAllRead,
  markAllReadToastKey,
  PageFailures,
  type PinFields,
  pinFields,
  reloadLimit,
  threadSearchParam,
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
// as one grouped card drawn a row at a time (ListGroupCell: the veil, never
// glass per row), so the list stays virtualized. Pinned threads lead (the
// server orders them) and carry a pin mark. A long press, or the screen
// reader's action, pins and unpins a row, optimistically.
//
// The header stays mounted through loading and error states, so a failed
// search never takes the field or the tabs away, and the field keeps focus.
//
// Only the newest request may paint (request sequence, as discover.tsx). A
// change made here (a pin, mark all as read) bumps the sequence too, so a
// list or page answer already in flight can't bring back what it changed;
// the list is then read again.
// =============================================================================

const PAGE_SIZE = 20;
const SEARCH_DEBOUNCE_MS = 300;
const END_REACHED_THRESHOLD = 0.4;
const INITIAL_NUM_TO_RENDER = 8;
const WINDOW_SIZE = 7;

const AVATAR_SIZE = 52;
const COUNT_BADGE_SIZE = 20;
const PIN_MARK_SIZE = 15;
const HEADER_GLYPH_SIZE = 22;
/** The row's side padding; the separator starts at the text after the avatar. */
const ROW_PADDING = space[4];
const SEPARATOR_INSET = ROW_PADDING + AVATAR_SIZE + space[3];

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
  // The page cursor whose request failed: not asked again until a retry or
  // a refresh, so scrolling can't fire the same failing request repeatedly.
  const [failedCursor, setFailedCursor] = useState<string | null>(null);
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
  // List and page requests in flight.
  const inFlightRef = useRef(0);
  // The request (by requestSeqRef) that already restarted after a stale
  // cursor: a second refusal stops paging.
  const restartedSeqRef = useRef(-1);
  // Synchronous in-flight guard for pagination.
  const loadingMoreRef = useRef(false);
  const failedCursorRef = useRef<string | null>(null);
  // The latest values, for the stable callbacks the memoized rows and the
  // list's onEndReached hold.
  const loadRef = useRef(load);
  const keyRef = useRef(key);
  const tabRef = useRef(tab);
  const searchRef = useRef(search);
  // Before paint, so no tap or onEndReached can read the values of the
  // render before.
  useLayoutEffect(() => {
    loadRef.current = load;
    keyRef.current = key;
    tabRef.current = tab;
    searchRef.current = search;
  }, [load, key, tab, search]);

  const rememberFailedCursor = useCallback((cursor: string | null) => {
    failedCursorRef.current = cursor;
    setFailedCursor(cursor);
  }, []);

  // Page 1 by default; `limit` reads more at once (see reloadInPlace).
  const refresh = useCallback(async (limit: number = PAGE_SIZE) => {
    const seq = ++requestSeqRef.current;
    inFlightRef.current += 1;
    try {
      const result = await listThreads(inboxQuery(tab, search, { limit }));
      if (seq !== requestSeqRef.current) return;
      setLoad({
        status: 'ready',
        items: result.items,
        totalUnreadCount: result.totalUnreadCount,
        nextCursor: result.nextCursor,
      });
      loadedKeyRef.current = key;
      rememberFailedCursor(null);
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
    } finally {
      inFlightRef.current -= 1;
    }
  }, [key, rememberFailedCursor, search, t, tab]);
  const refreshRef = useRef(refresh);
  useLayoutEffect(() => {
    refreshRef.current = refresh;
  }, [refresh]);

  /**
   * Reads the list on screen again after a change of its own dropped an
   * answer in flight, as deep as it is loaded (up to the server's cap), so
   * someone far down keeps their rows and their place.
   */
  const reloadInPlace = useCallback(() => {
    const current = loadRef.current;
    const loaded = current.status === 'ready' ? current.items.length : 0;
    void refreshRef.current(reloadLimit(loaded, PAGE_SIZE));
  }, []);

  /**
   * A change made here: drop every list or page answer still in flight (it
   * would bring back what the change replaced). True when one was dropped,
   * so the caller reads the list again once the change has landed.
   */
  const supersedeRequests = useCallback((): boolean => {
    requestSeqRef.current += 1;
    return inFlightRef.current > 0;
  }, []);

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

  // The next page. Stable (reads the latest state through refs) so the list
  // keeps one onEndReached; it also fires when the first page doesn't fill
  // the screen.
  const loadMore = useCallback(async () => {
    const current = loadRef.current;
    if (current.status !== 'ready' || !current.nextCursor) return;
    // Never send the old list's cursor with a new tab or search.
    if (loadedKeyRef.current !== keyRef.current) return;
    if (loadingMoreRef.current) return;
    const cursor = current.nextCursor;
    if (failedCursorRef.current === cursor) return;
    loadingMoreRef.current = true;
    setLoadingMore(true);
    const seqAtStart = requestSeqRef.current;
    inFlightRef.current += 1;
    try {
      const result = await listThreads(
        inboxQuery(tabRef.current, searchRef.current, { limit: PAGE_SIZE, cursor }),
      );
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
      if (seqAtStart !== requestSeqRef.current) return;
      const failure = inboxPageFailure(err, cursor, restartedSeqRef.current === seqAtStart);
      if (failure === PageFailures.Restart) {
        // A cursor the server no longer reads: page 1 again, quietly, once.
        setLoad((prev) => (prev.status === 'ready' ? { ...prev, nextCursor: null } : prev));
        void refreshRef.current();
        restartedSeqRef.current = requestSeqRef.current;
      } else if (failure === PageFailures.Stop) {
        setLoad((prev) => (prev.status === 'ready' ? { ...prev, nextCursor: null } : prev));
      } else {
        rememberFailedCursor(cursor);
      }
    } finally {
      inFlightRef.current -= 1;
      loadingMoreRef.current = false;
      setLoadingMore(false);
    }
  }, [rememberFailedCursor]);

  const retryPage = () => {
    rememberFailedCursor(null);
    void loadMore();
  };

  // Pin / unpin: the row moves at once; only its pin fields change, from
  // the server's answer or back as they were (with a toast) on failure, so
  // neither undoes a later change to the row.
  const togglePin = useCallback(
    async (thread: ThreadView) => {
      const pin = !isPinned(thread);
      const before: PinFields = { pinned: thread.pinned, pinnedAt: thread.pinnedAt };
      const dropped = supersedeRequests();
      const keyAtStart = keyRef.current;
      const apply = (fields: PinFields) =>
        setLoad((prev) =>
          prev.status === 'ready' && keyRef.current === keyAtStart
            ? {
                ...prev,
                items: applyPinFields(prev.items, thread, fields, tabRef.current, prev.nextCursor !== null),
              }
            : prev,
        );
      apply(pinFields(thread, pin, new Date().toISOString()));
      try {
        const answer = pin ? await pinThread(thread.id) : await unpinThread(thread.id);
        apply({ pinned: answer.pinned, pinnedAt: answer.pinnedAt });
      } catch (err) {
        apply(before);
        toast.showError(
          apiErrorCopy(err, t, {
            fallbackKey: pin ? 'messaging.pin.errors.pin' : 'messaging.pin.errors.unpin',
          }),
        );
      }
      if (dropped) reloadInPlace();
    },
    [reloadInPlace, supersedeRequests, t, toast],
  );

  const openThread = useCallback(
    (id: string) => router.push({ pathname: '/threads/[id]', params: { id } } as never),
    [router],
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
    const dropped = supersedeRequests();
    try {
      const { count } = await markAllThreadsRead();
      setLoad((prev) =>
        prev.status === 'ready'
          ? {
              ...prev,
              items: markAllRead(prev.items, tabRef.current),
              totalUnreadCount: 0,
              // The Unread tab is empty now; its next page would be too.
              nextCursor: tabRef.current === InboxTabs.Unread ? null : prev.nextCursor,
            }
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
      // The rows on screen are already right; read again only for an
      // answer this dropped.
      if (dropped) reloadInPlace();
      setMarkingAll(false);
    }
  };

  const onTabChange = (next: InboxTab) => {
    if (next !== tab) setTab(next);
  };

  const itemCount = load.status === 'ready' ? load.items.length : 0;
  const renderItem = useCallback(
    ({ item, index }: ListRenderItemInfo<ThreadView>) => (
      <ListGroupCell first={index === 0} last={index === itemCount - 1} separatorInset={SEPARATOR_INSET}>
        <ThreadRow
          thread={item}
          lang={lang}
          onOpen={openThread}
          onMenu={openRowMenu}
          onTogglePin={togglePin}
        />
      </ListGroupCell>
    ),
    [itemCount, lang, openRowMenu, openThread, togglePin],
  );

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
  const pageFailed = failedCursor !== null && failedCursor === load.nextCursor;

  return (
    <ScreenShell underTabBar>
      {header}
      <FlatList
        data={load.items}
        keyExtractor={(item) => item.id}
        renderItem={renderItem}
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
                {t(empty.titleKey, { query: isolate(query) })}
              </Text>
              <Text variant="callout" tone="secondary" align="center">
                {t(empty.hintKey)}
              </Text>
            </Stack>
          </View>
        }
        ListFooterComponent={
          loadingMore ? (
            <View style={{ paddingVertical: space[4], marginTop: space[2] }}>
              <ActivityIndicator color={theme.text.secondary} />
            </View>
          ) : pageFailed ? (
            <View style={{ alignItems: 'center', paddingVertical: space[3] }}>
              <Button variant="ghost" size="sm" label={t('common.retry')} onPress={retryPage} />
            </View>
          ) : undefined
        }
      />
    </ScreenShell>
  );
}

// =============================================================================
// ThreadRow — one row of the inbox's grouped card (inside a ListGroupCell).
// -----------------------------------------------------------------------------
// Avatar leading (with the verified check beside the name, never a tag), name
// on the first line, then "Role · Project" and the last message, two lines at
// most. One status per row: a booked conversation says "Booked" and a closed
// one "Closed" at the start of its context line; pending says nothing.
// Trailing: the stamp, then the pin mark and the unread count. Unread: a
// semibold name and the tally count. The cell draws the veil and the
// separator; the row draws only its pressed fill. Memoized: the callbacks it
// gets are stable and take the thread.
// =============================================================================

const ThreadRow = memo(function ThreadRow({
  thread,
  lang,
  onOpen,
  onMenu,
  onTogglePin,
}: {
  thread: ThreadView;
  lang: 'en' | 'ar';
  onOpen: (id: string) => void;
  onMenu: (thread: ThreadView) => void;
  onTogglePin: (thread: ThreadView) => void;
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
      onPress={() => onOpen(thread.id)}
      onLongPress={() => onMenu(thread)}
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
        if (e.nativeEvent.actionName === TOGGLE_PIN_ACTION) onTogglePin(thread);
      }}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: space[3],
        minHeight: size.row,
        paddingHorizontal: ROW_PADDING,
        paddingVertical: space[3],
        backgroundColor: pressed ? theme.pressedFill : undefined,
      })}
    >
      <Avatar
        photoUrl={thread.counterparty.avatarUrl}
        name={thread.counterparty.displayName}
        size={AVATAR_SIZE}
      />
      <View style={{ flex: 1, gap: space[1] }}>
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
      <View style={{ alignItems: 'flex-end', gap: space[2], paddingTop: space[1] }}>
        {stampText ? (
          <Text variant="footnote" tone={isUnread ? 'primary' : 'tertiary'} tabular numberOfLines={1}>
            {stampText}
          </Text>
        ) : null}
        {pinned || isUnread ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[1] }}>
            {/* Decorative: the row's label already says "Pinned". */}
            {pinned ? (
              <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
                <PushPinGlyph size={PIN_MARK_SIZE} color={theme.accentText} filled />
              </View>
            ) : null}
            {isUnread ? (
              <View
                style={{
                  minWidth: COUNT_BADGE_SIZE,
                  height: COUNT_BADGE_SIZE,
                  paddingHorizontal: space[1],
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
});
