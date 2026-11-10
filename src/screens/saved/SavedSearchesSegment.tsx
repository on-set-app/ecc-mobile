import { useFocusEffect, useRouter } from 'expo-router';
import { type ReactNode, useCallback, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { RefreshControl, ScrollView, View } from 'react-native';

import { IconSymbol } from '@/components/ui/icon-symbol';
import {
  Button,
  ListGroup,
  ListRow,
  Stack,
  Tag,
  Text,
  useConfirmSheet,
  useToast,
} from '@/src/design/components';
import { MoreIcon } from '@/src/design/icons/MoreIcon';
import { useTheme } from '@/src/design/theme';
import { space } from '@/src/design/tokens';
import { apiErrorCopy } from '@/src/lib/api-error-copy';
import {
  encodeFiltersParam,
  frequencyRowKey,
  newMatchCount,
  withSearchReplaced,
  withSearchRestored,
  withoutSearch,
} from '@/src/lib/saved-search';
import {
  deleteSavedSearch,
  listSavedSearches,
  markSavedSearchSeen,
} from '@/src/lib/saved-search-client';
import { appDeferredCommits, UNDO_COMMIT_DELAY_MS } from '@/src/lib/deferred-commit';
import { LoadStateView } from '@/src/screens/privacy/LoadStateView';
import { BarGlyphButton } from '@/src/screens/projects/BarGlyphButton';
import type { SavedSearchView } from '@/src/shared/dto/saved-search';

// =============================================================================
// T-04 Searches segment — the talent's saved searches.
// -----------------------------------------------------------------------------
// Newest first (the server's order), refetched on focus so a search saved or
// edited in T-05 is there on return. Each row: search glyph, name, how it
// alerts, a "3 new" count when there is one, and a "…" menu (Edit alert /
// Delete search). Tapping a row opens the Roles feed with the search's exact
// filters and clears its count (/seen).
//
// Delete from the menu is the deferred-commit pattern: the row goes at once,
// the toast offers Undo, the DELETE is sent when the window closes (or the
// screen goes away). A failed DELETE puts the row back with an error toast.
// =============================================================================

const GLYPH_SIZE = 20;
const MORE_SIZE = 20;

type Load =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; items: SavedSearchView[] };

interface Props {
  /** The Roles / Searches control, drawn at the top of whatever this shows. */
  segmentControl: ReactNode;
}


const savedSearchUndoKey = (id: string): string => `saved-search-${id}`;

