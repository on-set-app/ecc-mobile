import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
  ScreenHeader,
  ScreenShell,
  Segment,
  Stack,
  Text,
  useToast,
} from '@/src/design/components';
import { StateIllustration } from '@/src/design/illustrations/StateIllustration';
import { useTheme } from '@/src/design/theme';
import { MIN_TOUCH_TARGET, space } from '@/src/design/tokens';
import { apiErrorCopy } from '@/src/lib/api-error-copy';
import { isolate } from '@/src/lib/bidi';
import { listSavedRoles, unsaveRole } from '@/src/lib/discovery-client';
import { gridRows, type GridRow } from '@/src/lib/role-tile';
import { withTalentRoute } from '@/src/lib/route-guard';
import { safeBack } from '@/src/lib/safe-back';
import { segmentFromParam, type SavedSegment } from '@/src/lib/saved-search';
import {
  SAVED_UNDO_WINDOW_MS,
  appendPage,
  buildSavedEntries,
  withIds,
  withoutIds,
  withoutRoles,
  type PendingRemoval,
  type SavedEntry,
} from '@/src/lib/saved-roles';
import { SavedSearchesSegment } from '@/src/screens/saved/SavedSearchesSegment';
import { RoleTile, TileGridRow } from '@/src/screens/search/RoleTile';
import type { DiscoverRoleView } from '@/src/shared/dto/discovery';

// =============================================================================
// Saved roles — the roles a talent bookmarked, and their saved searches.
// -----------------------------------------------------------------------------
// Back and the title drawn in the page, then Roles / Searches; `?seg=searches`
// (the SAVED_SEARCH_MATCH notification, the "Open" toast after saving a
// search) lands on Searches (src/screens/saved/SavedSearchesSegment.tsx).
//
// Roles: pushed from the bookmark button in the Roles tab's header. Newest
// save first (the server's order), as tiles in two columns, then a "Closed"
// group: closed roles are labelled and grouped, never hidden, with one
// "Remove all" for them.
//
// Unsave is the tile's own bookmark (the same control as the Roles grid).
// The tile turns into an Undo line; the DELETE is sent when the undo window
// runs out or the screen loses focus (see src/lib/saved-roles.ts for why it
// is held back rather than reverted).
// =============================================================================

const PAGE_SIZE = 20;
const END_REACHED_THRESHOLD = 0.4;

type Load =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; items: DiscoverRoleView[]; nextCursor: string | null };

