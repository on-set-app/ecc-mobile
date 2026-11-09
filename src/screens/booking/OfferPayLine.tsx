import { useTranslation } from 'react-i18next';

import { Text } from '@/src/design/components';
import { usePayLabel } from '@/src/design/components/PayBadge';

// =============================================================================
// OfferPayLine — the role's pay, stated on the offer sheet before it is sent.
// -----------------------------------------------------------------------------
// QA 2026-11-02: the producer confirmed an offer without seeing the fee the
// talent would be offered (the booking snapshots it from the role). Renders
// nothing until the role is known.
// =============================================================================

export interface OfferPay {
  readonly payStatus: string;
  readonly payAmountEgp: number | null;
}

export function OfferPayLine({ pay }: { pay: OfferPay | null }) {
  if (!pay) return null;
  return <KnownPayLine pay={pay} />;
}

function KnownPayLine({ pay }: { pay: OfferPay }) {
  const { t, i18n } = useTranslation();
  const lang: 'en' | 'ar' = i18n.language === 'en' ? 'en' : 'ar';
  const { label } = usePayLabel(pay.payStatus, pay.payAmountEgp, lang);
  return (
    // Fees are plain text (DESIGN.md noise budget), set as UI text.
    <Text variant="callout" tone="primary" tabular>
      {t('bookings.offerPay', { pay: label })}
    </Text>
  );
}
