import { useTranslation } from 'react-i18next';
import { ListGroup, ListRow, Text } from '@/src/design/components';
import { space } from '@/src/design/tokens';
import { formatDayYear } from '@/src/lib/date-format';
import { cityLabel } from '@/src/lib/location-labels';
import { Section } from '@/src/screens/talent-profile/ProfileSections';
import type { ProductionView } from '@/src/shared/dto/credits';
import { useProjectTypeDisplay } from '@/src/store/project-types';

// =============================================================================
// ProductionsPanel — producer's verified portfolio.
// -----------------------------------------------------------------------------
// One row per Project the producer has run through ON-SET, summing distinct
// booked talents within each project ("Crossroads · Feature · 4 talents
// booked"). ON-SET 2: an inset list under the ListGroup header, the count as
// a footer sentence; project titles keep their own case (never uppercased).
// =============================================================================

export interface ProductionsPanelProps {
  productions: ProductionView[];
  total: number;
}

export function ProductionsPanel({ productions, total }: ProductionsPanelProps) {
  const { t, i18n } = useTranslation();
  const lang: 'en' | 'ar' = i18n.language === 'en' ? 'en' : 'ar';
  const describeType = useProjectTypeDisplay();

  if (productions.length === 0) {
    return (
      <Section title={t('profile.productions.title')}>
        <Text variant="footnote" tone="secondary" style={{ paddingHorizontal: space[4] }}>
          {t('profile.productions.empty')}
        </Text>
      </Section>
    );
  }

  return (
    <ListGroup
      header={t('profile.productions.title')}
      footer={total > 0 ? t('profile.productions.totalCount', { count: total }) : undefined}
    >
      {productions.map((production) => (
        <ListRow
          key={production.projectId}
          title={production.projectTitle}
          subtitle={[
            describeType({ typeKey: production.projectTypeKey, type: production.projectType })
              .label,
            t('profile.productions.talentCount', { count: production.talentCount }),
            cityLabel(production.city, lang),
            formatDayYear(production.lastCompletedAt, lang),
          ]
            .filter(Boolean)
            .join(' · ')}
        />
      ))}
    </ListGroup>
  );
}
