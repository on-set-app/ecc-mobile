import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { Stack, Surface, Tag, Text } from '@/src/design/components';
import { space } from '@/src/design/tokens';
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
// There is no purchase flow in this phase and this card starts nothing. It
// says so, rather than showing an "Upgrade" button that goes nowhere.
//
// When the server reports no price, the card says pricing is not final. It
// does NOT fall back to a figure: a price is a promise, and a placeholder
// rendered as settled is how a number nobody approved gets quoted back at
// you.
// =============================================================================

export interface ProducerPlanCardProps {
  plan: ProducerPlanView | null;
}

export function ProducerPlanCard({ plan }: ProducerPlanCardProps) {
  const { t, i18n } = useTranslation();
  const lang: 'en' | 'ar' = i18n.language === 'en' ? 'en' : 'ar';
  if (!plan) return null;

  return (
    <Surface padding={4} radiusKey="lg" variant="outlined">
      <Stack gap={3}>
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: space[2],
          }}
        >
          <Text variant="caption" tone="tertiary" weight="600" style={{ letterSpacing: 0.6 }}>
            {t('profile.producer.plan.label').toUpperCase()}
          </Text>
          <Tag label={t('profile.producer.plan.previewTag')} tone="neutral" size="sm" />
        </View>

        <Text variant="h3" tone="primary" weight="600">
          {t('profile.producer.plan.name')}
        </Text>

        <Text variant="body" tone={plan.priceEgpPerMonth === null ? 'tertiary' : 'primary'}>
          {plan.priceEgpPerMonth === null
            ? t('profile.producer.plan.priceUnset')
            : t('profile.producer.plan.price', {
                amount: formatEgp(plan.priceEgpPerMonth, lang),
              })}
        </Text>

        <Stack gap={2}>
          {plan.featureKeys.filter((key) => !RETIRED_FEATURE_KEYS.has(key)).map((key) => (
            <Text key={key} variant="label" tone="secondary">
              {/* Unknown keys render as themselves rather than a key path —
                  a server that ships a new feature before the client knows
                  its wording should degrade, not print `profile.…`. */}
              {`· ${t(`profile.producer.plan.features.${key}`, { defaultValue: key })}`}
            </Text>
          ))}
        </Stack>

        <Text variant="caption" tone="tertiary">
          {t('profile.producer.plan.noPurchaseNote')}
        </Text>
      </Stack>
    </Surface>
  );
}
