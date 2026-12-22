import { Image } from 'expo-image';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';

import { Tag, Text } from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { radius, space } from '@/src/design/tokens';
import type { HeroPhoto } from '@/src/lib/profile-view-model';

import { formatDuration, PlayGlyph } from './MediaBadges';

// =============================================================================
// Building blocks of the talent profile's book (the tab content). Titles are
// the design system's Section; the panels and the accordions are ListGroup
// and Disclosure. These are the pieces the design system has no part for:
//   VideoTile  — a 16:9 poster with the round play mark, then the caption
//                row: the video's name leading, "0:42 · Preview" trailing.
//   PhotoGrid  — photos three across (natural photos, digitals); a tap
//                opens one full screen.
//   TagList    — read-only outlined tags (skills, model kinds).
// =============================================================================

const VIDEO_ASPECT = 16 / 9;
const PLAY_SIZE = 56;
const SMALL_PLAY_SIZE = 40;
const GRID_COLUMNS = 3;
/** The design's grid tile: 3 : 4 portrait. */
const GRID_TILE_ASPECT = 3 / 4;
const CAPTION_SEPARATOR = ' · ';

export function VideoTile({
  posterUrl,
  title,
  durationMs,
  onOpen,
  compact = false,
}: {
  readonly posterUrl: string | null;
  /** The caption's leading words ("Introduction video"). */
  readonly title: string;
  readonly durationMs: number | null;
  readonly onOpen: () => void;
  /** Two across (Performance samples): a smaller play mark, the caption under it. */
  readonly compact?: boolean;
}) {
  const { t } = useTranslation();
  const theme = useTheme();
  const meta = [durationMs !== null ? formatDuration(durationMs) : null, t('profile.video.preview')]
    .filter(Boolean)
    .join(CAPTION_SEPARATOR);
  return (
    <Pressable
      onPress={onOpen}
      accessibilityRole="button"
      accessibilityLabel={`${title}, ${meta}`}
      accessibilityHint={t('profile.video.playHint')}
      style={({ pressed }) => ({ gap: space[2], opacity: pressed ? 0.85 : 1 })}
    >
      <View
        style={{
          aspectRatio: compact ? GRID_TILE_ASPECT : VIDEO_ASPECT,
          borderRadius: compact ? radius.media : radius.tile,
          overflow: 'hidden',
          backgroundColor: theme.chip,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        {posterUrl ? (
          <Image
            source={{ uri: posterUrl }}
            style={{ position: 'absolute', width: '100%', height: '100%' }}
            contentFit="cover"
            cachePolicy="memory-disk"
            accessibilityIgnoresInvertColors
          />
        ) : null}
        <PlayGlyph size={compact ? SMALL_PLAY_SIZE : PLAY_SIZE} />
      </View>
      {compact ? (
        <View style={{ gap: 2 }}>
          <Text variant="subhead" weight="600" numberOfLines={2}>
            {title}
          </Text>
          <Text variant="footnote" tone="secondary">
            {meta}
          </Text>
        </View>
      ) : (
        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: space[3] }}>
          <Text variant="subhead" weight="700" style={{ flex: 1 }}>
            {title}
          </Text>
          <Text variant="footnote" tone="secondary">
            {meta}
          </Text>
        </View>
      )}
    </Pressable>
  );
}

/** Two tiles across with the gap taken out of the row. */
export function TwoAcross({ children }: { readonly children: readonly React.ReactNode[] }) {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[3] }}>
      {children.map((child, index) => (
        <View key={index} style={{ width: `${50 - 2}%`, flexGrow: 1, maxWidth: '50%' }}>
          {child}
        </View>
      ))}
    </View>
  );
}

export function PhotoGrid({
  photos,
  label,
  onOpen,
}: {
  readonly photos: readonly HeroPhoto[];
  /** Spoken for each photo ("Natural photo"). */
  readonly label: string;
  readonly onOpen: (photo: HeroPhoto) => void;
}) {
  const theme = useTheme();
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[2] }}>
      {photos.map((photo) => (
        <Pressable
          key={photo.id}
          onPress={() => onOpen(photo)}
          accessibilityRole="imagebutton"
          accessibilityLabel={label}
          style={({ pressed }) => ({
            width: `${100 / GRID_COLUMNS - 2}%`,
            flexGrow: 1,
            maxWidth: `${100 / GRID_COLUMNS}%`,
            aspectRatio: GRID_TILE_ASPECT,
            borderRadius: radius.media,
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
        </Pressable>
      ))}
    </View>
  );
}

export function TagList({ labels }: { readonly labels: readonly string[] }) {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[2] }}>
      {labels.map((label, index) => (
        <Tag key={`${label}-${index}`} label={label} variant="outline" size="md" />
      ))}
    </View>
  );
}

/**
 * Measurements, three cells across inside their panel: the label over the
 * value. Each cell is one element for a screen reader ("Chest, 94 cm").
 */
export function MeasurementCells({ cells }: { readonly cells: readonly { key: string; label: string; value: string }[] }) {
  const theme = useTheme();
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[2], padding: space[3] + 2, paddingTop: space[2] }}>
      {cells.map((cell) => (
        <View
          key={cell.key}
          accessible
          accessibilityLabel={`${cell.label}, ${cell.value}`}
          style={{
            width: `${100 / GRID_COLUMNS - 3}%`,
            flexGrow: 1,
            maxWidth: `${100 / GRID_COLUMNS}%`,
            minHeight: 56,
            borderRadius: radius.sm,
            backgroundColor: theme.chip,
            paddingHorizontal: space[2],
            paddingVertical: space[2],
            gap: 2,
          }}
        >
          <Text variant="footnote" tone="secondary">
            {cell.label}
          </Text>
          <Text variant="rowTitle" tabular>
            {cell.value}
          </Text>
        </View>
      ))}
    </View>
  );
}
