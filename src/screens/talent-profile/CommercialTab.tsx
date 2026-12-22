import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { ListGroup, ListRow, Section } from '@/src/design/components';
import { space } from '@/src/design/tokens';
import { toLocaleChoice } from '@/src/i18n/direction';
import { isolate } from '@/src/lib/bidi';
import { joinList } from '@/src/lib/date-format';
import {
  naturalPhotos,
  ProfileSections,
  recentBrandRows,
  type HeroPhoto,
  type ProfileBookInput,
  type ProfileSection as SectionId,
} from '@/src/lib/profile-view-model';

import { MeasurementsPanel } from './MeasurementsPanel';
import { PhotoGrid } from './ProfileBlocks';
import { brandCategoryLabel, lookChangeLabel, notOpenToLabel, yearMonthLabel } from './profile-words';

// =============================================================================
// Commercial tab, in the design's panels, with what the API has:
//   Natural digitals  the natural photos, three across;
//   Commercial details  brands in the last 12 months (category · month, the
//                       brand only where the payload has it), the look
//                       changes accepted and what they are not open to;
//   Measurements      the filled cells.
// Commercial skills, experience and industries are not in the API yet.
// =============================================================================

const BRAND_SEPARATOR = ' · ';

interface Props {
  readonly input: ProfileBookInput;
  readonly sections: readonly SectionId[];
  readonly onOpenPhoto: (photo: HeroPhoto) => void;
}

export function CommercialTab({ input, sections, onOpenPhoto }: Props) {
  const { t, i18n } = useTranslation();
  const lang = toLocaleChoice(i18n.language);

  const render = (section: SectionId) => {
    switch (section) {
      case ProfileSections.NaturalPhotos:
        return (
          <Section key={section} title={t('profile.book.naturalDigitals')}>
            <PhotoGrid
              photos={naturalPhotos(input)}
              label={t('profile.commercial.naturalA11y')}
              onOpen={onOpenPhoto}
            />
          </Section>
        );
      case ProfileSections.CommercialDetails: {
        const brands = recentBrandRows(input);
        const lookChanges = input.lookChanges.map((value) => lookChangeLabel(t, value, lang));
        const notOpenTo = (input.notOpenTo ?? []).map((value) => notOpenToLabel(value, lang));
        return (
          <ListGroup key={section} title={t('profile.book.commercialDetails')}>
            {brands.map((row, index) => (
              <ListRow
                key={`brand-${row.category}-${row.month}-${index}`}
                kind="fact"
                title={[brandCategoryLabel(row.category, lang), row.brand !== null ? isolate(row.brand) : null]
                  .filter(Boolean)
                  .join(BRAND_SEPARATOR)}
                value={yearMonthLabel(row.month, lang)}
              />
            ))}
            {lookChanges.length > 0 ? (
              <ListRow
                key="lookChanges"
                kind="fact"
                title={t('profile.book.lookChanges')}
                value={joinList(lookChanges, lang)}
              />
            ) : null}
            {notOpenTo.length > 0 ? (
              <ListRow
                key="notOpenTo"
                kind="fact"
                title={t('profile.book.notOpenTo')}
                value={joinList(notOpenTo, lang)}
              />
            ) : null}
          </ListGroup>
        );
      }
      case ProfileSections.Measurements:
        return <MeasurementsPanel key={section} input={input} />;
      default:
        return null;
    }
  };

  return <View style={{ gap: space[6] }}>{sections.map(render)}</View>;
}
