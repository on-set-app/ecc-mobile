import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { Button, Stack, Surface, Tag, Text, useToast } from '@/src/design/components';
import { space } from '@/src/design/tokens';
import { ApiError } from '@/src/lib/api';
import { apiErrorCopy } from '@/src/lib/api-error-copy';
import { attestBookingPayment } from '@/src/lib/booking-client';
import type { BookingView } from '@/src/shared/dto/booking';

// =============================================================================
// PaidAttestationCard — "were you paid on time?" (ON-SET Phase 6).
// -----------------------------------------------------------------------------
// Talent-only, on COMPLETED + PAID bookings, answerable once.
//
// Two things the copy has to get right, because both are load-bearing:
//
//  1. It is write-once. The card says so BEFORE the answer, not after. A
//     talent who finds out afterwards that they cannot revise it has been
//     misled about what they were agreeing to.
//
//  2. The aggregate is talent-reported, never platform-verified. This is
//     unavoidable — we have no visibility into a bank transfer — and the
//     honest move is to say it rather than let the producer's trust card
//     imply we checked.
// =============================================================================

export interface PaidAttestationCardProps {
  readonly booking: BookingView;
  readonly onAnswered: (updated: BookingView) => void;
}

export function PaidAttestationCard({ booking, onAnswered }: PaidAttestationCardProps) {
  const { t } = useTranslation();
  const toast = useToast();
  const [busy, setBusy] = useState(false);

  // Eligibility mirrors the server's rule exactly. Rendering a prompt the
  // API would reject is worse than rendering nothing.
  const eligible =
    booking.status === 'COMPLETED' && booking.agreedPayStatus === 'PAID';
  if (!eligible) return null;

  if (booking.paidOnTime !== null) {
    return (
      <Surface padding={4} radiusKey="lg" variant="outlined">
        <Stack gap={2}>
          <Text variant="caption" tone="tertiary" weight="600">
            {t('paidAttestation.title').toUpperCase()}
          </Text>
          <Tag
            label={t(
              booking.paidOnTime
                ? 'paidAttestation.answeredYes'
                : 'paidAttestation.answeredNo',
            )}
            tone={booking.paidOnTime ? 'success' : 'warning'}
          />
        </Stack>
      </Surface>
    );
  }

  const answer = async (paidOnTime: boolean) => {
    if (busy) return;
    setBusy(true);
    try {
      const updated = await attestBookingPayment(booking.id, { paidOnTime });
      onAnswered(updated);
      toast.showSuccess(t('paidAttestation.thanks'));
    } catch (err) {
      toast.showServerError(
        apiErrorCopy(err, t, { fallbackKey: 'paidAttestation.errors.failed' }),
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <Surface padding={4} radiusKey="lg" variant="outlined">
      <Stack gap={3}>
        <Text variant="h3" tone="primary">
          {t('paidAttestation.question')}
        </Text>
        <Text variant="bodySm" tone="secondary">
          {t('paidAttestation.explainer')}
        </Text>
        <View style={{ flexDirection: 'row', gap: space[3] }}>
          <View style={{ flex: 1 }}>
            <Button
              label={t('paidAttestation.yes')}
              variant="primary"
              fullWidth
              loading={busy}
              onPress={() => void answer(true)}
            />
          </View>
          <View style={{ flex: 1 }}>
            <Button
              label={t('paidAttestation.no')}
              variant="secondary"
              fullWidth
              disabled={busy}
              onPress={() => void answer(false)}
            />
          </View>
        </View>
        <Text variant="caption" tone="tertiary">
          {t('paidAttestation.onceOnly')}
        </Text>
      </Stack>
    </Surface>
  );
}
