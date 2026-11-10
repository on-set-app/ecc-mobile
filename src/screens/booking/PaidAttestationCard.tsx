import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { Button, ListGroup, ListRow, Stack, Surface, Text, useToast } from '@/src/design/components';
import { space } from '@/src/design/tokens';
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

  // Answered: a fact row, not a coloured tag. The answer is the user's own
  // report, so it reads as a sentence they said, in plain secondary text.
  if (booking.paidOnTime !== null) {
    return (
      <ListGroup header={t('paidAttestation.title')}>
        <ListRow
          kind="fact"
          title={t(
            booking.paidOnTime
              ? 'paidAttestation.answeredYes'
              : 'paidAttestation.answeredNo',
          )}
        />
      </ListGroup>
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

  // The question is a card because the user acts on it; it goes away once
  // answered. Yes and No are equal answers, so neither takes the amber fill.
  return (
    <Surface padding={4}>
      <Stack gap={3}>
        <Stack gap={1}>
          <Text variant="headline" tone="primary">
            {t('paidAttestation.question')}
          </Text>
          <Text variant="footnote" tone="secondary">
            {t('paidAttestation.explainer')} {t('paidAttestation.onceOnly')}
          </Text>
        </Stack>
        <View style={{ flexDirection: 'row', gap: space[2] }}>
          <View style={{ flex: 1 }}>
            <Button
              label={t('paidAttestation.yes')}
              variant="secondary"
              fullWidth
              loading={busy}
              disabled={busy}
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
      </Stack>
    </Surface>
  );
}
