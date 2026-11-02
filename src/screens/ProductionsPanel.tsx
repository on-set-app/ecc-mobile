import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { Stack, Surface, Text } from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { space } from '@/src/design/tokens';
import type { ProductionView } from '@/src/shared/dto/credits';
import { AR_INTL_LOCALE } from '@/src/lib/intl-locale';
import { cityLabel } from '@/src/lib/location-labels';

// =============================================================================
// ProductionsPanel — producer's verified portfolio.
// -----------------------------------------------------------------------------
// One row per Project the producer has run through ON-SET, summing distinct
// booked talents within each project. Replaces the "4.8 ★ (12)" rating
// signal with concrete projects ("Crossroads · Feature · 4 talents booked").
// =============================================================================

export interface ProductionsPanelProps {
  productions: ProductionView[];
  total: number;
}

export function ProductionsPanel({ productions, total }: ProductionsPanelProps) {
  const { t, i18n } = useTranslation();
  const lang: 'en' | 'ar' = i18n.language === 'en' ? 'en' : 'ar';

  return (
    <Surface padding={4} radiusKey="lg" variant="outlined">
      <Stack gap={3}>
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'baseline',
            justifyContent: 'space-between',
          }}
        >
          <Text variant="h3" tone="primary" weight="600">
            {t('profile.productions.title', { defaultValue: 'Productions' })}
          </Text>
          {total > 0 ? (
            <Text variant="caption" tone="tertiary">
              {t('profile.productions.totalCount', {
                defaultValue: '{{count}} through ON-SET',
                count: total,
              })}
            </Text>
          ) : null}
        </View>

        {productions.length === 0 ? (
          <Text variant="body" tone="secondary">
            {t('profile.productions.empty', {
              defaultValue: 'New on ON-SET — no productions yet.',
            })}
          </Text>
        ) : (
          <Stack gap={3}>
            {productions.map((production, index) => (
              <ProductionRow
                key={production.projectId}
                production={production}
                lang={lang}
                isLast={index === productions.length - 1}
              />
            ))}
          </Stack>
        )}
      </Stack>
    </Surface>
  );
}

// -----------------------------------------------------------------------------

function ProductionRow({
  production,
  lang,
  isLast,
}: {
  production: ProductionView;
  lang: 'en' | 'ar';
  isLast: boolean;
}) {
  const { t } = useTranslation();
  const theme = useTheme();
  const meta = [
    t(`projects.types.${production.projectType}`, {
      defaultValue: production.projectType,
    }),
    t('profile.productions.talentCount', {
      defaultValue: '{{count}} talents booked',
      count: production.talentCount,
    }),
    cityLabel(production.city, lang),
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <View
      style={{
        paddingBottom: isLast ? 0 : space[3],
        borderBottomWidth: isLast ? 0 : 1,
        borderBottomColor: theme.border,
        gap: 4,
      }}
    >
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
          {production.projectTitle.toUpperCase()}
        </Text>
        <Text variant="caption" tone="tertiary" numberOfLines={1}>
          {formatMonthYear(production.lastCompletedAt, lang)}
        </Text>
      </View>
      <Text variant="body" tone="secondary" numberOfLines={2}>
        {meta}
      </Text>
    </View>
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
