import { Redirect, useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  View,
} from 'react-native';

import {
  Avatar,
  BookingStatusBadge,
  Button,
  ListGroup,
  ListRow,
  ScreenShell,
  Segment,
  Stack,
  Text,
} from '@/src/design/components';
import { StateIllustration } from '@/src/design/illustrations/StateIllustration';
import { useTheme } from '@/src/design/theme';
import { space } from '@/src/design/tokens';
import { useTabBarInset } from '@/src/design/use-tab-bar-inset';
import { bookingDates } from '@/src/screens/booking/booking-facts';
import { apiErrorCopy } from '@/src/lib/api-error-copy';
import { listProducerBookings } from '@/src/lib/booking-client';
import type { BookingView } from '@/src/shared/dto/booking';
import type { BookingFolder } from '@/src/shared/enums';
import { Roles } from '@/src/shared/enums';
import { useSession } from '@/src/store/session';

// =============================================================================
// Producer's bookings tab — ON-SET 2 tab root (large title, folder segment,
// one inset grouped list).
// -----------------------------------------------------------------------------
// Folder-segmented list of all bookings the producer has issued across
// every project. Tap a row → /bookings/[id] for the existing booking
// detail screen (which already has cancel + complete CTAs).
//
// Talent sees the same data inline on their applications tab via the
// BOOKED status → so this tab is producer-only, hidden from talents
// via the same pattern as `(tabs)/projects.tsx`.
// =============================================================================

type Load =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; items: BookingView[] };

const FOLDER_OPTIONS: BookingFolder[] = ['active', 'completed', 'cancelled'];

export default function BookingsTab() {
  const theme = useTheme();
  const session = useSession();

  if (session.status === 'loading') {
    return (
      <ScreenShell>
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <ActivityIndicator color={theme.text.secondary} />
        </View>
      </ScreenShell>
    );
  }

  const isProducer =
    session.status === 'signed-in' && session.pair.user.role === Roles.PRODUCER;

  // A talent's bookings live on their applications list (BOOKED rows);
  // a dead-end "producers only" card here was a stored-route trap.
  if (!isProducer) {
    return <Redirect href={'/(tabs)/applications' as never} />;
  }

  return (
    <ScreenShell underTabBar>
      <ProducerBookingsList />
    </ScreenShell>
  );
}

