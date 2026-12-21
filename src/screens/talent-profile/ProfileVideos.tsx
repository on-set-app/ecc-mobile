import { Image } from 'expo-image';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';

import { Text } from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { color, radius, space } from '@/src/design/tokens';
import type { ProfileVideo } from '@/src/lib/profile-view-model';

import { formatDuration, PlayGlyph } from './MediaBadges';

// =============================================================================
// ProfileVideos — the "Videos" grid on the Overview tab: the talent's videos
// other than the showreel (which has its own card in Acting). Portrait 3:4
// posters, three to a row, with the play mark and the m:ss length; a tap
// plays the video in the full-screen media viewer.
// =============================================================================

const COLUMNS = 3;
const TILE_ASPECT = 3 / 4;
const PLAY_GLYPH_SIZE = 34;

interface Props {
  readonly videos: readonly ProfileVideo[];
  readonly onOpen: (mediaIndex: number) => void;
}

export function ProfileVideos({ videos, onOpen }: Props) {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[2] }}>
      {videos.map((video) => (
        <VideoTile key={video.id} video={video} onPress={() => onOpen(video.mediaIndex)} />
      ))}
    </View>
  );
}

function VideoTile({ video, onPress }: { readonly video: ProfileVideo; readonly onPress: () => void }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const duration = video.durationMs !== null ? formatDuration(video.durationMs) : null;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={
        duration ? `${t('profile.gallery.videoTileA11y')}, ${duration}` : t('profile.gallery.videoTileA11y')
      }
      style={({ pressed }) => ({
        flexBasis: `${100 / COLUMNS - 2}%`,
        flexGrow: 0,
        aspectRatio: TILE_ASPECT,
        borderRadius: radius.md,
        overflow: 'hidden',
        backgroundColor: theme.chip,
        opacity: pressed ? 0.85 : 1,
      })}
    >
      {video.posterUrl ? (
        <Image
          source={{ uri: video.posterUrl }}
          style={{ width: '100%', height: '100%' }}
          contentFit="cover"
          cachePolicy="memory-disk"
          transition={150}
        />
      ) : null}
      <View
        pointerEvents="none"
        style={{ position: 'absolute', top: 0, bottom: 0, start: 0, end: 0, alignItems: 'center', justifyContent: 'center' }}
      >
        <PlayGlyph size={PLAY_GLYPH_SIZE} />
      </View>
      {duration ? (
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            bottom: space[1],
            end: space[1],
            paddingHorizontal: space[1],
            borderRadius: radius.pill,
            backgroundColor: color.scrim.overlay,
          }}
        >
          <Text variant="caption" compact tabular style={{ color: color.onMedia.primary }}>
            {duration}
          </Text>
        </View>
      ) : null}
    </Pressable>
  );
}
