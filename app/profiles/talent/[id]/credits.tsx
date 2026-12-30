import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, RefreshControl, ScrollView, View } from 'react-native';

import { EmptyState, ListGroup, NativeHeader, ScreenShell, useScrollUnderNavBar } from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { space } from '@/src/design/tokens';
import { ApiError } from '@/src/lib/api';
import { apiErrorCopy } from '@/src/lib/api-error-copy';
import { listTalentCredits } from '@/src/lib/profile-client';
import {
  isRetryableProfileLoad,
  profileLoadErrorKind,
  profileLoadErrorView,
  type ProfileLoadError,
} from '@/src/lib/profile-load-error';
import { withAuthRoute } from '@/src/lib/route-guard';
import { safeBack } from '@/src/lib/safe-back';
import { CreditRow } from '@/src/screens/CreditRow';
import type { CreditView } from '@/src/shared/dto/credits';

// =============================================================================
// Talent credits drilldown (P-09) — paginated full work history.
// -----------------------------------------------------------------------------
// Reached from CreditsPanel's "Show all N" when the embedded panel cap (5) is
// exceeded. Cursor-based pagination via the public credits endpoint. Back
// and the compact title "Credits" in the native bar, then one card of the
// same rows the panel uses; empty or failed reads are one EmptyState card.
// =============================================================================

type Load =
  | { status: 'loading' }
  | { status: 'error'; kind: ProfileLoadError; message: string; retryable: boolean }
  | { status: 'ready'; items: CreditView[]; nextCursor: string | null };

const PAGE_SIZE = 20;

function TalentCreditsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t, i18n } = useTranslation();
  const lang: 'en' | 'ar' = i18n.language === 'en' ? 'en' : 'ar';
  const theme = useTheme(lang);
  const router = useRouter();
  const [load, setLoad] = useState<Load>({ status: 'loading' });
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const hasLoadedRef = useRef(false);
  // Synchronous in-flight guard for pagination — useState read in onScroll
  // is subject to stale closures, so we keep the lock in a ref. Cleared on
  // refresh so a successful refresh discards any in-flight pagination.
  const loadingMoreRef = useRef(false);

  const refresh = useCallback(async () => {
    if (!id) return;
    try {
      const result = await listTalentCredits(id, { limit: PAGE_SIZE });
      setLoad({ status: 'ready', items: result.items, nextCursor: result.nextCursor });
      hasLoadedRef.current = true;
    } catch (err) {
      if (!hasLoadedRef.current) {
        // /credits answers with the same codes as the profile (ecc-backend
        // #33), so it reads the same: verify, publish, unavailable, missing.
        setLoad({
          status: 'error',
          kind: err instanceof ApiError ? profileLoadErrorKind(err) : 'generic',
          message: apiErrorCopy(err, t, { fallbackKey: 'profile.errors.loadCredits' }),
          retryable: isRetryableProfileLoad(err),
        });
      }
    }
  }, [id, t]);

  const onRetry = () => {
    setLoad({ status: 'loading' });
    void refresh();
  };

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
    if (!id || load.status !== 'ready' || !load.nextCursor) return;
    if (loadingMoreRef.current) return;
    loadingMoreRef.current = true;
    setLoadingMore(true);
    const cursor = load.nextCursor;
    try {
      const result = await listTalentCredits(id, { cursor, limit: PAGE_SIZE });
      // Functional update + status guard means a refresh that won the race
      // resets to a fresh list, and this stale page is discarded rather than
      // overwriting the refreshed data.
      setLoad((prev) => {
        if (prev.status !== 'ready') return prev;
        // If refresh changed the cursor, our page is for the wrong slice —
        // drop it. The next near-bottom scroll will re-paginate from there.
        if (prev.nextCursor !== cursor) return prev;
        return {
          status: 'ready',
          items: [...prev.items, ...result.items],
          nextCursor: result.nextCursor,
        };
      });
    } catch {
      // Silent fail for pagination — the existing list stays visible.
      // Pull-to-refresh recovers cleanly on next focus.
    } finally {
      loadingMoreRef.current = false;
      setLoadingMore(false);
    }
  }, [id, load]);

  const goBack = () => safeBack(router, '/(tabs)/explore');
  // A failed read says why in one card, with the one way on: the fix it
  // names (verify, publish), else Try again, else Back.
  const errorView = load.status === 'error' ? profileLoadErrorView(load.kind) : null;

  const underNavBar = useScrollUnderNavBar();
  return (
    <ScreenShell underNavBar>
      <ScrollView
        {...underNavBar}
        contentContainerStyle={{
          paddingHorizontal: space[4],
          paddingTop: space[2],
          paddingBottom: space[16],
          gap: space[6],
        }}
        refreshControl={
          load.status === 'ready' ? (
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={theme.text.secondary} />
          ) : undefined
        }
        onScroll={({ nativeEvent }) => {
          const { layoutMeasurement, contentOffset, contentSize } = nativeEvent;
          const distanceFromBottom = contentSize.height - (layoutMeasurement.height + contentOffset.y);
          if (distanceFromBottom < 200) void loadMore();
        }}
        scrollEventThrottle={400}
      >
        <NativeHeader title={t('profile.credits.title')} backFallback="/(tabs)/explore" />
        {load.status === 'loading' ? (
          <View style={{ paddingVertical: space[8], alignItems: 'center' }}>
            <ActivityIndicator color={theme.text.secondary} accessibilityLabel={t('common.loading')} />
          </View>
        ) : load.status === 'error' && errorView ? (
          <EmptyState
            message={errorView.messageKey ? t(errorView.messageKey) : load.message}
            action={
              errorView.cta
                ? { label: t(errorView.cta.labelKey), onPress: () => router.push(errorView.cta!.route as never) }
                : load.retryable
                  ? { label: t('common.retry'), onPress: onRetry }
                  : { label: t('common.back'), onPress: goBack }
            }
          />
        ) : load.status === 'ready' && load.items.length === 0 ? (
          <EmptyState message={t('profile.credits.empty')} />
        ) : load.status === 'ready' ? (
          <View style={{ gap: space[4] }}>
            <ListGroup>
              {load.items.map((credit) => (
                <CreditRow key={credit.bookingId} credit={credit} />
              ))}
            </ListGroup>
            {loadingMore ? <ActivityIndicator color={theme.text.secondary} /> : null}
          </View>
        ) : null}
      </ScrollView>
    </ScreenShell>
  );
}

export default withAuthRoute(TalentCreditsScreen);
