import { useTranslation } from 'react-i18next';

import { ListGroup, ListRow } from '@/src/design/components';
import type { ProducerLifetimeStats } from '@/src/shared/dto/producer';

// =============================================================================
// ProducerLifetimeTiles — what this producer has actually done.
// -----------------------------------------------------------------------------
// Four numbers, all of them work that happened: a project once published, a
// booking once completed. Nothing here moves by drafting, spending or
// intending, which is what makes it worth showing at all.
//
// ON-SET 2: an inset list of facts (label leading, count trailing), not a
// grid of hero-metric tiles (DESIGN.md "No hero-metric blocks"). Hidden
// until the numbers load — a zero that is really "we haven't asked yet"
// reads as a track record of nothing.
// =============================================================================

// Projects published is left out: the "What talent sees" group right above
// already says it (DESIGN.md "say each thing once per screen").
const TILE_KEYS = [
  'rolesCast',
  'talentBooked',
  'applicationsReceived',
] as const;

export interface ProducerLifetimeTilesProps {
  stats: ProducerLifetimeStats | null;
}

export function ProducerLifetimeTiles({ stats }: ProducerLifetimeTilesProps) {
  const { t } = useTranslation();
  if (!stats) return null;

  return (
    <ListGroup header={t('profile.producer.lifetime.label')}>
      {TILE_KEYS.map((key) => (
        <ListRow
          key={key}
          kind="fact"
          title={t(`profile.producer.lifetime.${key}`)}
          value={String(stats[key])}
        />
      ))}
    </ListGroup>
  );
}
