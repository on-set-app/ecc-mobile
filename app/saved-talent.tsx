import { useFocusEffect, useRouter } from 'expo-router';
import {
  type ReactElement,
  useCallback,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import { useTranslation } from 'react-i18next';
import {
  ActivityIndicator,
  FlatList,
  type ListRenderItemInfo,
  RefreshControl,
  StyleSheet,
  View,
} from 'react-native';

import {
  Button,
  NativeHeader,
  Stack,
  Text,
  useConfirmSheet,
  useToast,
} from '@/src/design/components';
import { StateIllustration } from '@/src/design/illustrations/StateIllustration';
import { useTheme } from '@/src/design/theme';
import { space } from '@/src/design/tokens';
import { ApiError } from '@/src/lib/api';
import { API_ERROR_AUDIENCES, apiErrorCopy } from '@/src/lib/api-error-copy';
import { isolate } from '@/src/lib/bidi';
import { appDeferredCommits, UNDO_COMMIT_DELAY_MS } from '@/src/lib/deferred-commit';
import { listSavedTalent } from '@/src/lib/producer-client';
import { withProducerRoute } from '@/src/lib/route-guard';
import {
  EMPTY_SAVED_TALENT,
  createSavedTalentRemovals,
  fetchSavedTalentRows,
  savedTalentFooter,
  savedTalentReducer,
  shouldAutoLoadMore,
  showsEmptyState,
  visibleSavedTalent,
} from '@/src/lib/saved-talent';
import { unsaveTalent } from '@/src/lib/talent-client';
import { talentProfileHref } from '@/src/lib/talent-profile-route';
import { SAVED_TALENT_ROW_SEPARATOR_INSET, SavedTalentListRow } from '@/src/screens/saved/SavedTalentListRow';
import { SAVED_TALENT_PAGE_DEFAULT, type SavedTalentRow } from '@/src/shared/dto/talent';

// =============================================================================
// Saved talent (talent profile phase, M4) — the talent a producer bookmarked.
// -----------------------------------------------------------------------------
// Pushed from the bookmark in the Talent tab's title row (the same place the
// talent's Roles tab keeps Saved). Newest save first, 20 at a time, more as
// the list nears its end.
//
// Reloads replace the list. Pull to refresh reads page one again. Every
// focus reads as many rows as are loaded (in the largest pages allowed), so
// a save or unsave on a profile shows wherever the row was, and the scroll
// position holds.
//
// Remove: swipe a row toward its start edge, its "Remove from saved"
// VoiceOver / TalkBack action, or a long press. The house delete-with-Undo
// (src/lib/deferred-commit.ts, as Saved searches): the row goes at once with
// an Undo toast and the DELETE waits for the window to close; Undo cancels
// it and nothing is sent. A failed DELETE brings the row back. The removals
// live in one store for the app (below), so this screen opened again inside
// an Undo window still hides the row and hears Undo and the commit.
// The list logic and the removals are src/lib/saved-talent.ts.
//
// Blocked, hidden and deleted profiles never reach the list (server side).
// A profile that went away between the list and the tap opens the profile
// route's own not-found / unavailable state.
// =============================================================================

const END_REACHED_THRESHOLD = 0.4;
const STATUS_NOT_FOUND = 404;
const NO_SAVED_TALENT = { items: [], nextCursor: null };

/** The app's saved-talent removals: one store, shared by every mount of this screen. */
const removals = createSavedTalentRemovals({
  scheduler: appDeferredCommits,
  delayMs: UNDO_COMMIT_DELAY_MS,
  unsave: unsaveTalent,
});

/** A reload: page one again (pull to refresh, first load), or as many rows as are loaded (focus). */
type ReloadMode = 'reset' | 'keepLength';

type Status = { kind: 'loading' } | { kind: 'error'; message: string } | { kind: 'ready' };

function SavedTalentScreen() {
  const { t, i18n } = useTranslation();
  const lang: 'en' | 'ar' = i18n.language === 'en' ? 'en' : 'ar';
  const theme = useTheme(lang);
  const router = useRouter();
  const toast = useToast();
  const confirmSheet = useConfirmSheet();

  const [state, dispatch] = useReducer(savedTalentReducer, EMPTY_SAVED_TALENT);
  const removalsSnapshot = useSyncExternalStore(removals.subscribe, removals.getSnapshot);
  const [status, setStatus] = useState<Status>({ kind: 'loading' });
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [pageFailed, setPageFailed] = useState(false);
  const [swipeActive, setSwipeActive] = useState(false);
  const loadingMoreRef = useRef(false);
  const hasLoadedRef = useRef(false);
  const latestReloadRef = useRef(0);
  const stateRef = useRef(state);
  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  // A row that comes back (Undo, a failed DELETE) but is no longer listed.
  useEffect(() => removals.onRestore((item) => dispatch({ type: 'restore', item })), []);

  const reload = useCallback(
    async (mode: ReloadMode) => {
      const seq = removals.stamp();
      latestReloadRef.current = seq;
      const loaded = mode === 'keepLength' ? stateRef.current.items.length : 0;
      try {
        const page =
          loaded > 0
            ? await fetchSavedTalentRows(listSavedTalent, loaded)
            : await listSavedTalent({ limit: SAVED_TALENT_PAGE_DEFAULT });
        dispatch({ type: 'reloaded', seq, page });
      } catch (err) {
        // No producer profile yet: nothing saved, which is the empty state.
        if (err instanceof ApiError && err.status === STATUS_NOT_FOUND) {
          dispatch({ type: 'reloaded', seq, page: NO_SAVED_TALENT });
        } else {
          // A list already on screen stays; pull to refresh tries again.
          if (hasLoadedRef.current || seq !== latestReloadRef.current) return;
          setStatus({
            kind: 'error',
            message: apiErrorCopy(err, t, {
              fallbackKey: 'talentSaved.errors.load',
              audience: API_ERROR_AUDIENCES.PRODUCER,
            }),
          });
          return;
        }
      }
      hasLoadedRef.current = true;
      setPageFailed(false);
      setStatus({ kind: 'ready' });
    },
    [t],
  );

  useFocusEffect(
    useCallback(() => {
      void reload('keepLength');
    }, [reload]),
  );

  const onRefresh = async () => {
    setRefreshing(true);
    await reload('reset');
    setRefreshing(false);
  };

  const loadMore = useCallback(async () => {
    const { nextCursor: cursor, reload: from } = stateRef.current;
    if (!cursor || loadingMoreRef.current) return;
    loadingMoreRef.current = true;
    setLoadingMore(true);
    setPageFailed(false);
    try {
      const page = await listSavedTalent({ cursor, limit: SAVED_TALENT_PAGE_DEFAULT });
      dispatch({ type: 'nextPage', reload: from, cursor, page });
    } catch {
      setPageFailed(true);
    } finally {
      loadingMoreRef.current = false;
      setLoadingMore(false);
    }
  }, []);

  const visible = useMemo(() => visibleSavedTalent(state, removalsSnapshot), [state, removalsSnapshot]);
  const paging = {
    visibleCount: visible.length,
    nextCursor: state.nextCursor,
    loadingMore,
    failed: pageFailed,
    emptyPagesInRow: state.emptyPagesInRow,
  };
  const autoLoad = status.kind === 'ready' && shouldAutoLoadMore(paging);

  // Every loaded row removed but more pages left: read on, don't say "empty".
  // Re-checked whenever the cursor moves or a load ends; started on the next
  // tick, outside the render that found the list empty.
  useEffect(() => {
    if (!autoLoad) return;
    const timer = setTimeout(() => void loadMore(), 0);
    return () => clearTimeout(timer);
  }, [autoLoad, state.nextCursor, loadingMore, loadMore]);

  const remove = useCallback(
    (id: string): boolean => {
      const item = stateRef.current.items.find((row) => row.id === id);
      if (!item) return false;
      const removed = removals.remove(item, (err) =>
        toast.showError(
          apiErrorCopy(err, t, {
            fallbackKey: 'talentSaved.errors.unsave',
            audience: API_ERROR_AUDIENCES.PRODUCER,
          }),
        ),
      );
      if (removed) {
        toast.showInfo(t('talentSaved.list.removed', { name: isolate(item.displayName) }), {
          action: { label: t('common.undo'), onPress: () => removals.undo(id) },
        });
      }
      return removed;
    },
    [t, toast],
  );

  const openProfile = useCallback(
    (id: string) => router.push(talentProfileHref(id) as never),
    [router],
  );

  const openActions = useCallback(
    (item: SavedTalentRow) => {
      confirmSheet.show({
        presentation: 'menu',
        title: isolate(item.displayName),
        actions: [
          { label: t('talentSaved.list.remove'), variant: 'destructive', onPress: () => remove(item.id) },
        ],
        cancelLabel: t('common.cancel'),
      });
    },
    [confirmSheet, remove, t],
  );

  const renderRow = useCallback(
    ({ item }: ListRenderItemInfo<SavedTalentRow>) => (
      <SavedTalentListRow
        row={item}
        onOpen={openProfile}
        onRemove={remove}
        onLongPress={openActions}
        onSwipeActive={setSwipeActive}
      />
    ),
    [openActions, openProfile, remove],
  );

  const header = <NativeHeader title={t('talentSaved.list.title')} />;

  if (status.kind !== 'ready') {
    return (
      <View style={{ flex: 1, backgroundColor: theme.bg }}>
        {header}
        <View style={styles.center}>
          {status.kind === 'loading' ? (
            <ActivityIndicator color={theme.text.secondary} />
          ) : (
            <Stack gap={4} style={{ alignItems: 'center' }}>
              <Text variant="callout" tone="secondary" align="center">
                {status.message}
              </Text>
              <Button
                label={t('common.retry')}
                variant="secondary"
                size="md"
                onPress={() => {
                  setStatus({ kind: 'loading' });
                  void reload('reset');
                }}
              />
            </Stack>
          )}
        </View>
      </View>
    );
  }

  const footerKind = savedTalentFooter(paging);
  let footer: ReactElement | undefined;
  if (footerKind === 'retry') {
    footer = (
      <Stack gap={2} style={styles.footerRetry}>
        <Text variant="footnote" tone="secondary" align="center">
          {t('talentSaved.errors.load')}
        </Text>
        <Button label={t('common.retry')} variant="secondary" size="sm" onPress={() => void loadMore()} />
      </Stack>
    );
  } else if (footerKind === 'spinner') {
    footer = (
      <View style={{ paddingVertical: space[4] }}>
        <ActivityIndicator color={theme.text.secondary} />
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      {header}
      <FlatList
        data={visible}
        keyExtractor={(item) => item.id}
        renderItem={renderRow}
        scrollEnabled={!swipeActive}
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.content}
        ItemSeparatorComponent={RowSeparator}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={theme.text.secondary} />
        }
        onEndReached={() => {
          // After a failed page the footer's Try again is the way on, not a loop.
          if (!pageFailed) void loadMore();
        }}
        onEndReachedThreshold={END_REACHED_THRESHOLD}
        ListEmptyComponent={
          !showsEmptyState(visible.length, state.nextCursor) ? undefined : (
            <View style={styles.empty}>
              <Stack gap={3} style={{ alignItems: 'center' }}>
                <StateIllustration kind="next-scene" />
                <Text variant="title3" align="center" accessibilityRole="header">
                  {t('talentSaved.list.emptyTitle')}
                </Text>
                <Text variant="callout" tone="secondary" align="center">
                  {t('talentSaved.list.emptyBody')}
                </Text>
                <Button
                  label={t('talentSaved.list.browse')}
                  variant="secondary"
                  size="md"
                  onPress={() => router.navigate('/(tabs)/discover' as never)}
                />
              </Stack>
            </View>
          )
        }
        ListFooterComponent={footer}
      />
    </View>
  );
}

/** Hairline between rows, inset to the text like a grouped list. */
function RowSeparator() {
  const theme = useTheme();
  return (
    <View style={{ backgroundColor: theme.surface }}>
      <View
        style={{
          height: StyleSheet.hairlineWidth,
          marginStart: SAVED_TALENT_ROW_SEPARATOR_INSET,
          backgroundColor: theme.border,
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: space[6] },
  content: { paddingTop: space[2], paddingBottom: space[16] },
  empty: { paddingVertical: space[8], paddingHorizontal: space[4] },
  footerRetry: { alignItems: 'center', paddingVertical: space[4], paddingHorizontal: space[4] },
});

export default withProducerRoute(SavedTalentScreen);
