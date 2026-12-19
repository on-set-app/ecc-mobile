import { useFocusEffect, useRouter } from 'expo-router';
import { type ReactElement, useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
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
  createSavedTalentRemover,
  needsMoreToShow,
  savedTalentReducer,
  savedTalentUndoKey,
  visibleSavedTalent,
} from '@/src/lib/saved-talent';
import { unsaveTalent } from '@/src/lib/talent-client';
import { talentProfileHref } from '@/src/lib/talent-profile-route';
import { SAVED_TALENT_ROW_SEPARATOR_INSET, SavedTalentRow } from '@/src/screens/saved/SavedTalentRow';
import { SAVED_TALENT_PAGE_DEFAULT, type SavedTalentItem } from '@/src/shared/dto/talent';

// =============================================================================
// Saved talent (talent profile phase, M4) — the talent a producer bookmarked.
// -----------------------------------------------------------------------------
// Pushed from the bookmark in the Talent tab's title row (the same place the
// talent's Roles tab keeps Saved). Newest save first, 20 at a time, more as
// the list nears its end; pull to refresh; read again on every focus, so a
// save or unsave on a profile shows when the producer comes back. A reload
// merges into the rows already loaded rather than cutting back to page one.
//
// Remove: swipe a row toward its start edge, its "Remove from saved"
// VoiceOver / TalkBack action, or a long press. The house delete-with-Undo
// (src/lib/deferred-commit.ts, as Saved searches): the row goes at once with
// an Undo toast and the DELETE waits for the window to close; Undo cancels
// it and nothing is sent. A failed DELETE brings the row back where it was.
// The list logic and the remove coordination are src/lib/saved-talent.ts.
//
// Blocked, hidden and deleted profiles never reach the list (server side).
// A profile that went away between the list and the tap opens the profile
// route's own not-found / unavailable state.
// =============================================================================

const END_REACHED_THRESHOLD = 0.4;
const STATUS_NOT_FOUND = 404;
const NO_SAVED_TALENT = { items: [], nextCursor: null };

type Status = { kind: 'loading' } | { kind: 'error'; message: string } | { kind: 'ready' };

const isPendingElsewhere = (id: string) => appDeferredCommits.isPending(savedTalentUndoKey(id));

function SavedTalentScreen() {
  const { t, i18n } = useTranslation();
  const lang: 'en' | 'ar' = i18n.language === 'en' ? 'en' : 'ar';
  const theme = useTheme(lang);
  const router = useRouter();
  const toast = useToast();
  const confirmSheet = useConfirmSheet();

  const [state, dispatch] = useReducer(savedTalentReducer, EMPTY_SAVED_TALENT);
  const [status, setStatus] = useState<Status>({ kind: 'loading' });
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [pageFailed, setPageFailed] = useState(false);
  const [swipeActive, setSwipeActive] = useState(false);
  const loadingMoreRef = useRef(false);
  const hasLoadedRef = useRef(false);
  const reloadSeqRef = useRef(0);
  const stateRef = useRef(state);
  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  const [remover] = useState(() =>
    createSavedTalentRemover({
      scheduler: appDeferredCommits,
      delayMs: UNDO_COMMIT_DELAY_MS,
      unsave: unsaveTalent,
      dispatch,
    }),
  );

  const refresh = useCallback(async () => {
    const seq = ++reloadSeqRef.current;
    dispatch({ type: 'reloadStarted', seq });
    try {
      const page = await listSavedTalent({ limit: SAVED_TALENT_PAGE_DEFAULT });
      dispatch({ type: 'firstPage', seq, page });
    } catch (err) {
      // No producer profile yet: nothing saved, which is the empty state.
      if (err instanceof ApiError && err.status === STATUS_NOT_FOUND) {
        dispatch({ type: 'firstPage', seq, page: NO_SAVED_TALENT });
      } else {
        // A list already on screen stays; pull to refresh tries again.
        if (hasLoadedRef.current || seq !== reloadSeqRef.current) return;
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
    setStatus({ kind: 'ready' });
  }, [t]);

  useFocusEffect(
    useCallback(() => {
      void refresh();
    }, [refresh]),
  );

  const onRefresh = async () => {
    setRefreshing(true);
    await refresh();
    setRefreshing(false);
  };

  const loadMore = useCallback(async () => {
    const cursor = stateRef.current.nextCursor;
    if (!cursor || loadingMoreRef.current) return;
    loadingMoreRef.current = true;
    setLoadingMore(true);
    setPageFailed(false);
    try {
      const page = await listSavedTalent({ cursor, limit: SAVED_TALENT_PAGE_DEFAULT });
      dispatch({ type: 'nextPage', cursor, page });
    } catch {
      setPageFailed(true);
    } finally {
      loadingMoreRef.current = false;
      setLoadingMore(false);
    }
  }, []);

  const visible = useMemo(() => visibleSavedTalent(state, isPendingElsewhere), [state]);
  const moreToShow = needsMoreToShow(visible.length, state.nextCursor);

  // Every loaded row removed but more pages left: read on, don't say "empty".
  // Started on the next tick, outside the render that found the list empty.
  useEffect(() => {
    if (status.kind !== 'ready' || !moreToShow || pageFailed) return;
    const timer = setTimeout(() => void loadMore(), 0);
    return () => clearTimeout(timer);
  }, [status.kind, moreToShow, pageFailed, loadMore]);

  const remove = useCallback(
    (id: string) => {
      const item = stateRef.current.items.find((row) => row.id === id);
      const onUnsaveFailed = (err: unknown) =>
        toast.showError(
          apiErrorCopy(err, t, {
            fallbackKey: 'talentSaved.errors.unsave',
            audience: API_ERROR_AUDIENCES.PRODUCER,
          }),
        );
      if (!item || !remover.remove(id, onUnsaveFailed)) return;
      toast.showInfo(t('talentSaved.list.removed', { name: isolate(item.displayName) }), {
        action: { label: t('common.undo'), onPress: () => remover.undo(id) },
      });
    },
    [remover, t, toast],
  );

  const openProfile = useCallback(
    (id: string) => router.push(talentProfileHref(id) as never),
    [router],
  );

  const openActions = useCallback(
    (item: SavedTalentItem) => {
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
    ({ item }: ListRenderItemInfo<SavedTalentItem>) => (
      <SavedTalentRow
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
                  void refresh();
                }}
              />
            </Stack>
          )}
        </View>
      </View>
    );
  }

  let footer: ReactElement | undefined;
  if (pageFailed) {
    footer = (
      <Stack gap={2} style={styles.footerRetry}>
        <Text variant="footnote" tone="secondary" align="center">
          {t('talentSaved.errors.load')}
        </Text>
        <Button label={t('common.retry')} variant="secondary" size="sm" onPress={() => void loadMore()} />
      </Stack>
    );
  } else if (loadingMore || moreToShow) {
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
          moreToShow ? undefined : (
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
