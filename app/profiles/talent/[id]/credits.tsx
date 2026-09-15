import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  DrillInIcon,
  Stack,
  Surface,
  Tag,
  Text,
} from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { space } from '@/src/design/tokens';
import { ApiError } from '@/src/lib/api';
import { listTalentCredits } from '@/src/lib/profile-client';
import { withAuthRoute } from '@/src/lib/route-guard';
import { safeBack } from '@/src/lib/safe-back';
import type { CreditView } from '@/src/shared/dto/credits';
import { AR_INTL_LOCALE } from '@/src/lib/intl-locale';
import { isolate } from '@/src/lib/bidi';

// =============================================================================
// Talent credits drilldown — paginated full work history.
// -----------------------------------------------------------------------------
// Reached from CreditsPanel's "Show all N" link when the embedded panel cap
// (5) is exceeded. Cursor-based pagination via the public credits endpoint.
// =============================================================================

type Load =
  | { status: 'loading' }
  | { status: 'error'; message: string }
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
        const message =
          err instanceof ApiError
            ? err.message
            : t('profile.errors.loadCredits', {
                defaultValue: 'Could not load credits.',
              });
        setLoad({ status: 'error', message });
      }
    }
  }, [id, t]);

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
      <SafeAreaView style={{ flex: 1 }}>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          paddingHorizontal: space[5],
          paddingTop: space[2],
          paddingBottom: space[3],
        }}
      >
        <Pressable
          onPress={() => safeBack(router, '/(tabs)/explore')}
          hitSlop={12}
          accessibilityRole="button"
          accessibilityLabel={t('common.back')}
          style={{ flexDirection: 'row', alignItems: 'center', gap: space[1] }}
        >
          <DrillInIcon direction="back" size={20} tone="secondary" />
          <Text variant="label" tone="secondary">
            {t('common.back')}
          </Text>
        </Pressable>
      </View>

      {load.status === 'loading' ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <ActivityIndicator color={theme.accent} />
        </View>
      ) : load.status === 'error' ? (
        <View
          style={{
            flex: 1,
            alignItems: 'center',
            justifyContent: 'center',
            paddingHorizontal: space[5],
          }}
        >
          <Text variant="body" tone="secondary" align="center">
            {load.message}
          </Text>
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={{
            paddingHorizontal: space[5],
            paddingBottom: space[16],
          }}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              tintColor={theme.accent}
            />
          }
          onScroll={({ nativeEvent }) => {
            const { layoutMeasurement, contentOffset, contentSize } = nativeEvent;
            const distanceFromBottom =
              contentSize.height - (layoutMeasurement.height + contentOffset.y);
            if (distanceFromBottom < 200) void loadMore();
          }}
          scrollEventThrottle={400}
        >
          <Stack gap={4}>
            <Text variant="display" tone="primary">
              {t('profile.credits.title', { defaultValue: 'Credits' })}
            </Text>
            {load.items.length === 0 ? (
              <Surface padding={5} radiusKey="lg" variant="outlined">
                <Text variant="body" tone="primary" align="center">
                  {t('profile.credits.empty', {
                    defaultValue:
                      'No credits yet — first ON-SET booking will appear here.',
                  })}
                </Text>
              </Surface>
            ) : (
              <Stack gap={3}>
                {load.items.map((credit) => (
                  <CreditCard key={credit.bookingId} credit={credit} lang={lang} />
                ))}
                {loadingMore ? (
                  <View style={{ paddingVertical: space[4] }}>
                    <ActivityIndicator color={theme.accent} />
                  </View>
                ) : null}
              </Stack>
            )}
          </Stack>
        </ScrollView>
      )}
      </SafeAreaView>
    </View>
  );
}

// =============================================================================

function CreditCard({ credit, lang }: { credit: CreditView; lang: 'en' | 'ar' }) {
  const { t } = useTranslation();
  const router = useRouter();
  const meta = [
    credit.roleTitle,
    t(`projects.types.${credit.projectType}`, {
      defaultValue: credit.projectType,
    }),
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <Pressable
      onPress={() =>
        router.push({
          pathname: '/profiles/producer/[id]',
          params: { id: credit.producerId },
        } as never)
      }
      hitSlop={4}
      accessibilityRole="button"
      accessibilityLabel={t('profile.credits.viewProducer', {
        defaultValue: 'View {{company}}',
        company: isolate(credit.producerCompanyName),
      })}
    >
      <Surface padding={4} radiusKey="lg" variant="outlined">
        <Stack gap={2}>
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'baseline',
              justifyContent: 'space-between',
              gap: space[3],
            }}
          >
            <Text
              variant="caption"
              tone="primary"
              weight="600"
              numberOfLines={1}
              style={{ letterSpacing: 0.6, flex: 1 }}
            >
              {credit.projectTitle.toUpperCase()}
            </Text>
            <Text variant="caption" tone="tertiary" numberOfLines={1}>
              {formatMonthYear(credit.completedAt, lang)}
            </Text>
          </View>
          <Text variant="body" tone="secondary" numberOfLines={1}>
            {meta}
          </Text>
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: space[2],
              flexWrap: 'wrap',
            }}
          >
            <Text variant="caption" tone="secondary" numberOfLines={1}>
              {credit.producerCompanyName}
            </Text>
            {credit.producerVerified ? (
              <Tag
                label={t('explore.verified', { defaultValue: 'Verified' })}
                tone="success"
                size="sm"
              />
            ) : null}
          </View>
        </Stack>
      </Surface>
    </Pressable>
  );
}

// -----------------------------------------------------------------------------

function formatMonthYear(iso: string, lang: 'en' | 'ar'): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleDateString(lang === 'ar' ? AR_INTL_LOCALE : 'en-GB', {
    month: 'short',
    year: 'numeric',
  });
}

export default withAuthRoute(TalentCreditsScreen);
