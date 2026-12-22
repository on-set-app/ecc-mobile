import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { ListGroup, Section } from '@/src/design/components';
import { space } from '@/src/design/tokens';
import { modelKinds } from '@/src/lib/profile-tabs';
import {
  digitalsPhotos,
  ProfileSections,
  type HeroPhoto,
  type ProfileBookInput,
  type ProfileSection as SectionId,
} from '@/src/lib/profile-view-model';
import type { TalentPublicView } from '@/src/shared/dto/talent';

import { MeasurementsPanel } from './MeasurementsPanel';
import { PhotoGrid, TagList } from './ProfileBlocks';
import { modelingKindLabel } from './profile-words';

// =============================================================================
// Modeling tab, in the design's panels, with what the API has:
//   Natural digitals       the digitals, three across;
//   Modeling preferences   the model kinds the talent picked, as tags;
//   Measurements           the filled cells.
// Fashion & editorial tiles, experience and runway are not in the API yet.
// =============================================================================

interface Props {
  readonly profile: TalentPublicView;
  readonly input: ProfileBookInput;
  readonly sections: readonly SectionId[];
  readonly onOpenPhoto: (photo: HeroPhoto) => void;
}

export function ModelingTab({ profile, input, sections, onOpenPhoto }: Props) {
  const { t } = useTranslation();

  const render = (section: SectionId) => {
    switch (section) {
      case ProfileSections.Digitals:
        return (
          <Section key={section} title={t('profile.book.naturalDigitals')}>
            <PhotoGrid photos={digitalsPhotos(input)} label={t('profile.modeling.digitalA11y')} onOpen={onOpenPhoto} />
          </Section>
        );
      case ProfileSections.ModelingPreferences:
        return (
          <ListGroup key={section} title={t('profile.book.modelingPreferences')}>
            <View key="kinds" style={{ paddingHorizontal: space[3] + 2, paddingTop: space[2], paddingBottom: space[4] }}>
              <TagList labels={modelKinds(profile.categories).map((kind) => modelingKindLabel(t, kind))} />
            </View>
          </ListGroup>
        );
      case ProfileSections.Measurements:
        return <MeasurementsPanel key={section} input={input} />;
      default:
        return null;
    }
  };

  return <View style={{ gap: space[6] }}>{sections.map(render)}</View>;
}
