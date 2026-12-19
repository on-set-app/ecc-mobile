import { Image } from 'expo-image';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';

import { ListGroup, ListRow, OverlayChip, Text } from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { radius, space } from '@/src/design/tokens';
import { toLocaleChoice } from '@/src/i18n/direction';
import { isolate } from '@/src/lib/bidi';
import { formatMonthYear } from '@/src/lib/date-format';
import {
  answeredNone,
  naturalPhotos,
  ProfileEditTargets,
  ProfileSections,
  readinessCard,
  recentBrandRows,
  type HeroPhoto,
  type ProfileEditHandler,
  type ProfileEditTarget,
  type ProfileMode,
  type ProfileSection as SectionId,
  type ProfileViewInput,
} from '@/src/lib/profile-view-model';
import type { TalentPublicView } from '@/src/shared/dto/talent';

import { EmptyPrompt, InfoPills, ProfileCard, ProfileSection } from './ProfileBlocks';
import { ProfileReadinessCard } from './ProfileReadinessCard';
import { brandCategoryLabel, lookChangeLabel, notOpenToLabel, yearMonthLabel } from './profile-words';

// =============================================================================
// Commercial tab (ProfileCommercial board): the owner's ready card, Natural
// photos (3 across, each with its month on the photo), "Brands in the last
// 12 months" (category · month, the brand name only where the payload has
// it) with the footnote on what producers see, "Look changes I accept" and
// "Not open to". The owner gets an empty state for each section the server
// can store (and "none" once they answered none); a producer only what is
// filled in.
// =============================================================================

const NATURAL_COLUMNS = 3;
/** Board tile: ~114 wide, 140 high. */
const NATURAL_TILE_ASPECT = 114 / 140;
const BRAND_SEPARATOR = ' · ';

interface Props {
  readonly profile: TalentPublicView;
  readonly input: ProfileViewInput;
  readonly mode: ProfileMode;
  readonly sections: readonly SectionId[];
  readonly onOpenPhoto: (photo: HeroPhoto) => void;
  readonly onEdit: ProfileEditHandler;
}