// =============================================================================
// ProducerBookingsList — folder segment + paginated bookings list.
// =============================================================================
function ProducerBookingsList() {
  const { t, i18n } = useTranslation();
  const lang: 'en' | 'ar' = i18n.language === 'en' ? 'en' : 'ar';
  const theme = useTheme(lang);
  const tabBar = useTabBarInset();
  const router = useRouter();

  const [folder, setFolder] = useState<BookingFolder>('active');
  const [load, setLoad] = useState<Load>({ status: 'loading' });
  const [refreshing, setRefreshing] = useState(false);
  const hasLoadedRef = useRef(false);

  const refresh = useCallback(
    async (selected: BookingFolder) => {
      try {
        const result = await listProducerBookings({
          folder: selected,
          limit: 50,
        });
        setLoad({ status: 'ready', items: result.items });
        hasLoadedRef.current = true;
      } catch (err) {
        if (!hasLoadedRef.current) {
          const message =
            apiErrorCopy(err, t, { fallbackKey: 'bookings.errors.loadList' });
          setLoad({ status: 'error', message });
        }
      }
    },
    [t],
  );

  useFocusEffect(
    useCallback(() => {
      void refresh(folder);
    }, [folder, refresh]),
  );

  const onRefresh = async () => {
    setRefreshing(true);
    await refresh(folder);
    setRefreshing(false);
  };

  return (
    <ScrollView
      scrollIndicatorInsets={tabBar.scrollIndicatorInsets}
      contentContainerStyle={{
        paddingHorizontal: space[4],
        paddingTop: space[4],
        paddingBottom: space[16] + tabBar.overlap,
        flexGrow: 1,
      }}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={onRefresh}
          tintColor={theme.text.secondary}
        />
      }
    >
      <Stack gap={6}>
        {/* Tab root: large title, then the one control row. No bell here —
            it lives on the Projects tab. */}
        <Stack gap={4}>
          <Text variant="largeTitle" accessibilityRole="header">
            {t('bookings.tabTitle', { defaultValue: 'Bookings' })}
          </Text>
          <Segment<BookingFolder>
            value={folder}
            onChange={setFolder}
            options={FOLDER_OPTIONS.map((f) => ({
              value: f,
              label: t(`bookings.folder.${f}`, {
                defaultValue: f.charAt(0).toUpperCase() + f.slice(1),
              }),
            }))}
          />
        </Stack>

        {load.status === 'loading' ? (
          <View style={{ paddingVertical: space[10], alignItems: 'center' }}>
            <ActivityIndicator color={theme.text.secondary} />
          </View>
        ) : load.status === 'error' ? (
          <Stack gap={3} style={{ alignItems: 'center', paddingVertical: space[10] }}>
            <Text variant="callout" tone="secondary" align="center">
              {load.message}
            </Text>
            <Button
              label={t('common.retry', { defaultValue: 'Try again' })}
              variant="secondary"
              onPress={() => {
                setLoad({ status: 'loading' });
                void refresh(folder);
              }}
            />
          </Stack>
        ) : load.items.length === 0 ? (
          <Stack gap={2} style={{ alignItems: 'center', paddingVertical: space[12], paddingHorizontal: space[6] }}>
            <StateIllustration kind="next-scene" />
            <Text variant="headline" align="center">
              {t(`bookings.emptyForProducer.${folder}`, {
                defaultValue:
                  folder === 'active'
                    ? 'No active bookings.'
                    : folder === 'completed'
                    ? 'No completed bookings yet.'
                    : 'No cancelled or declined bookings.',
              })}
            </Text>
            {folder === 'active' ? (
              <Text variant="callout" tone="secondary" align="center">
                {t('bookings.emptyHintProducer', {
                  defaultValue:
                    'Shortlist talent from your project applications to issue your first booking.',
                })}
              </Text>
            ) : null}
          </Stack>
        ) : (
          <ListGroup>
            {load.items
              .filter((booking) => booking.talent && booking.role)
              .map((booking) => (
                <BookingRow
                  key={booking.id}
                  booking={booking}
                  lang={lang}
                  onPress={() =>
                    router.push({
                      pathname: '/bookings/[id]',
                      params: { id: booking.id },
                    } as never)
                  }
                />
              ))}
          </ListGroup>
        )}
      </Stack>
    </ScrollView>
  );
}

// =============================================================================
// BookingRow — one row of the producer's bookings list: headshot leading, the
// talent's name, then "Role · Project" and the shoot days; the status trailing
// (status-tones: Offer sent = accent, Booked/Completed = green, Declined and
// Cancelled neutral). The fee is on the booking itself, said once there.
// =============================================================================
const ROW_HEADSHOT = 48;

function BookingRow({
  booking,
  lang,
  onPress,
}: {
  booking: BookingView;
  lang: 'en' | 'ar';
  onPress: () => void;
}) {
  const { t } = useTranslation();
  if (!booking.talent || !booking.role) return null;
  const { talent, role } = booking;
  const dates = bookingDates(booking, lang, t);
  const subtitle = [
    `${role.title} · ${role.projectTitle}`,
    dates,
  ]
    .filter(Boolean)
    .join('\n');

  return (
    <ListRow
      title={talent.displayName}
      subtitle={subtitle}
      onPress={onPress}
      leading={
        <Avatar photoUrl={talent.primaryPhotoUrl} name={talent.displayName} size={ROW_HEADSHOT} />
      }
      trailing={<BookingStatusBadge status={booking.status} />}
    />
  );
}
