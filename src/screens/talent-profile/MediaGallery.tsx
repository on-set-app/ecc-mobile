import { Image } from 'expo-image';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, View, useWindowDimensions } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { Text } from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { color, MIN_TOUCH_TARGET, radius, space } from '@/src/design/tokens';
import { FRESHNESS_BADGE_MIN_MONTHS, photoAgeMonths } from '@/src/lib/freshness';
import type { MediaAssetView } from '@/src/shared/dto/media';

import {
  GALLERY_COLUMNS,
  GALLERY_INITIAL_COUNT,
  GALLERY_TILE_ASPECT,
} from './constants';
import { Section } from './ProfileSections';

// =============================================================================
// MediaGallery — the "Photos" section: a 3-column grid of portrait 3:4
// tiles, photos + videos interleaved in the talent's chosen order. Six
// tiles show initially, then a plain "Show all (N)" text action in the
// section heading (curation cap — Spotlight/Hinge pattern). Rendered
// as plain mapped rows: max 15 items, so no nested virtualized list
// inside the profile ScrollView.
//
// Video tiles show the client-generated poster (thumbUrl), a centered
// play glyph, and an m:ss duration badge.
// =============================================================================

interface Props {
  readonly media: MediaAssetView[];
  readonly onOpen: (index: number) => void;
}

export function MediaGallery({ media, onOpen }: Props) {
  const { t } = useTranslation();
  const { width } = useWindowDimensions();
  const [expanded, setExpanded] = useState(false);

  if (media.length === 0) return null;

  const gap = space[1];
  // The profile body carries the 16 screen margin; tiles fill what is left.
  const horizontalPadding = space[4];
  const tileWidth =
    (width - horizontalPadding * 2 - gap * (GALLERY_COLUMNS - 1)) / GALLERY_COLUMNS;
  const tileHeight = tileWidth / GALLERY_TILE_ASPECT;

  const visible = expanded ? media : media.slice(0, GALLERY_INITIAL_COUNT);
  const hiddenCount = media.length - visible.length;

  return (
    <Section
      title={t('profile.sections.photos')}
      trailing={
        hiddenCount > 0 ? (
          <Pressable
            onPress={() => setExpanded(true)}
            accessibilityRole="button"
            style={({ pressed }) => ({
              minHeight: MIN_TOUCH_TARGET,
              justifyContent: 'center',
              opacity: pressed ? 0.6 : 1,
            })}
          >
            <Text variant="footnote" tone="accent">
              {t('profile.gallery.showAll', { count: media.length })}
            </Text>
          </Pressable>
        ) : undefined
      }
    >
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap }}>
        {visible.map((item, index) => (
          <MediaTile
            key={item.id}
            item={item}
            width={tileWidth}
            height={tileHeight}
            onPress={() => onOpen(index)}
          />
        ))}
      </View>
    </Section>
  );
}

function MediaTile({
  item,
  width,
  height,
  onPress,
}: {
  item: MediaAssetView;
  width: number;
  height: number;
  onPress: () => void;
}) {
  const { t } = useTranslation();
  const theme = useTheme();
  const isVideo = item.kind === 'VIDEO';
  const posterUri = isVideo ? item.thumbUrl : item.url;
  // Freshness v1 (Phase 4): photo age badge at ≥6 months, photos only.
  const ageMonths = isVideo ? 0 : photoAgeMonths(item.capturedAt, item.createdAt);

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="imagebutton"
      accessibilityLabel={
        isVideo
          ? t('profile.gallery.videoTileA11y', { defaultValue: 'Play video' })
          : t('profile.gallery.photoTileA11y', { defaultValue: 'View photo' })
      }
      style={({ pressed }) => ({
        width,
        height,
        borderRadius: radius.md,
        overflow: 'hidden',
        backgroundColor: theme.chip,
        opacity: pressed ? 0.85 : 1,
      })}
    >
      {posterUri ? (
        <Image
          source={{ uri: posterUri }}
          style={{ width: '100%', height: '100%' }}
          contentFit="cover"
          cachePolicy="memory-disk"
          transition={150}
        />
      ) : null}
      {isVideo ? (
        <>
          <View
            style={{
              position: 'absolute',
              top: 0,
              left: 0,
              right: 0,
              bottom: 0,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <PlayGlyph size={Math.min(34, width * 0.32)} />
          </View>
          {item.durationMs !== null ? (
            <View
              style={{
                position: 'absolute',
                bottom: 4,
                end: 4,
                paddingHorizontal: 6,
                paddingVertical: 1,
                borderRadius: radius.pill,
                backgroundColor: color.scrim.overlay,
              }}
            >
              <Text variant="caption" compact style={{ color: color.onMedia.primary }}>
                {formatDuration(item.durationMs)}
              </Text>
            </View>
          ) : null}
        </>
      ) : null}
      {!isVideo && ageMonths >= FRESHNESS_BADGE_MIN_MONTHS ? (
        <AgeBadge months={ageMonths} />
      ) : null}
    </Pressable>
  );
}

/**
 * "Nmo" freshness overlay for photo tiles — dark pill at a logical corner
 * (flips in RTL). Defaults to bottom-start; the GalleryManager passes
 * other corners where that spot hosts the reorder controls.
 */
export function AgeBadge({
  months,
  position = { bottom: 4, start: 4 },
}: {
  months: number;
  position?: { top?: number; bottom?: number; start?: number; end?: number };
}) {
  const { t } = useTranslation();
  return (
    <View
      pointerEvents="none"
      style={{
        position: 'absolute',
        ...position,
        paddingHorizontal: 6,
        paddingVertical: 1,
        borderRadius: radius.pill,
        backgroundColor: color.scrim.overlay,
      }}
    >
      <Text variant="caption" compact style={{ color: color.onMedia.primary }}>
        {t('profile.gallery.ageBadge', { defaultValue: '{{count}} months old', count: months })}
      </Text>
    </View>
  );
}

export function PlayGlyph({ size }: { size: number }) {
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: color.scrim.overlay,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Svg width={size * 0.5} height={size * 0.5} viewBox="0 0 24 24" fill="none">
        <Path d="M8 5.5 L18.5 12 L8 18.5 Z" fill={color.onMedia.primary} />
      </Svg>
    </View>
  );
}

export function formatDuration(durationMs: number): string {
  const totalSeconds = Math.round(durationMs / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
}