export function CommercialTab({ profile, input, mode, sections, onOpenPhoto, onEdit }: Props) {
  const { t, i18n } = useTranslation();
  const lang = toLocaleChoice(i18n.language);
  const owner = mode === 'owner';
  const editAction = (title: string, target: ProfileEditTarget) => {
    const onPress = owner ? onEdit(target) : undefined;
    return onPress ? { onPress, accessibilityLabel: t('profile.editSectionA11y', { section: title }) } : undefined;
  };
  /** The owner's "none" answer, as a quiet line in a card. */
  const noneCard = (text: string) => (
    <ProfileCard>
      <Text variant="callout" tone="secondary">
        {text}
      </Text>
    </ProfileCard>
  );

  const render = (section: SectionId): ReactNode => {
    switch (section) {
      case ProfileSections.Readiness: {
        const card = readinessCard(input, 'COMMERCIAL', mode);
        return card ? <ProfileReadinessCard key={section} card={card} onEdit={onEdit} /> : null;
      }
      case ProfileSections.NaturalPhotos: {
        const title = t('profile.sections.naturalPhotos');
        const photos = naturalPhotos(input);
        return (
          <ProfileSection
            key={section}
            title={title}
            edit={photos.length > 0 ? editAction(title, ProfileEditTargets.NaturalPhotos) : undefined}
          >
            {photos.length > 0 ? (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[2] }}>
                {photos.map((photo) => (
                  <NaturalTile key={photo.id} photo={photo} onOpen={onOpenPhoto} />
                ))}
              </View>
            ) : (
              <EmptyPrompt
                message={t('profile.empty.naturalPhotos')}
                actionLabel={t('profile.add.naturalPhotos')}
                onPress={onEdit(ProfileEditTargets.NaturalPhotos)}
              />
            )}
          </ProfileSection>
        );
      }
      case ProfileSections.RecentBrands: {
        const title = t('profile.sections.recentBrands');
        const rows = recentBrandRows(input);
        const footnote = owner ? t('profile.recentBrands.footnoteOwner') : t('profile.recentBrands.footnoteViewer');
        const none = answeredNone(input, 'recentBrands', rows);
        return (
          <ProfileSection
            key={section}
            title={title}
            edit={rows.length > 0 || none ? editAction(title, ProfileEditTargets.RecentBrands) : undefined}
          >
            {rows.length > 0 ? (
              <ListGroup footer={footnote}>
                {rows.map((row, index) => (
                  <ListRow
                    key={`${row.category}-${row.month}-${index}`}
                    kind="fact"
                    title={[brandCategoryLabel(row.category, lang), row.brand !== null ? isolate(row.brand) : null]
                      .filter(Boolean)
                      .join(BRAND_SEPARATOR)}
                    value={yearMonthLabel(row.month, lang)}
                  />
                ))}
              </ListGroup>
            ) : none ? (
              noneCard(t('profile.recentBrands.none'))
            ) : (
              <EmptyPrompt
                message={t('profile.empty.recentBrands')}
                actionLabel={t('profile.add.recentBrands')}
                onPress={onEdit(ProfileEditTargets.RecentBrands)}
              />
            )}
          </ProfileSection>
        );
      }
      case ProfileSections.LookChanges: {
        const title = t('profile.sections.lookChanges');
        const labels = profile.lookChanges.map((value) => lookChangeLabel(t, value, lang));
        // Saved with nothing picked: an answer ("none"), not a gap.
        const none = answeredNone(input, 'lookChanges', profile.lookChanges);
        return (
          <ProfileSection
            key={section}
            title={title}
            edit={labels.length > 0 || none ? editAction(title, ProfileEditTargets.LookChanges) : undefined}
          >
            {labels.length > 0 ? (
              <ProfileCard>
                <InfoPills labels={labels} tone="accent" />
              </ProfileCard>
            ) : none ? (
              noneCard(t('profile.lookChanges.none'))
            ) : (
              <EmptyPrompt
                message={t('profile.empty.lookChanges')}
                actionLabel={t('profile.add.lookChanges')}
                onPress={onEdit(ProfileEditTargets.LookChanges)}
              />
            )}
          </ProfileSection>
        );
      }
      case ProfileSections.NotOpenTo: {
        const title = t('profile.sections.notOpenTo');
        const values = input.notOpenTo ?? [];
        const none = answeredNone(input, 'notOpenTo', values);
        return (
          <ProfileSection
            key={section}
            title={title}
            edit={values.length > 0 || none ? editAction(title, ProfileEditTargets.NotOpenTo) : undefined}
          >
            {values.length > 0 ? (
              <ProfileCard>
                <InfoPills labels={values.map((value) => notOpenToLabel(value, lang))} />
              </ProfileCard>
            ) : none ? (
              noneCard(t('profile.notOpenTo.none'))
            ) : (
              <EmptyPrompt
                message={t('profile.empty.notOpenTo')}
                actionLabel={t('profile.add.notOpenTo')}
                onPress={onEdit(ProfileEditTargets.NotOpenTo)}
              />
            )}
          </ProfileSection>
        );
      }
      default:
        return null;
    }
  };

  return <View style={{ gap: space[6] }}>{sections.map(render)}</View>;
}

/** One natural photo, its month on a chip over the photo; a tap opens it full screen. */
function NaturalTile({ photo, onOpen }: { readonly photo: HeroPhoto; readonly onOpen: (photo: HeroPhoto) => void }) {
  const { t, i18n } = useTranslation();
  const lang = toLocaleChoice(i18n.language);
  const theme = useTheme(lang);
  const month = photo.capturedAt !== null ? formatMonthYear(photo.capturedAt, lang) : null;
  const label = t('profile.commercial.naturalA11y');
  return (
    <Pressable
      onPress={() => onOpen(photo)}
      accessibilityRole="imagebutton"
      accessibilityLabel={month !== null ? `${label}, ${month}` : label}
      style={({ pressed }) => ({
        flexBasis: `${100 / NATURAL_COLUMNS - 2}%`,
        flexGrow: 0,
        aspectRatio: NATURAL_TILE_ASPECT,
        borderRadius: radius.md,
        overflow: 'hidden',
        backgroundColor: theme.chip,
        opacity: pressed ? 0.85 : 1,
      })}
    >
      <Image
        source={{ uri: photo.url }}
        style={{ width: '100%', height: '100%' }}
        contentFit="cover"
        cachePolicy="memory-disk"
        accessibilityIgnoresInvertColors
      />
      {month !== null ? (
        <View pointerEvents="none" style={{ position: 'absolute', start: space[2], bottom: space[2], end: space[2] }}>
          <OverlayChip label={month} style={{ alignSelf: 'flex-start', maxWidth: '100%' }} />
        </View>
      ) : null}
    </Pressable>
  );
}
