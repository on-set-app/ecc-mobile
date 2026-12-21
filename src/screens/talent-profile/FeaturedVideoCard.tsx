import { Image } from 'expo-image';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';

import { DisclosureChevron, Text } from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { radius, space } from '@/src/design/tokens';
import { toLocaleChoice } from '@/src/i18n/direction';
import type { MediaAssetView } from '@/src/shared/dto/media';

import { formatDuration, PlayGlyph } from './MediaBadges';

// =============================================================================
// FeaturedVideoCard — one video with its own section: the showreel (Acting)
// and the introduction video (Overview). Poster with the play mark, a title,
// and "1:58 · Uploaded Oct 2026"; a tap plays it full screen.
// =============================================================================

const THUMB_WIDTH = 112;
const THUMB_HEIGHT = 64;
const PLAY_SIZE = 30;
const SEPARATOR = ' · ';

interface Props {
  readonly asset: MediaAssetView;
  readonly title: string;
  /** After the length: "Uploaded Oct 2026", or the bare month. */
  readonly dateLine: string;
  readonly playHint: string;
  readonly onOpen: () => void;
}

export function FeaturedVideoCard({ asset, title, dateLine, playHint, onOpen }: Props) {
  const { i18n } = useTranslation();
  const theme = useTheme(toLocaleChoice(i18n.language));
  const subtitle = [asset.durationMs !== null ? formatDuration(asset.durationMs) : null, dateLine]
    .filter(Boolean)
    .join(SEPARATOR);
  return (
    <Pressable
      onPress={onOpen}
      accessibilityRole="button"
      accessibilityLabel={`${title}, ${subtitle}`}
      accessibilityHint={playHint}
      style={({ pressed }) => ({
        backgroundColor: pressed ? theme.pressedFill : theme.surface,
        borderRadius: radius.lg,
        padding: space[2],
        paddingEnd: space[4],
        flexDirection: 'row',
        alignItems: 'center',
        gap: space[3],
      })}
    >
      <View
        style={{
          width: THUMB_WIDTH,
          height: THUMB_HEIGHT,
          borderRadius: radius.md,
          overflow: 'hidden',
          backgroundColor: theme.chip,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        {asset.thumbUrl ? (
          <Image
            source={{ uri: asset.thumbUrl }}
            style={{ position: 'absolute', width: '100%', height: '100%' }}
            contentFit="cover"
            cachePolicy="memory-disk"
          />
        ) : null}
        <PlayGlyph size={PLAY_SIZE} />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Text variant="headline">{title}</Text>
        <Text variant="subhead" tone="secondary">
          {subtitle}
        </Text>
      </View>
      <DisclosureChevron />
    </Pressable>
  );
}
