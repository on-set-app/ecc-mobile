import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { bookingStatusMeta } from '../booking-status';
import { useTheme } from '../theme';
import { radius, space } from '../tokens';
import type { BookingView } from '@/src/shared/dto/booking';

import { Button } from './Button';
import { Stack } from './Stack';
import { Surface } from './Surface';
import { Text } from './Text';

// =============================================================================
// BookingOfferCard — interactive booking offer rendered inside a chat thread.
// -----------------------------------------------------------------------------
// One card per booking; the thread screen decides `actionable` (only the
// thread's live booking is interactive — historical bookings render as a
// static card with no action buttons). Pure presentational: every mutation
// is a callback prop so this stays testable and reusable outside the thread
// screen.
// =============================================================================

export interface BookingOfferCardProps {
  booking: BookingView;
  viewerRole: 'TALENT' | 'PRODUCER';
  /** Interactive only for the thread's live booking; historical cards render static. */
  actionable: boolean;
  busyAction: 'accept' | 'decline' | 'cancel' | 'complete' | null;
  onAccept: () => void;
  onDecline: () => void;
  onRequestChanges: () => void;
  onCancel: () => void;
  onComplete: () => void;
}

function formatShootDate(iso: string, lang: 'en' | 'ar'): string {
  const date = new Date(iso);
  return date.toLocaleDateString(lang === 'ar' ? 'ar-EG' : 'en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function BookingOfferCard({
  booking,
  viewerRole,
  actionable,
  busyAction,
  onAccept,
  onDecline,
  onRequestChanges,
  onCancel,
  onComplete,
}: BookingOfferCardProps): React.JSX.Element {
  const { t, i18n } = useTranslation();
  const lang = i18n.language === 'en' ? 'en' : 'ar';
  const theme = useTheme(lang);
  const meta = bookingStatusMeta(booking.status);
  const toneColor = theme.booking[meta.tone];

  const showTalentActions = actionable && viewerRole === 'TALENT' && booking.status === 'ISSUED';
  const showProducerComplete =
    actionable && viewerRole === 'PRODUCER' && booking.status === 'ACCEPTED';
  const showProducerCancel =
    actionable &&
    viewerRole === 'PRODUCER' &&
    (booking.status === 'ISSUED' || booking.status === 'ACCEPTED');

  const payLine =
    booking.agreedPayStatus === 'PAID' && booking.agreedPayAmountEgp != null
      ? t('offerCard.payAmount', { amount: booking.agreedPayAmountEgp })
      : t(`offerCard.payStatus.${booking.agreedPayStatus.toLowerCase()}`);

  return (
    <Surface padding={4} radiusKey="lg">
      <Stack gap={3}>
        <Stack direction="row" align="center" justify="space-between">
          <Text variant="h3">{t('offerCard.title')}</Text>
          <View
            style={{
              borderWidth: 1,
              borderColor: toneColor,
              borderRadius: radius.pill,
              paddingHorizontal: space[3],
              paddingVertical: space[1],
            }}
          >
            <Text variant="caption" style={{ color: toneColor }}>
              {t(meta.labelKey)}
            </Text>
          </View>
        </Stack>

        {booking.role ? (
          <Stack gap={1}>
            <Text variant="body">{booking.role.title}</Text>
            <Text variant="bodySm" tone="secondary">
              {booking.role.projectTitle}
            </Text>
            {booking.role.shootStart ? (
              <Text variant="bodySm" tone="secondary">
                {t('offerCard.shootDates', {
                  start: formatShootDate(booking.role.shootStart, lang),
                  end: formatShootDate(booking.role.shootEnd ?? booking.role.shootStart, lang),
                })}
              </Text>
            ) : null}
          </Stack>
        ) : null}

        <Text variant="h2">{payLine}</Text>

        {booking.note ? <Text variant="bodySm">{booking.note}</Text> : null}
        {booking.declineReason ? (
          <Text variant="bodySm" tone="secondary">
            {t('offerCard.declineReason', { reason: booking.declineReason })}
          </Text>
        ) : null}
        {booking.cancellationReason ? (
          <Text variant="bodySm" tone="secondary">
            {t('offerCard.cancelReason', { reason: booking.cancellationReason })}
          </Text>
        ) : null}

        {showTalentActions ? (
          <Stack gap={2}>
            <Button
              label={t('offerCard.accept')}
              onPress={onAccept}
              loading={busyAction === 'accept'}
              disabled={busyAction != null}
            />
            <Stack direction="row" gap={2}>
              <Button
                variant="secondary"
                label={t('offerCard.decline')}
                onPress={onDecline}
                loading={busyAction === 'decline'}
                disabled={busyAction != null}
              />
              <Button
                variant="ghost"
                label={t('offerCard.requestChanges')}
                onPress={onRequestChanges}
                disabled={busyAction != null}
              />
            </Stack>
          </Stack>
        ) : null}

        {showProducerComplete ? (
          <Button
            label={t('offerCard.complete')}
            onPress={onComplete}
            loading={busyAction === 'complete'}
            disabled={busyAction != null}
          />
        ) : null}
        {showProducerCancel ? (
          <Button
            variant="ghost"
            label={t('offerCard.cancel')}
            onPress={onCancel}
            loading={busyAction === 'cancel'}
            disabled={busyAction != null}
          />
        ) : null}
      </Stack>
    </Surface>
  );
}
