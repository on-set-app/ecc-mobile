import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, RefreshControl, ScrollView, View } from 'react-native';

import { Button, ScreenHeader, ScreenShell, Segment } from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { space } from '@/src/design/tokens';
import { apiErrorCopy } from '@/src/lib/api-error-copy';
import { listOwnApplications } from '@/src/lib/application-client';
import { useBookingDataChanged } from '@/src/lib/booking-data-events';
import {
  applicationGroups,
  MY_APPLICATIONS_SEGMENTS,
  type MyApplicationsSegment,
} from '@/src/lib/my-applications';
import { TipPlacements } from '@/src/lib/notification-tip';
import { withTalentRoute } from '@/src/lib/route-guard';
import { safeBack } from '@/src/lib/safe-back';
import { rememberApplications } from '@/src/screens/my-application/application-cache';
import { ApplicationRows, EmptyMessage } from '@/src/screens/my-application/rows';
import { NotificationsOffTip } from '@/src/screens/notifications/NotificationsOffTip';
import type { ApplicationView } from '@/src/shared/dto/application';

// =============================================================================
// My applications — the talent's casting pipeline, one step in from Roles
// (and from Today's My applications row); the old /(tabs)/applications tab
// route redirects here. Back, the title, then All / Submitted / Offers
// (src/lib/my-applications.ts) over one card of rows: role, "project ·
// when", the status trailing. All splits In progress from Closed.
//
// Tap an application → its timeline (app/my-applications/[id]), which links
// on to the role, the offer or the booking. Invitations to apply are their
// own screen (app/invitations.tsx); a stored link to the old Invitations
// segment (?segment=invitations) is sent there.
// =============================================================================

const PAGE_SIZE = 20;
const INVITATIONS_PARAM = 'invitations';

type Load =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; items: ApplicationView[]; nextCursor: string | null };

function MyApplicationsScreen() {
  const { t, i18n } = useTranslation();
  const lang: 'en' | 'ar' = i18n.language === 'en' ? 'en' : 'ar';
  const theme = useTheme(lang);
  const router = useRouter();

  const { segment: segmentParam } = useLocalSearchParams<{ segment?: string }>();
  useEffect(() => {
    if (segmentParam === INVITATIONS_PARAM) router.replace('/invitations' as never);
  }, [router, segmentParam]);

  const [segment, setSegment] = useState<MyApplicationsSegment>(MY_APPLICATIONS_SEGMENTS.ALL);
  const [load, setLoad] = useState<Load>({ status: 'loading' });
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const hasLoadedRef = useRef(false);
  // Synchronous in-flight guard: state read in a press handler can be stale.
  const loadingMoreRef = useRef(false);

  const refresh = useCallback(async () => {
    try {
      const result = await listOwnApplications({ limit: PAGE_SIZE });
      setLoad({ status: 'ready', items: result.items, nextCursor: result.nextCursor });
      hasLoadedRef.current = true;
    } catch (err) {
      if (!hasLoadedRef.current) {
        setLoad({ status: 'error', message: apiErrorCopy(err, t, { fallbackKey: 'applications.errors.load' }) });
      }
    }
  }, [t]);

  useFocusEffect(
    useCallback(() => {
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

  const loadMore = useCallback(async () => {
    if (load.status !== 'ready' || !load.nextCursor || loadingMoreRef.current) return;
    loadingMoreRef.current = true;
    setLoadingMore(true);
    const cursor = load.nextCursor;
    try {
      const result = await listOwnApplications({ cursor, limit: PAGE_SIZE });
      setLoad((prev) => {
        // Drop the page if a refresh replaced the list while in flight.
        if (prev.status !== 'ready' || prev.nextCursor !== cursor) return prev;
        // Append + dedupe by id: a row shifting pages must not show twice.
        const seen = new Set(prev.items.map((item) => item.id));
        return {
          status: 'ready',
          items: [...prev.items, ...result.items.filter((item) => !seen.has(item.id))],
          nextCursor: result.nextCursor,
        };
      });
    } catch {
      // Silent: the button stays, and pull to refresh recovers.
    } finally {
      loadingMoreRef.current = false;
      setLoadingMore(false);
    }
  }, [load]);

  const openApplication = useCallback(
    (app: ApplicationView) => {
      // The row is remembered so the timeline paints at once.
      rememberApplications([app]);
      router.push({ pathname: '/my-applications/[id]', params: { id: app.id } });
    },
    [router],
  );

  const groups = load.status === 'ready' ? applicationGroups(load.items, segment) : [];
  const groupTitle = (key: 'active' | 'closed') =>
    key === 'active' ? t('applications.sectionInProgress') : t('applications.sectionClosed');

  return (
    <ScreenShell>
      <ScrollView
        contentContainerStyle={{
          paddingHorizontal: space[4],
          paddingTop: space[2],
          paddingBottom: space[16],
          gap: space[4],
        }}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={theme.text.secondary} />
        }
      >
        <ScreenHeader title={t('applications.myTitle')} onBack={() => safeBack(router, '/(tabs)/explore')} />
        <Segment<MyApplicationsSegment>
          value={segment}
          onChange={setSegment}
          fullWidth
          options={[
            { value: MY_APPLICATIONS_SEGMENTS.ALL, label: t('applications.segment.all') },
            { value: MY_APPLICATIONS_SEGMENTS.SUBMITTED, label: t('applications.segment.submitted') },
            { value: MY_APPLICATIONS_SEGMENTS.OFFERS, label: t('applications.segment.offers') },
          ]}
        />
        {/* C2: shown once an application was sent this session. */}
        <NotificationsOffTip placement={TipPlacements.ApplicationSent} />

        {load.status === 'loading' ? (
          <View style={{ paddingVertical: space[8], alignItems: 'center' }}>
            <ActivityIndicator color={theme.text.secondary} accessibilityLabel={t('common.loading')} />
          </View>
        ) : load.status === 'error' ? (
          <EmptyMessage title={t('applications.errors.load')} body={load.message}>
            <Button
              label={t('common.retry')}
              variant="secondary"
              size="md"
              onPress={() => {
                setLoad({ status: 'loading' });
                void refresh();
              }}
            />
          </EmptyMessage>
        ) : groups.length === 0 ? (
          segment === MY_APPLICATIONS_SEGMENTS.ALL ? (
            <EmptyMessage illustrated title={t('applications.myEmpty')} body={t('applications.myEmptyHint')}>
              <Button
                label={t('home.allClearCta')}
                variant="primary"
                size="md"
                onPress={() => router.navigate('/(tabs)/explore' as never)}
              />
            </EmptyMessage>
          ) : (
            <EmptyMessage title={t('applications.segmentEmpty')} body={t('applications.segmentEmptyHint')} />
          )
        ) : (
          groups.map((group) => (
            <ApplicationRows
              key={group.key}
              header={segment === MY_APPLICATIONS_SEGMENTS.ALL ? groupTitle(group.key) : undefined}
              apps={group.items}
              lang={lang}
              onOpen={openApplication}
            />
          ))
        )}

        {load.status === 'ready' && load.nextCursor ? (
          <View style={{ alignItems: 'center' }}>
            <Button
              label={t('applications.showMore')}
              variant="ghost"
              size="md"
              loading={loadingMore}
              onPress={() => void loadMore()}
            />
          </View>
        ) : null}
      </ScrollView>
    </ScreenShell>
  );
}

// Talent only: the tab shell's guard does not cover this pushed screen.
export default withTalentRoute(MyApplicationsScreen);
