import { useFocusEffect, useRouter } from 'expo-router';
import { type ReactNode, useCallback, useRef, useState } from 'react';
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
  Avatar,
  BookingStatusBadge,
  Button,
  DrillInIcon,
  NotificationBell,
  Segment,
  Stack,
  Surface,
  Tag,
  Text,
} from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { space } from '@/src/design/tokens';
import { ApiError } from '@/src/lib/api';
import { listProducerBookings } from '@/src/lib/booking-client';
import type { BookingView } from '@/src/shared/dto/booking';
import type { BookingFolder } from '@/src/shared/enums';
import { Roles } from '@/src/shared/enums';
import { useSession } from '@/src/store/session';

// =============================================================================
// Producer's bookings dashboard — Sprint 6 polish.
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
  const { t } = useTranslation();
  const theme = useTheme();
  const session = useSession();

  if (session.status === 'loading') {
    return (
      <ScreenShell>
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <ActivityIndicator color={theme.accent} />
        </View>
      </ScreenShell>
    );
  }

  const isProducer =
    session.status === 'signed-in' && session.pair.user.role === Roles.PRODUCER;

  if (!isProducer) {
    return <NotProducerView />;
  }

  return (
    <ScreenShell>
      <ProducerBookingsList />
    </ScreenShell>
  );
}

// ON-SET flat tab-screen chrome — plain theme.bg canvas + safe area.
// Replaces the glass-era GlassBackdrop gradient wash.
function ScreenShell({ children }: { children?: ReactNode }) {
  const theme = useTheme();
  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <SafeAreaView style={{ flex: 1 }}>{children}</SafeAreaView>
    </View>
  );
}

// =============================================================================
// ProducerBookingsList — folder segment + paginated bookings list.
// =============================================================================
function ProducerBookingsList() {
  const { t, i18n } = useTranslation();
  const lang: 'en' | 'ar' = i18n.language === 'en' ? 'en' : 'ar';
  const theme = useTheme(lang);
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
            err instanceof ApiError
              ? err.message
              : t('bookings.errors.loadList', {
                  defaultValue: 'Could not load bookings.',
                });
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
      contentContainerStyle={{
        paddingHorizontal: space[5],
        paddingTop: space[5],
        paddingBottom: space[16],
        flexGrow: 1,
      }}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={onRefresh}
          tintColor={theme.accent}
        />
      }
    >
      <Stack gap={5}>
        <Stack gap={3}>
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'flex-start',
              justifyContent: 'space-between',
              gap: space[3],
            }}
          >
            <Text variant="display" tone="primary" style={{ flex: 1 }}>
              {t('bookings.tabTitle', { defaultValue: 'Bookings' })}
            </Text>
            <View style={{ paddingTop: space[2] }}>
              <NotificationBell />
            </View>
          </View>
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
            <ActivityIndicator color={theme.accent} />
          </View>
        ) : load.status === 'error' ? (
          <Surface padding={4} radiusKey="md" variant="solid">
            <Stack gap={3} style={{ alignItems: 'center' }}>
              <Text variant="body" tone="primary" align="center">
                {load.message}
              </Text>
              <Button
                label={t('common.retry', { defaultValue: 'Try again' })}
                variant="secondary"
                size="md"
                onPress={() => {
                  setLoad({ status: 'loading' });
                  void refresh(folder);
                }}
              />
            </Stack>
          </Surface>
        ) : load.items.length === 0 ? (
          <Surface padding={5} radiusKey="lg" variant="solid">
            <Stack gap={2} style={{ alignItems: 'center' }}>
              <Text variant="h3" tone="primary" align="center">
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
                <Text variant="body" tone="secondary" align="center">
                  {t('bookings.emptyHintProducer', {
                    defaultValue:
                      'Shortlist talent from your project applications to issue your first booking.',
                  })}
                </Text>
              ) : null}
            </Stack>
          </Surface>
        ) : (
          <Stack gap={3}>
            {load.items.map((booking) => (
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
          </Stack>
        )}
      </Stack>
    </ScrollView>
  );
}

// =============================================================================
// BookingRow — single booking card on the producer dashboard.
// Shows talent + role + project context + agreed pay + status tag.
// =============================================================================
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

  const payLabel =
    booking.agreedPayStatus === 'PAID' && booking.agreedPayAmountEgp !== null
      ? new Intl.NumberFormat('en-EG', {
          style: 'currency',
          currency: 'EGP',
          maximumFractionDigits: 0,
        }).format(booking.agreedPayAmountEgp)
      : t(`projects.role.payOptions.${booking.agreedPayStatus}`, {
          defaultValue: booking.agreedPayStatus,
        });

  return (
    <Pressable onPress={onPress} hitSlop={4}>
      <Surface padding={4} radiusKey="lg" variant="solid">
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[3] }}>
          <Avatar
            photoUrl={talent.primaryPhotoUrl}
            name={talent.displayName}
            size={56}
          />
          <View style={{ flex: 1, gap: 4 }}>
            <Text
              variant="caption"
              tone="tertiary"
              weight="600"
              numberOfLines={1}
              style={{ letterSpacing: 0.6 }}
            >
              {role.title.toUpperCase()} · {role.projectTitle}
            </Text>
            <Text variant="h3" tone="primary" weight="600" numberOfLines={1}>
              {talent.displayName}
            </Text>
            <View
              style={{
                flexDirection: 'row',
                gap: space[2],
                alignItems: 'center',
                flexWrap: 'wrap',
                marginTop: 4,
              }}
            >
              <BookingStatusBadge status={booking.status} size="sm" />
              <Tag label={payLabel} tone="accent" size="sm" />
            </View>
          </View>
          <DrillInIcon direction="forward" size={24} />
        </View>
      </Surface>
    </Pressable>
  );
}

// =============================================================================
// NotProducerView — quiet "this tab is for producers" placeholder.
// =============================================================================
function NotProducerView() {
  const { t } = useTranslation();
  return (
    <ScreenShell>
      <View
        style={{
          flex: 1,
          alignItems: 'center',
          justifyContent: 'center',
          paddingHorizontal: space[6],
        }}
      >
        <Stack gap={3} style={{ alignItems: 'center', maxWidth: 360 }}>
          <Text variant="display" tone="primary" align="center">
            {t('bookings.notProducer.title', {
              defaultValue: 'For producers',
            })}
          </Text>
          <Text variant="body" tone="secondary" align="center">
            {t('bookings.notProducer.subtitle', {
              defaultValue:
                'Bookings of talent on your projects appear here once you start hiring.',
            })}
          </Text>
        </Stack>
      </View>
    </ScreenShell>
  );
}
