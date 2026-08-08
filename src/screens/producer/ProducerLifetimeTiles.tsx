import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { Stack, Surface, Text } from '@/src/design/components';
import { space } from '@/src/design/tokens';
import type { ProducerLifetimeStats } from '@/src/shared/dto/producer';

// =============================================================================
// ProducerLifetimeTiles — what this producer has actually done.
// -----------------------------------------------------------------------------
// Four numbers, all of them work that happened: a project once published, a
// booking once completed. Nothing here moves by drafting, spending or
// intending, which is what makes it worth showing at all.
//
// While loading, tiles show an em dash rather than a zero — a zero that is
// really "we haven't asked yet" reads as a track record of nothing.
// =============================================================================

const EM_DASH = '—';

const TILE_KEYS = [
  'projectsPublished',
  'rolesCast',
  'talentBooked',
  'applicationsReceived',
] as const;

export interface ProducerLifetimeTilesProps {
  stats: ProducerLifetimeStats | null;
}

export function ProducerLifetimeTiles({ stats }: ProducerLifetimeTilesProps) {
  const { t } = useTranslation();

  return (
    <Surface padding={4} radiusKey="lg" variant="outlined">
      <Stack gap={3}>
        <Text variant="caption" tone="tertiary" weight="600" style={{ letterSpacing: 0.6 }}>
          {t('profile.producer.lifetime.label').toUpperCase()}
        </Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[3] }}>
          {TILE_KEYS.map((key) => (
            <View key={key} style={{ flexBasis: '45%', flexGrow: 1, gap: 2 }}>
              <Text variant="h2" tone="primary" weight="700" compact>
                {stats ? String(stats[key]) : EM_DASH}
              </Text>
              <Text variant="caption" tone="secondary">
                {t(`profile.producer.lifetime.${key}`)}
              </Text>
            </View>
          ))}
        </View>
      </Stack>
    </Surface>
  );
}
