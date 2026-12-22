import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { ListGroup, ListRow, Section } from '@/src/design/components';
import { space } from '@/src/design/tokens';
import { toLocaleChoice } from '@/src/i18n/direction';
import { isolate } from '@/src/lib/bidi';
import { joinList } from '@/src/lib/date-format';
import {
  commercialSkills,
  naturalPhotos,
  ProfileSections,
  recentBrandRows,
  type HeroPhoto,
  type ProfileBookInput,
  type ProfileSection as SectionId,
} from '@/src/lib/profile-view-model';

import { MeasurementsPanel } from './MeasurementsPanel';
import { PhotoGrid, TagList } from './ProfileBlocks';
import {
  brandCategoryLabel,
  designValueLabel,
  designValuesLabel,
  lookChangeLabel,
  notOpenToLabel,
  yearMonthLabel,
} from './profile-words';

// =============================================================================
// Commercial tab, in the design's panels, with what the API has:
//   Natural digitals  the natural photos, three across;
//   Commercial skills the commercial specializations as tags, then
//                     Experience, On-camera speaking, Preferred industries
//                     and what they make as a content creator (B9);
//   Commercial details  brands in the last 12 months (category · month, the
//                       brand only where the payload has it), the look
//                       changes accepted and what they are not open to;
//   Measurements      the filled cells.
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
      case ProfileSections.CommercialSkills: {
        const skills = commercialSkills(input);
        return (
          <ListGroup key={section} title={t('profileFields.rows.commercialSkills')}>
            {skills.specializations.length > 0 ? (
              <View key="tags" style={{ paddingHorizontal: space[3] + 2, paddingTop: space[2], paddingBottom: space[4] }}>
                <TagList labels={skills.specializations.map((value) => designValueLabel(t, 'specialization', value))} />
              </View>
            ) : null}
            {skills.experience !== null ? (
              <ListRow
                key="experience"
                kind="fact"
                title={t('profileFields.rows.experience')}
                value={designValueLabel(t, 'experienceLevel', skills.experience)}
              />
            ) : null}
            {skills.onCameraSpeaking !== null ? (
              <ListRow
                key="onCamera"
                kind="fact"
                title={t('profileFields.rows.onCameraSpeaking')}
                value={skills.onCameraSpeaking ? t('profile.book.yes') : t('profile.book.no')}
              />
            ) : null}
            {skills.industries.length > 0 ? (
              <ListRow
                key="industries"
                kind="fact"
                title={t('profileFields.rows.industries')}
                value={designValuesLabel(t, 'industry', skills.industries, lang)}
              />
            ) : null}
            {skills.contentTypes.length > 0 ? (
              <ListRow
                key="contentTypes"
                kind="fact"
                title={t('profileFields.rows.contentCreator')}
                value={designValuesLabel(t, 'contentType', skills.contentTypes, lang)}
              />
            ) : null}
          </ListGroup>
        );
      }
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
