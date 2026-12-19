import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useReducer, useRef, useState } from 'react';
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
import { API_ERROR_AUDIENCES, apiErrorCopy } from '@/src/lib/api-error-copy';
import { isolate } from '@/src/lib/bidi';
import { listSavedTalent } from '@/src/lib/producer-client';
import { withProducerRoute } from '@/src/lib/route-guard';
import {
  EMPTY_SAVED_TALENT,
  savedTalentReducer,
  savedTalentRemoval,
  visibleSavedTalent,
  type SavedTalentRemoval,
} from '@/src/lib/saved-talent';
import { saveTalent, unsaveTalent } from '@/src/lib/talent-client';
import { talentProfileHref } from '@/src/lib/talent-profile-route';
import { SAVED_TALENT_ROW_SEPARATOR_INSET, SavedTalentRow } from '@/src/screens/saved/SavedTalentRow';
import { SAVED_TALENT_PAGE_DEFAULT, type SavedTalentItem } from '@/src/shared/dto/talent';

// =============================================================================
// Saved talent (talent profile phase, M4) — the talent a producer bookmarked.
// -----------------------------------------------------------------------------
// Pushed from the bookmark in the Talent tab's title row (the same place the
// talent's Roles tab keeps Saved). Newest save first, 20 at a time, more as
// the list nears its end; pull to refresh; read again on every focus, so a
// save or unsave on a profile shows when the producer comes back.
//
// Remove: swipe a row toward its start edge, its "Remove from saved"
// VoiceOver / TalkBack action, or a long press. The row goes at once and the
// DELETE is sent; a failure puts it back where it was with an error toast.
// Once it is gone a toast offers Undo, which saves the talent again.
// The list logic (pages, dedupe, optimistic remove, undo) is
// src/lib/saved-talent.ts.
//
// Blocked, hidden and deleted profiles never reach the list (server side).
// A profile that went away between the list and the tap opens the profile
// route's own "not available" state.
// =============================================================================

const END_REACHED_THRESHOLD = 0.4;

type Status = { kind: 'loading' } | { kind: 'error'; message: string } | { kind: 'ready' };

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
  const [swipeActive, setSwipeActive] = useState(false);
  const loadingMoreRef = useRef(false);
  const hasLoadedRef = useRef(false);
  /** Every save / unsave sent so far, chained; a reload waits for them so it can't undo one. */
  const inflightRef = useRef<Promise<unknown>>(Promise.resolve());
  const stateRef = useRef(state);
  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  const refresh = useCallback(async () => {
    await inflightRef.current;
    try {
      const page = await listSavedTalent({ limit: SAVED_TALENT_PAGE_DEFAULT });
      dispatch({ type: 'firstPage', page });
      hasLoadedRef.current = true;
      setStatus({ kind: 'ready' });
    } catch (err) {
      // A list already on screen stays; pull to refresh tries again.
      if (hasLoadedRef.current) return;
      setStatus({
        kind: 'error',
        message: apiErrorCopy(err, t, {
          fallbackKey: 'talentSaved.errors.load',
          audience: API_ERROR_AUDIENCES.PRODUCER,
        }),
      });
    }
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
    try {
      const page = await listSavedTalent({ cursor, limit: SAVED_TALENT_PAGE_DEFAULT });
      dispatch({ type: 'nextPage', cursor, page });
    } catch {
      // Silent: pull to refresh recovers.
    } finally {
      loadingMoreRef.current = false;
      setLoadingMore(false);
    }
  }, []);

  const track = useCallback((request: Promise<unknown>) => {
    inflightRef.current = Promise.allSettled([inflightRef.current, request]);
  }, []);

  const undo = useCallback(
    (removal: SavedTalentRemoval) => {
      dispatch({ type: 'restore', removal });
      track(
        saveTalent(removal.item.id).catch((err: unknown) => {
          dispatch({ type: 'removed', id: removal.item.id });
          toast.showError(
            apiErrorCopy(err, t, {
              fallbackKey: 'talentSaved.errors.save',
              audience: API_ERROR_AUDIENCES.PRODUCER,
            }),
          );
        }),
      );
    },
    [t, toast, track],
  );

  const remove = useCallback(
    (id: string) => {
      const removal = savedTalentRemoval(stateRef.current, id);
      if (!removal || stateRef.current.hidden.has(id)) return;
      dispatch({ type: 'hide', id });
      track(
        unsaveTalent(id).then(
          () => {
            dispatch({ type: 'removed', id });
            toast.showInfo(t('talentSaved.list.removed', { name: isolate(removal.item.displayName) }), {
              action: { label: t('common.undo'), onPress: () => undo(removal) },
            });
          },
          (err: unknown) => {
            dispatch({ type: 'unhide', id });
            toast.showError(
              apiErrorCopy(err, t, {
                fallbackKey: 'talentSaved.errors.unsave',
                audience: API_ERROR_AUDIENCES.PRODUCER,
              }),
            );
          },
        ),
      );
    },
    [t, toast, track, undo],
  );

  const openActions = useCallback(
    (item: SavedTalentItem) => {
      confirmSheet.show({
        presentation: 'menu',
        title: item.displayName,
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
        onPress={() => router.push(talentProfileHref(item.id) as never)}
        onRemove={() => remove(item.id)}
        onLongPress={() => openActions(item)}
        onSwipeActive={setSwipeActive}
      />
    ),
    [openActions, remove, router],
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

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      {header}
      <FlatList
        data={visibleSavedTalent(state)}
        keyExtractor={(item) => item.id}
        renderItem={renderRow}
        scrollEnabled={!swipeActive}
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.content}
        ItemSeparatorComponent={RowSeparator}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={theme.text.secondary} />
        }
        onEndReached={() => void loadMore()}
        onEndReachedThreshold={END_REACHED_THRESHOLD}
        ListEmptyComponent={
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
        }
        ListFooterComponent={
          loadingMore ? (
            <View style={{ paddingVertical: space[4] }}>
              <ActivityIndicator color={theme.text.secondary} />
            </View>
          ) : undefined
        }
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
});

export default withProducerRoute(SavedTalentScreen);
