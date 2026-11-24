import { Image } from 'expo-image';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { Text } from '@/src/design/components';
import { color, radius, space } from '@/src/design/tokens';
import { formatDuration, PlayGlyph } from '@/src/screens/talent-profile/MediaGallery';

// =============================================================================
// TapePosterTile — a delivered self-tape as a compact poster: thumbnail,
// play mark, duration. Tapping opens the full-screen reel viewer; the tape
// never plays inside the card. Portrait 3:4, because self-tapes are
// phone-recorded.
// =============================================================================

const TILE_WIDTH = 120;
const TILE_ASPECT = 3 / 4;
const PLAY_MARK = 40;

interface Props {
  readonly thumbUrl: string | null;
  readonly durationMs: number | null;
  readonly onPress: () => void;
}

export function TapePosterTile({ thumbUrl, durationMs, onPress }: Props) {
  const { t } = useTranslation();
  const duration = durationMs !== null ? formatDuration(durationMs) : null;

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={
        duration !== null ? t('tape.playWithDurationA11y', { duration }) : t('tape.playA11y')
      }
      style={({ pressed }) => ({
        alignSelf: 'flex-start',
        width: TILE_WIDTH,
        aspectRatio: TILE_ASPECT,
        borderRadius: radius.md,
        overflow: 'hidden',
        backgroundColor: color.slateInk,
        opacity: pressed ? 0.85 : 1,
      })}
    >
      {thumbUrl ? (
        <Image
          source={{ uri: thumbUrl }}
          style={StyleSheet.absoluteFill}
          contentFit="cover"
          cachePolicy="memory-disk"
        />
      ) : null}
      <View
        pointerEvents="none"
        style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center' }]}
      >
        <PlayGlyph size={PLAY_MARK} />
      </View>
      {duration !== null ? (
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            bottom: space[2],
            end: space[2],
            paddingHorizontal: space[2],
            paddingVertical: 1,
            borderRadius: radius.pill,
            backgroundColor: color.scrim.overlay,
          }}
        >
          {/* Timecode: slate data, set in the mono slate style. */}
          <Text variant="slate" compact style={{ color: color.onMedia.primary }}>
            {duration}
          </Text>
        </View>
      ) : null}
    </Pressable>
  );
}
