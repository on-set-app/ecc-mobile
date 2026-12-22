import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { ListGroup, ListRow, Section } from '@/src/design/components';
import { space } from '@/src/design/tokens';
import { toLocaleChoice } from '@/src/i18n/direction';
import { modelKinds } from '@/src/lib/profile-tabs';
import {
  digitalsPhotos,
  modelingDetails,
  ProfileSections,
  type HeroPhoto,
  type ProfileBookInput,
  type ProfileSection as SectionId,
} from '@/src/lib/profile-view-model';
import type { TalentPublicView } from '@/src/shared/dto/talent';

import { MeasurementsPanel } from './MeasurementsPanel';
import { PhotoGrid, TagList } from './ProfileBlocks';
import { designValueLabel, designValuesLabel, modelingKindLabel } from './profile-words';

// =============================================================================
// Modeling tab, in the design's panels, with what the API has:
//   Natural digitals       the digitals, three across;
//   Modeling preferences   the model kinds the talent picked, as tags, then
//                          Preferences and Experience (B9) when answered;
//   Measurements           the filled cells.
// Fashion & editorial tiles and runway are not in the API yet.
// =============================================================================

interface Props {
  readonly profile: TalentPublicView;
  readonly input: ProfileBookInput;
  readonly sections: readonly SectionId[];
  readonly onOpenPhoto: (photo: HeroPhoto) => void;
}

export function ModelingTab({ profile, input, sections, onOpenPhoto }: Props) {
  const { t, i18n } = useTranslation();
  const lang = toLocaleChoice(i18n.language);

  const render = (section: SectionId) => {
    switch (section) {
      case ProfileSections.Digitals:
        return (
          <Section key={section} title={t('profile.book.naturalDigitals')}>
            <PhotoGrid photos={digitalsPhotos(input)} label={t('profile.modeling.digitalA11y')} onOpen={onOpenPhoto} />
          </Section>
        );
      case ProfileSections.ModelingPreferences: {
        const kinds = modelKinds(profile.categories);
        const details = modelingDetails(input);
        return (
          <ListGroup key={section} title={t('profile.book.modelingPreferences')}>
            {kinds.length > 0 ? (
              <View key="kinds" style={{ paddingHorizontal: space[3] + 2, paddingTop: space[2], paddingBottom: space[4] }}>
                <TagList labels={kinds.map((kind) => modelingKindLabel(t, kind))} />
              </View>
            ) : null}
            {details.preferences.length > 0 ? (
              <ListRow
                key="preferences"
                kind="fact"
                title={t('profileFields.rows.preferences')}
                value={designValuesLabel(t, 'modelingPreference', details.preferences, lang)}
              />
            ) : null}
            {details.experience !== null ? (
              <ListRow
                key="experience"
                kind="fact"
                title={t('profileFields.rows.experience')}
                value={designValueLabel(t, 'experienceLevel', details.experience)}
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