function SavedScreen() {
  const { t, i18n } = useTranslation();
  const lang: 'en' | 'ar' = i18n.language === 'en' ? 'en' : 'ar';
  const theme = useTheme(lang);
  const router = useRouter();
  const toast = useToast();
  const { seg: segParam } = useLocalSearchParams<{ seg?: string }>();

  // The param wins whenever it changes (a notification tap while Saved is
  // open); the control owns the segment otherwise. Adjusted during render on
  // the param's edge, not in an effect.
  const [segment, setSegment] = useState<SavedSegment>(() => segmentFromParam(segParam));
  const [lastSegParam, setLastSegParam] = useState(segParam);
  if (segParam !== lastSegParam) {
    setLastSegParam(segParam);
    if (segParam) setSegment(segmentFromParam(segParam));
  }

  const [load, setLoad] = useState<Load>({ status: 'loading' });
  const [pending, setPending] = useState<PendingRemoval[]>([]);
  /** Roles whose DELETE is in flight: hidden, so they can't flicker back or be tapped again. */
  const [committing, setCommitting] = useState<ReadonlySet<string>>(() => new Set());
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const loadingMoreRef = useRef(false);
  const timersRef = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  const pendingRef = useRef<PendingRemoval[]>([]);
  /** Every DELETE batch sent so far, chained; a reload waits for all of them so removed roles stay gone. */
  const inflightRef = useRef<Promise<unknown>>(Promise.resolve());
  const keySeq = useRef(0);

  useEffect(() => {
    pendingRef.current = pending;
  }, [pending]);

  const refresh = useCallback(async () => {
    await inflightRef.current;
    try {
      const result = await listSavedRoles({ limit: PAGE_SIZE });
      setLoad({ status: 'ready', items: result.items, nextCursor: result.nextCursor });
    } catch (err) {
      setLoad((prev) =>
        prev.status === 'ready'
          ? prev
          : { status: 'error', message: apiErrorCopy(err, t, { fallbackKey: 'search.saved.error' }) },
      );
    }
  }, [t]);

  /**
   * Send the DELETEs for one removal. The roles stay hidden while in flight;
   * successes leave the list, failures come back with an error toast.
   */
  const commit = useCallback(
    (removal: PendingRemoval) => {
      const timer = timersRef.current.get(removal.key);
      if (timer) clearTimeout(timer);
      timersRef.current.delete(removal.key);
      setPending((prev) => prev.filter((p) => p.key !== removal.key));
      setCommitting((prev) => withIds(prev, removal.ids));

      const request = Promise.allSettled(removal.ids.map((roleId) => unsaveRole(roleId))).then(
        (results) => {
          const removed = removal.ids.filter((_, i) => results[i].status === 'fulfilled');
          setLoad((prev) =>
            prev.status === 'ready' ? { ...prev, items: withoutRoles(prev.items, removed) } : prev,
          );
          // Same tick as the list update, so a removed role never shows in between.
          setCommitting((prev) => withoutIds(prev, removal.ids));
          const failure = results.find((r): r is PromiseRejectedResult => r.status === 'rejected');
          if (failure) {
            toast.showError(apiErrorCopy(failure.reason, t, { fallbackKey: 'search.saved.error' }));
          }
        },
      );
      inflightRef.current = Promise.allSettled([inflightRef.current, request]);
    },
    [t, toast],
  );

  const remove = useCallback(
    (ids: readonly string[]) => {
      if (ids.length === 0) return;
      keySeq.current += 1;
      const removal: PendingRemoval = { key: `removal-${keySeq.current}`, ids };
      setPending((prev) => [...prev, removal]);
      timersRef.current.set(
        removal.key,
        setTimeout(() => commit(removal), SAVED_UNDO_WINDOW_MS),
      );
    },
    [commit],
  );

  const undo = useCallback((removal: PendingRemoval) => {
    const timer = timersRef.current.get(removal.key);
    if (timer) clearTimeout(timer);
    timersRef.current.delete(removal.key);
    setPending((prev) => prev.filter((p) => p.key !== removal.key));
  }, []);

  // Load on focus; leaving the screen sends every removal still waiting.
  useFocusEffect(
    useCallback(() => {
      void refresh();
      return () => {
        pendingRef.current.forEach(commit);
      };
    }, [refresh, commit]),
  );

  const onRefresh = async () => {
    setRefreshing(true);
    await refresh();
    setRefreshing(false);
  };

  const loadMore = useCallback(async () => {
    if (load.status !== 'ready' || !load.nextCursor || loadingMoreRef.current) return;
    loadingMoreRef.current = true;
    setLoadingMore(true);
    const cursor = load.nextCursor;
    try {
      const result = await listSavedRoles({ limit: PAGE_SIZE, cursor });
      setLoad((prev) =>
        prev.status !== 'ready' || prev.nextCursor !== cursor
          ? prev
          : { status: 'ready', items: appendPage(prev.items, result.items), nextCursor: result.nextCursor },
      );
    } catch {
      // Silent: pull to refresh recovers.
    } finally {
      loadingMoreRef.current = false;
      setLoadingMore(false);
    }
  }, [load]);

  const entries = useMemo(
    () => (load.status === 'ready' ? buildSavedEntries(load.items, pending, committing) : []),
    [load, pending, committing],
  );

  const openRole = useCallback(
    (role: DiscoverRoleView) =>
      router.push({
        pathname: '/roles/[id]',
        params: { id: role.id, projectId: role.project.id },
      } as never),
    [router],
  );

  const rows = useMemo(() => gridRows(entries, (entry) => entry.kind === 'role'), [entries]);

  const renderRow = useCallback(
    ({ item }: ListRenderItemInfo<GridRow<SavedEntry>>) => {
      if (item.kind === 'pair') {
        return (
          <TileGridRow>
            {item.items.map((entry) =>
              entry.kind === 'role' ? (
                <RoleTile
                  key={entry.role.id}
                  role={entry.role}
                  lang={lang}
                  onPress={() => openRole(entry.role)}
                  onToggleSave={(role) => remove([role.id])}
                />
              ) : null,
            )}
          </TileGridRow>
        );
      }
      const entry = item.item;
      if (entry.kind === 'closedHeader') {
        return (
          <View style={styles.closedHeader}>
            <Text variant="title3" accessibilityRole="header" style={{ flex: 1 }}>
              {t('savedRoles.closedHeader')}
            </Text>
            {entry.removableIds.length > 0 ? (
              <Button
                label={t('savedRoles.removeClosed')}
                variant="ghost"
                size="sm"
                onPress={() => remove(entry.removableIds)}
              />
            ) : null}
          </View>
        );
      }
      if (entry.kind !== 'undo') return null;
      return (
        <View style={styles.undoRow}>
          <Text variant="callout" tone="secondary" style={{ flex: 1 }} accessibilityLiveRegion="polite">
            {entry.title
              ? t('savedRoles.removedOne', { title: isolate(entry.title) })
              : t('savedRoles.removedMany', { count: entry.removal.ids.length })}
          </Text>
          <Button label={t('savedRoles.undo')} variant="ghost" size="sm" onPress={() => undo(entry.removal)} />
        </View>
      );
    },
    [lang, openRole, remove, t, undo],
  );

  const goBack = () => safeBack(router, '/(tabs)/explore');
  const header = <ScreenHeader title={t('savedRoles.title')} onBack={goBack} />;

  const segmentControl = (
    <Segment<SavedSegment>
      value={segment}
      onChange={setSegment}
      fullWidth
      options={[
        { value: 'roles', label: t('savedSearches.segRoles') },
        { value: 'searches', label: t('savedSearches.segSearches') },
      ]}
    />
  );

  if (segment === 'searches') {
    return (
      <ScreenShell>
        <View style={styles.headerOnly}>{header}</View>
        <SavedSearchesSegment segmentControl={segmentControl} />
      </ScreenShell>
    );
  }

  if (load.status !== 'ready') {
    return (
      <ScreenShell>
        <View style={styles.headerOnly}>
          {header}
          {segmentControl}
        </View>
        <View style={styles.center} accessibilityLiveRegion="polite">
          {load.status === 'loading' ? (
            <ActivityIndicator color={theme.text.secondary} accessibilityLabel={t('common.loading')} />
          ) : (
            <Stack gap={4} style={{ alignItems: 'center' }}>
              <Text variant="callout" tone="secondary" align="center">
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
          )}
        </View>
      </ScreenShell>
    );
  }

  return (
    <ScreenShell>
      <FlatList
        data={rows}
        keyExtractor={rowKey}
        renderItem={renderRow}
        contentContainerStyle={styles.content}
        ItemSeparatorComponent={RowGap}
        ListHeaderComponent={
          <View style={styles.listHeader}>
            {header}
            {segmentControl}
          </View>
        }
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={theme.text.secondary} />
        }
        onEndReached={() => void loadMore()}
        onEndReachedThreshold={END_REACHED_THRESHOLD}
        ListEmptyComponent={
          // No box: the one thing to do here is go and find a role.
          <View style={styles.empty}>
            <Stack gap={3} style={{ alignItems: 'center' }}>
              <StateIllustration kind="next-scene" />
              <Text variant="title3" align="center">
                {t('search.emptyDrafts')}
              </Text>
              <Text variant="callout" tone="secondary" align="center">
                {t('search.emptyDraftsHint')}
              </Text>
              <Button
                label={t('savedRoles.browse')}
                variant="secondary"
                size="md"
                onPress={() => router.navigate('/(tabs)/explore' as never)}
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
    </ScreenShell>
  );
}

function entryKey(entry: SavedEntry): string {
  if (entry.kind === 'role') return entry.role.id;
  if (entry.kind === 'undo') return entry.removal.key;
  return 'closed-header';
}

function rowKey(row: GridRow<SavedEntry>): string {
  return row.kind === 'pair' ? entryKey(row.items[0]) : entryKey(row.item);
}

function RowGap() {
  return <View style={{ height: space[3] }} />;
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: space[6] },
  headerOnly: { paddingHorizontal: space[4], paddingTop: space[2], gap: space[4] },
  listHeader: { gap: space[4], marginBottom: space[2] },
  content: { paddingHorizontal: space[4], paddingTop: space[2], paddingBottom: space[16] },
  empty: { paddingVertical: space[8], paddingHorizontal: space[4] },
  closedHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
    marginTop: space[5],
  },
  undoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
    minHeight: MIN_TOUCH_TARGET,
    paddingStart: space[4],
  },
});

export default withTalentRoute(SavedScreen);
