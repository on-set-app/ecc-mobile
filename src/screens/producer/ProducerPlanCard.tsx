import { useTranslation } from 'react-i18next';

import { ListGroup, ListRow } from '@/src/design/components';
import { formatEgp } from '@/src/lib/pay-display';
import type { ProducerPlanView } from '@/src/shared/dto/producer';

/**
 * Features the product has decided against (no team accounts), dropped even
 * if the server still lists them — a preview must not promise them.
 */
const RETIRED_FEATURE_KEYS: ReadonlySet<string> = new Set(['teamSeats']);

// =============================================================================
// ProducerPlanCard — a preview, not a checkout.
// -----------------------------------------------------------------------------
// There is no purchase flow in this phase and this group starts nothing. It
// says so in its footer, rather than showing an "Upgrade" button that goes
// nowhere. ON-SET 2: an inset list — the plan with its price (or "pricing
// isn't final") as the subtitle, then one text row per feature.
//
// When the server reports no price, the row says pricing is not final. It
// does NOT fall back to a figure: a price is a promise.
// =============================================================================

export interface ProducerPlanCardProps {
  plan: ProducerPlanView | null;
}

export function ProducerPlanCard({ plan }: ProducerPlanCardProps) {
  const { t, i18n } = useTranslation();
  const lang: 'en' | 'ar' = i18n.language === 'en' ? 'en' : 'ar';
  if (!plan) return null;

  return (
    <ListGroup
      header={t('profile.producer.plan.label')}
      footer={t('profile.producer.plan.noPurchaseNote')}
    >
      <ListRow
        title={t('profile.producer.plan.name')}
        subtitle={
          plan.priceEgpPerMonth === null
            ? t('profile.producer.plan.priceUnset')
            : t('profile.producer.plan.price', { amount: formatEgp(plan.priceEgpPerMonth, lang) })
        }
      />
      {plan.featureKeys
        .filter((key) => !RETIRED_FEATURE_KEYS.has(key))
        .map((key) => (
          // Unknown keys render as themselves rather than a key path.
          <ListRow
            key={key}
            kind="fact"
            title={t(`profile.producer.plan.features.${key}`, { defaultValue: key })}
          />
        ))}
    </ListGroup>
  );
}
