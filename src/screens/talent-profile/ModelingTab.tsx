import { Image } from 'expo-image';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { ListGroup, ListRow, Text } from '@/src/design/components';
import { PlusGlyph } from '@/src/design/icons/glyphs';
import { useTheme } from '@/src/design/theme';
import { radius, space } from '@/src/design/tokens';
import { toLocaleChoice } from '@/src/i18n/direction';
import { formatMonthYear } from '@/src/lib/date-format';
import { modelKinds } from '@/src/lib/profile-tabs';
import {
  digitalsTiles,
  measurementRows,
  photosFromDate,
  ProfileEditTargets,
  ProfileSections,
  readinessCard,
  type HeroPhoto,
  type MeasurementRow,
  type ProfileEditHandler,
  type ProfileEditTarget,
  type ProfileMode,
  type ProfileSection as SectionId,
  type ProfileViewInput,
} from '@/src/lib/profile-view-model';
import type { TalentPublicView } from '@/src/shared/dto/talent';

import { AddValue, InfoPills, ProfileCard, ProfileSection } from './ProfileBlocks';
import { ProfileReadinessCard } from './ProfileReadinessCard';
import { measurementTitle, measurementValue, modelingKindLabel } from './profile-words';

// =============================================================================
// Modeling tab (ProfileModeling board): the owner's ready card, "What you
// model" (the talent's model kinds), Digitals (2 across, up to 4; the
// owner's dashed "Add" tile while the grid is not full) and Measurements
// (height, chest, waist, hips, clothing, shoe; the owner's empty rows say
// "Add" in amber, a producer sees the filled rows only).
// =============================================================================

const DIGITAL_COLUMNS = 2;
/** Board tile: 175 wide, 170 high. */
const DIGITAL_TILE_ASPECT = 175 / 170;
const ADD_GLYPH_SIZE = 20;

interface Props {
  readonly profile: TalentPublicView;
  readonly input: ProfileViewInput;
  readonly mode: ProfileMode;
  readonly sections: readonly SectionId[];
  readonly onOpenPhoto: (photo: HeroPhoto) => void;
  readonly onEdit: ProfileEditHandler;
}

/**
 * Where an empty measurement is filled in: height in the profile editor,
 * clothing and shoe with the sizes, chest / waist / hips as measurements.
 */
function measurementTarget(row: MeasurementRow): ProfileEditTarget {
  switch (row.key) {
    case 'height':
      return ProfileEditTargets.Height;
    case 'clothing':
    case 'shoe':
      return ProfileEditTargets.Sizes;
    default:
      return ProfileEditTargets.Measurements;
  }
}

