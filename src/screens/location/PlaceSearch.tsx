import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';

import { ListGroup, ListRow, Text } from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { space } from '@/src/design/tokens';
import type { MapRegion } from '@/src/lib/geo-egypt';
import {
  PLACE_SEARCH_DEBOUNCE_MS,
  isSearchablePlaceQuery,
  normalizePlaceQuery,
  type PlaceResult,
} from '@/src/lib/place-search';
import { PlaceSearchPermissionError, searchPlaces } from '@/src/lib/place-search-client';

// =============================================================================
// Map search for the location picker (production round 2, decision 8).
// -----------------------------------------------------------------------------
// usePlaceSearch owns the query, the debounce (PLACE_SEARCH_DEBOUNCE_MS after
// the last keystroke, from PLACE_SEARCH_MIN_CHARS), and the request order: a
// newer keystroke invalidates any answer still in flight, and nothing is set
// after the picker closes. PlaceSearchResults is the list under the search
// bar: results as name + area rows, or one quiet line for searching / no
// results / failure. While a new search runs the previous results stay up,
// so the list does not flash on every letter.
// =============================================================================

/** The panel never covers more than this share of the screen (keyboard-up room). */
const RESULTS_MAX_HEIGHT_RATIO = 0.38;

export type PlaceSearchStatus = 'idle' | 'loading' | 'done' | 'failed' | 'permission';

export interface PlaceSearchState {
  query: string;
  status: PlaceSearchStatus;
  results: readonly PlaceResult[];
  /** The results panel is showing. */
  open: boolean;
  onChangeQuery: (text: string) => void;
  /** Keyboard "Search": skip the debounce. */
  submit: () => void;
  /** Field focused again: bring back what was there. */
  reopen: () => void;
  /** Map touched or a result picked. `label` replaces the query text. */
  close: (label?: string) => void;
}

export function usePlaceSearch(getRegion: () => MapRegion | null): PlaceSearchState {
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState<PlaceSearchStatus>('idle');
  const [results, setResults] = useState<readonly PlaceResult[]>([]);
  const [open, setOpen] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const seqRef = useRef(0);
  const activeRef = useRef(true);

  useEffect(() => {
    activeRef.current = true;
    return () => {
      activeRef.current = false;
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  /** Drops the pending debounce and any answer still on its way. */
  const invalidate = () => {
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = null;
    seqRef.current += 1;
  };

  const run = async (text: string) => {
    invalidate();
    const seq = seqRef.current;
    setStatus('loading');
    setOpen(true);
    try {
      const found = await searchPlaces(text, getRegion());
      if (!activeRef.current || seq !== seqRef.current) return;
      setResults(found);
      setStatus('done');
    } catch (err) {
      if (!activeRef.current || seq !== seqRef.current) return;
      setResults([]);
      setStatus(err instanceof PlaceSearchPermissionError ? 'permission' : 'failed');
    }
  };

  const onChangeQuery = (text: string) => {
    setQuery(text);
    invalidate();
    if (!isSearchablePlaceQuery(text)) {
      setStatus('idle');
      setResults([]);
      setOpen(false);
      return;
    }
    setStatus('loading');
    setOpen(true);
    const normalized = normalizePlaceQuery(text);
    timerRef.current = setTimeout(() => {
      timerRef.current = null;
      void run(normalized);
    }, PLACE_SEARCH_DEBOUNCE_MS);
  };

  const submit = () => {
    if (isSearchablePlaceQuery(query)) void run(normalizePlaceQuery(query));
  };

  const reopen = () => {
    if (isSearchablePlaceQuery(query) && status !== 'idle') setOpen(true);
  };

  const close = (label?: string) => {
    setOpen(false);
    if (label !== undefined) {
      // A pick ends the search: nothing pending may reopen the panel.
      invalidate();
      setQuery(label);
      if (status === 'loading') setStatus('done');
    }
  };

  return { query, status, results, open, onChangeQuery, submit, reopen, close };
}

interface PlaceSearchResultsProps {
  search: PlaceSearchState;
  onPick: (place: PlaceResult) => void;
}

/** The panel under the search bar, over the top of the map. */
export function PlaceSearchResults({ search, onPick }: PlaceSearchResultsProps) {
  const { t } = useTranslation();
  const theme = useTheme();
  const { height } = useWindowDimensions();
  if (!search.open) return null;

  const { status, results } = search;
  const query = normalizePlaceQuery(search.query);
  const line =
    status === 'failed'
      ? t('location.searchFailed')
      : status === 'permission'
        ? t('location.searchNeedsPermission')
        : status === 'done' && results.length === 0
          ? t('location.searchEmpty', { query })
          : null;
  const showSpinner = status === 'loading' && results.length === 0;

  return (
    <View
      style={[
        styles.panel,
        {
          maxHeight: height * RESULTS_MAX_HEIGHT_RATIO,
          backgroundColor: theme.bg,
          borderBottomColor: theme.border,
        },
      ]}
    >
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ padding: space[4], paddingTop: space[2] }}
      >
        {showSpinner ? (
          <View style={styles.statusRow} accessibilityLiveRegion="polite">
            <ActivityIndicator color={theme.text.secondary} />
            <Text variant="footnote" tone="secondary">
              {t('location.searching')}
            </Text>
          </View>
        ) : line ? (
          // Quiet on purpose: the map under it still works by hand.
          <Text variant="footnote" tone="secondary" accessibilityLiveRegion="polite">
            {line}
          </Text>
        ) : results.length > 0 ? (
          <ListGroup>
            {results.map((place) => (
              <ListRow
                key={`${place.name}|${place.lat}|${place.lng}`}
                title={place.name}
                subtitle={place.subtitle || undefined}
                chevron={false}
                onPress={() => onPick(place)}
                accessibilityHint={t('location.searchResultHint')}
              />
            ))}
          </ListGroup>
        ) : null}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  panel: {
    position: 'absolute',
    top: 0,
    start: 0,
    end: 0,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
});
