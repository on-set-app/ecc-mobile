import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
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
  ProfileSections,
  type HeroPhoto,
  type MeasurementRow,
  type ProfileMode,
  type ProfileSection as SectionId,
  type ProfileViewInput,
} from '@/src/lib/profile-view-model';
import type { TalentPublicView } from '@/src/shared/dto/talent';

import { AddValue, InfoPills, ProfileCard, ProfileSection } from './ProfileBlocks';
import { PROFILE_EDIT_ROUTE, PROFILE_GALLERY_ROUTE, PROFILE_HUB_ROUTE } from './profile-routes';
import { categoryLabel, measurementTitle, measurementValue } from './profile-words';

// =============================================================================
// Modeling tab (ProfileModeling board), with today's data: "What you model"
// (the talent's model kinds), Digitals (DIGITALS photos, 2 across; the
// owner's dashed "Add" tile while the slot is empty) and Measurements
// (height, clothing, shoe; the owner's empty rows say "Add"). The ready card
// and the chest / waist / hips rows join when the contract sends
// readiness.modeling and chestCm / waistCm / hipsCm.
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
}

/** Where an empty measurement is filled in: height in the editor, sizes in the hub. */
function measurementRoute(row: MeasurementRow): string {
  return row.key === 'height' ? PROFILE_EDIT_ROUTE : PROFILE_HUB_ROUTE;
}

export function ModelingTab({ profile, input, mode, sections, onOpenPhoto }: Props) {
  const { t, i18n } = useTranslation();
  const lang = toLocaleChoice(i18n.language);
  const router = useRouter();
  const owner = mode === 'owner';
  const edit = (title: string, route: string | typeof PROFILE_GALLERY_ROUTE) =>
    owner
      ? {
          onPress: () => router.push(route as never),
          accessibilityLabel: t('profile.editSectionA11y', { section: title }),
        }
      : undefined;

  const render = (section: SectionId): ReactNode => {
    switch (section) {
      case ProfileSections.ModelKinds: {
        const title = owner ? t('profile.sections.modelKinds') : t('profile.sections.modelKindsViewer');
        return (
          <ProfileSection key={section} title={title} edit={edit(title, PROFILE_EDIT_ROUTE)}>
            <ProfileCard>
              <InfoPills
                labels={modelKinds(profile.categories).map((kind) => categoryLabel(t, kind))}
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
        const notes = [
          owner ? t('profile.modeling.digitalsHint') : null,
          taken !== null ? t('profile.modeling.digitalsTaken', { month: formatMonthYear(taken, lang) }) : null,
        ].filter(Boolean);
        return (
          <ProfileSection
            key={section}
            title={title}
            edit={photos.length > 0 ? edit(title, PROFILE_GALLERY_ROUTE) : undefined}
          >
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[2] }}>
              {tiles.map((tile) =>
                tile.kind === 'photo' ? (
                  <DigitalTile key={tile.photo.id} photo={tile.photo} onOpen={onOpenPhoto} />
                ) : (
                  <AddDigitalTile key="add" onPress={() => router.push(PROFILE_GALLERY_ROUTE as never)} />
                ),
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
          <ProfileSection key={section} title={title} edit={edit(title, PROFILE_HUB_ROUTE)}>
            <ListGroup>
              {measurementRows(input, mode).map((row) => {
                const value = measurementValue(t, row);
                const rowTitle = measurementTitle(t, row);
                return value !== null || !owner ? (
                  <ListRow key={row.key} kind="fact" title={rowTitle} value={value ?? undefined} />
                ) : (
                  <ListRow
                    key={row.key}
                    kind="fact"
                    title={rowTitle}
                    trailing={<AddValue />}
                    accessibilityLabel={t('profile.measure.addA11y', { field: rowTitle })}
                    onPress={() => router.push(measurementRoute(row) as never)}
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