export function ModelingTab({ profile, input, mode, sections, onOpenPhoto, onEdit }: Props) {
  const { t, i18n } = useTranslation();
  const lang = toLocaleChoice(i18n.language);
  const owner = mode === 'owner';
  const edit = (title: string, target: ProfileEditTarget) => {
    const onPress = owner ? onEdit(target) : undefined;
    return onPress ? { onPress, accessibilityLabel: t('profile.editSectionA11y', { section: title }) } : undefined;
  };

  const render = (section: SectionId): ReactNode => {
    switch (section) {
      case ProfileSections.Readiness: {
        const card = readinessCard(input, 'MODELING', mode);
        return card ? <ProfileReadinessCard key={section} card={card} onEdit={onEdit} /> : null;
      }
      case ProfileSections.ModelKinds: {
        const title = owner ? t('profile.sections.modelKinds') : t('profile.sections.modelKindsViewer');
        return (
          <ProfileSection key={section} title={title} edit={edit(title, ProfileEditTargets.WorkTypes)}>
            <ProfileCard>
              <InfoPills
                labels={modelKinds(profile.categories).map((kind) => modelingKindLabel(t, kind))}
                tone="accent"
              />
            </ProfileCard>
          </ProfileSection>
        );
      }
      case ProfileSections.Digitals: {
        const title = t('profile.sections.digitals');
        const tiles = digitalsTiles(input, mode);
        const photos = tiles.flatMap((tile) => (tile.kind === 'photo' ? [tile.photo] : []));
        const taken = photosFromDate(photos);
        const addDigital = onEdit(ProfileEditTargets.Digitals);
        const notes = [
          owner ? t('profile.modeling.digitalsHint') : null,
          taken !== null ? t('profile.modeling.digitalsTaken', { month: formatMonthYear(taken, lang) }) : null,
        ].filter(Boolean);
        return (
          <ProfileSection
            key={section}
            title={title}
            edit={photos.length > 0 ? edit(title, ProfileEditTargets.Digitals) : undefined}
          >
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[2] }}>
              {tiles.map((tile) =>
                tile.kind === 'photo' ? (
                  <DigitalTile key={tile.photo.id} photo={tile.photo} onOpen={onOpenPhoto} />
                ) : addDigital ? (
                  <AddDigitalTile key="add" onPress={addDigital} />
                ) : null,
              )}
            </View>
            {notes.length > 0 ? (
              <Text variant="subhead" tone="secondary">
                {notes.join(' ')}
              </Text>
            ) : null}
          </ProfileSection>
        );
      }
      case ProfileSections.Measurements: {
        const title = t('profile.sections.measurements');
        return (
          // The section's Edit opens the sizes (the hub also holds the look); an
          // empty chest, waist or hips row opens their own sheet.
          <ProfileSection key={section} title={title} edit={edit(title, ProfileEditTargets.Sizes)}>
            <ListGroup>
              {measurementRows(input, mode).map((row) => {
                const value = measurementValue(t, row);
                const rowTitle = measurementTitle(t, row);
                const add = owner && value === null ? onEdit(measurementTarget(row)) : undefined;
                return !add ? (
                  <ListRow key={row.key} kind="fact" title={rowTitle} value={value ?? undefined} />
                ) : (
                  <ListRow
                    key={row.key}
                    kind="fact"
                    title={rowTitle}
                    trailing={<AddValue />}
                    accessibilityLabel={t('profile.measure.addA11y', { field: rowTitle })}
                    onPress={add}
                  />
                );
              })}
            </ListGroup>
          </ProfileSection>
        );
      }
      default:
        return null;
    }
  };

  return <View style={{ gap: space[6] }}>{sections.map(render)}</View>;
}

/** Two tiles across, the gap between them taken out of the row. */
const tileBox = {
  flexBasis: `${100 / DIGITAL_COLUMNS - 2}%`,
  flexGrow: 1,
  maxWidth: `${100 / DIGITAL_COLUMNS}%`,
  aspectRatio: DIGITAL_TILE_ASPECT,
  borderRadius: radius.md,
  overflow: 'hidden',
} as const;

function DigitalTile({ photo, onOpen }: { readonly photo: HeroPhoto; readonly onOpen: (photo: HeroPhoto) => void }) {
  const { t } = useTranslation();
  const theme = useTheme();
  return (
    <Pressable
      onPress={() => onOpen(photo)}
      accessibilityRole="imagebutton"
      accessibilityLabel={t('profile.modeling.digitalA11y')}
      style={({ pressed }) => [tileBox, { backgroundColor: theme.chip, opacity: pressed ? 0.85 : 1 }]}
    >
      <Image
        source={{ uri: photo.url }}
        style={{ width: '100%', height: '100%' }}
        contentFit="cover"
        cachePolicy="memory-disk"
        accessibilityIgnoresInvertColors
      />
    </Pressable>
  );
}

function AddDigitalTile({ onPress }: { readonly onPress: () => void }) {
  const { t } = useTranslation();
  const theme = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={t('profile.next.digitals')}
      style={({ pressed }) => [
        tileBox,
        {
          borderWidth: StyleSheet.hairlineWidth * 3,
          borderStyle: 'dashed',
          borderColor: theme.borderControl,
          backgroundColor: pressed ? theme.pressedFill : 'transparent',
          alignItems: 'center',
          justifyContent: 'center',
          gap: space[2],
          padding: space[3],
        },
      ]}
    >
      <PlusGlyph size={ADD_GLYPH_SIZE} color={theme.text.secondary} />
      <Text variant="label" tone="secondary" align="center">
        {t('profile.next.digitals')}
      </Text>
    </Pressable>
  );
}