export function SavedSearchesSegment({ segmentControl }: Props) {
  const { t } = useTranslation();
  const theme = useTheme();
  const router = useRouter();
  const toast = useToast();
  const confirmSheet = useConfirmSheet();

  const [load, setLoad] = useState<Load>({ status: 'loading' });
  const [refreshing, setRefreshing] = useState(false);
  const hasLoadedRef = useRef(false);
  /** Searches whose DELETE is pending or in flight: a refetch must not bring them back. */
  const hiddenRef = useRef(new Set<string>());

  const refresh = useCallback(async () => {
    try {
      const result = await listSavedSearches();
      const items = result.items.filter(
        (s) => !hiddenRef.current.has(s.id) && !appDeferredCommits.isPending(savedSearchUndoKey(s.id)),
      );
      setLoad({ status: 'ready', items });
      hasLoadedRef.current = true;
    } catch (err) {
      if (!hasLoadedRef.current) {
        setLoad({ status: 'error', message: apiErrorCopy(err, t, { fallbackKey: 'savedSearches.errors.load' }) });
      }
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

  const restore = useCallback((search: SavedSearchView, index: number) => {
    hiddenRef.current.delete(search.id);
    setLoad((prev) =>
      prev.status === 'ready' ? { status: 'ready', items: withSearchRestored(prev.items, search, index) } : prev,
    );
  }, []);

  const removeWithUndo = useCallback(
    (search: SavedSearchView) => {
      if (load.status !== 'ready') return;
      const index = load.items.findIndex((s) => s.id === search.id);
      const key = savedSearchUndoKey(search.id);
      hiddenRef.current.add(search.id);
      setLoad({ status: 'ready', items: withoutSearch(load.items, search.id) });
      appDeferredCommits.schedule(
        key,
        () => {
          deleteSavedSearch(search.id)
            .then(() => hiddenRef.current.delete(search.id))
            .catch((err: unknown) => {
              restore(search, index);
              toast.showError(apiErrorCopy(err, t, { fallbackKey: 'savedSearches.errors.delete' }));
            });
        },
        UNDO_COMMIT_DELAY_MS,
      );
      toast.showSuccess(t('savedSearches.deleted'), {
        action: {
          label: t('common.undo'),
          onPress: () => {
            if (appDeferredCommits.cancel(key)) restore(search, index);
          },
        },
      });
    },
    [load, restore, t, toast],
  );

  const openMenu = (search: SavedSearchView) => {
    confirmSheet.show({
      presentation: 'menu',
      title: search.name,
      cancelLabel: t('common.cancel'),
      actions: [
        {
          label: t('savedSearches.menuEdit'),
          onPress: () =>
            router.push({ pathname: '/saved-searches/edit', params: { id: search.id } } as never),
        },
        {
          label: t('savedSearches.menuDelete'),
          variant: 'destructive',
          onPress: () => removeWithUndo(search),
        },
      ],
    });
  };

  const openSearch = (search: SavedSearchView) => {
    if (newMatchCount(search) > 0) {
      // Optimistic: the badge clears now; a failed /seen only means it shows
      // again on the next load.
      setLoad((prev) =>
        prev.status === 'ready'
          ? { status: 'ready', items: withSearchReplaced(prev.items, { ...search, newMatchCount: 0 }) }
          : prev,
      );
      void markSavedSearchSeen(search.id).catch(() => undefined);
    }
    router.navigate({
      pathname: '/(tabs)/explore',
      params: { savedFilters: encodeFiltersParam(search.filters), savedName: search.name },
    } as never);
  };

  if (load.status !== 'ready') {
    return (
      <View style={{ flex: 1 }}>
        <View style={{ paddingHorizontal: space[4], paddingTop: space[4] }}>{segmentControl}</View>
        <LoadStateView
          errorMessage={load.status === 'error' ? load.message : null}
          onRetry={() => {
            setLoad({ status: 'loading' });
            void refresh();
          }}
        />
      </View>
    );
  }

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={{
        paddingHorizontal: space[4],
        paddingTop: space[4],
        paddingBottom: space[16],
        gap: space[5],
      }}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={() => void onRefresh()} tintColor={theme.text.secondary} />
      }
    >
      {segmentControl}
      {load.items.length === 0 ? (
        // No box: the one thing to do is go and search.
        <View style={{ paddingVertical: space[8], paddingHorizontal: space[4] }}>
          <Stack gap={3} style={{ alignItems: 'center' }}>
            <Text variant="title3" align="center">
              {t('savedSearches.emptyTitle')}
            </Text>
            <Text variant="callout" tone="secondary" align="center">
              {t('savedSearches.emptyBody')}
            </Text>
            <Button
              label={t('savedSearches.emptyAction')}
              variant="secondary"
              size="md"
              onPress={() => router.navigate('/(tabs)/explore' as never)}
            />
          </Stack>
        </View>
      ) : (
        <ListGroup footer={t('savedSearches.footnote')}>
          {load.items.map((search) => {
            const count = newMatchCount(search);
            return (
              <ListRow
                key={search.id}
                title={search.name}
                subtitle={t(frequencyRowKey(search.frequency))}
                leading={<IconSymbol name="magnifyingglass" size={GLYPH_SIZE} color={theme.text.secondary} />}
                trailing={
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[1] }}>
                    {count > 0 ? (
                      <Tag label={t('savedSearches.newCount', { count })} tone="accent" size="sm" />
                    ) : null}
                    <BarGlyphButton accessibilityLabel={t('savedSearches.optionsA11y')} onPress={() => openMenu(search)}>
                      <MoreIcon size={MORE_SIZE} color={theme.text.primary} />
                    </BarGlyphButton>
                  </View>
                }
                chevron={false}
                onPress={() => openSearch(search)}
                accessibilityLabel={
                  count > 0
                    ? `${search.name}, ${t(frequencyRowKey(search.frequency))}, ${t('savedSearches.newCount', { count })}`
                    : `${search.name}, ${t(frequencyRowKey(search.frequency))}`
                }
              />
            );
          })}
        </ListGroup>
      )}
    </ScrollView>
  );
}
