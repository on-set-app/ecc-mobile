import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, RefreshControl, ScrollView, View } from 'react-native';

import { Button, ListGroup, NativeHeader, Stack, Text } from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { space } from '@/src/design/tokens';
import { ApiError } from '@/src/lib/api';
import { apiErrorCopy } from '@/src/lib/api-error-copy';
import { listTalentCredits } from '@/src/lib/profile-client';
import { isRetryableProfileLoad, profileLoadErrorKind } from '@/src/lib/profile-load-error';
import { safeBack } from '@/src/lib/safe-back';
import { VERIFY_PRODUCER_ROUTE } from '@/src/lib/verification-routes';
import { withAuthRoute } from '@/src/lib/route-guard';
import { CreditRow } from '@/src/screens/CreditsPanel';
import type { CreditView } from '@/src/shared/dto/credits';

// =============================================================================
// Talent credits drilldown (P-09) — paginated full work history.
// -----------------------------------------------------------------------------
// Reached from CreditsPanel's "Show all N" when the embedded panel cap (5) is
// exceeded. Cursor-based pagination via the public credits endpoint. Native
// header titled "Credits"; one inset list of the same rows the panel uses.
// =============================================================================

type Load =
  | { status: 'loading' }
  | { status: 'error'; message: string; notVerified: boolean; retryable: boolean }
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
        // The producer gates (not verified, search lock) read "verify to
        // view" with the way there, as on the profile itself.
        const notVerified =
          err instanceof ApiError && profileLoadErrorKind(err) === 'notVerified';
        const message = notVerified
          ? t('profile.errors.talentLoad.notVerified')
          : apiErrorCopy(err, t, { fallbackKey: 'profile.errors.loadCredits' });
        setLoad({ status: 'error', message, notVerified, retryable: isRetryableProfileLoad(err) });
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

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <NativeHeader title={t('profile.credits.title')} />
      {load.status === 'loading' ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <ActivityIndicator color={theme.text.secondary} />
        </View>
      ) : load.status === 'error' ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: space[4] }}>
          <Stack gap={4} style={{ alignItems: 'center' }}>
            <Text variant="callout" tone="secondary" align="center">
              {load.message}
            </Text>
            {load.notVerified ? (
              <Button
                label={t('projects.verifyBanner.cta')}
                variant="primary"
                size="md"
                onPress={() => router.push(VERIFY_PRODUCER_ROUTE as never)}
              />
            ) : null}
            {load.retryable ? (
              <Button label={t('common.retry')} variant="primary" size="md" onPress={onRetry} />
            ) : null}
            <Button
              label={t('common.back')}
              variant="secondary"
              size="md"
              onPress={() => safeBack(router, '/(tabs)/explore')}
            />
          </Stack>
        </View>
      ) : (
        <ScrollView
          contentInsetAdjustmentBehavior="automatic"
          contentContainerStyle={{
            paddingHorizontal: space[4],
            paddingTop: space[4],
            paddingBottom: space[16],
          }}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={theme.text.secondary} />
          }
          onScroll={({ nativeEvent }) => {
            const { layoutMeasurement, contentOffset, contentSize } = nativeEvent;
            const distanceFromBottom =
              contentSize.height - (layoutMeasurement.height + contentOffset.y);
            if (distanceFromBottom < 200) void loadMore();
          }}
          scrollEventThrottle={400}
        >
          {load.items.length === 0 ? (
            <Text variant="callout" tone="secondary" align="center" style={{ paddingTop: space[8] }}>
              {t('profile.credits.empty')}
            </Text>
          ) : (
            <View style={{ gap: space[4] }}>
              <ListGroup>
                {load.items.map((credit) => (
                  <CreditRow key={credit.bookingId} credit={credit} />
                ))}
              </ListGroup>
              {loadingMore ? <ActivityIndicator color={theme.text.secondary} /> : null}
            </View>
          )}
        </ScrollView>
      )}
    </View>
  );
}

export default withAuthRoute(TalentCreditsScreen);
