import { Image } from 'expo-image';
import { useVideoPlayer, VideoView } from 'expo-video';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';

import { Text } from '@/src/design/components';
import { color, radius, space } from '@/src/design/tokens';
import { formatDuration, PlayGlyph } from '@/src/screens/talent-profile/MediaGallery';

// =============================================================================
// TapeInlinePlayer — inline self-tape playback inside a card.
// -----------------------------------------------------------------------------
// Same lazy-mount discipline as MediaViewerModal: the poster renders by
// default and the expo-video player is only instantiated after the user
// taps play (mounting <ActiveTape> creates the native codec; leaving the
// screen unmounts + releases it). Portrait 3:4 frame — self-tapes are
// phone-recorded — with native controls once playing.
// =============================================================================

const PLAYER_WIDTH = 240;
const PLAYER_ASPECT = 3 / 4;
const PLAYER_HEIGHT = PLAYER_WIDTH / PLAYER_ASPECT;

interface Props {
  readonly videoUrl: string;
  readonly thumbUrl: string | null;
  readonly durationMs: number | null;
  /**
   * ON-SET Phase 5: fired once, on first play. The producer seat passes the
   * watched-receipt call; the talent seat passes nothing (a talent
   * reviewing their own tape must not mark it watched).
   */
  readonly onFirstPlay?: () => void;
}

export function TapeInlinePlayer({
  videoUrl,
  thumbUrl,
  durationMs,
  onFirstPlay,
}: Props) {
  const { t } = useTranslation();
  const [playing, setPlaying] = useState(false);
  // Local latch as well as the server's write-once rule: re-rendering this
  // card must not re-fire the receipt.
  const firedRef = useRef(false);

  const handlePlay = () => {
    setPlaying(true);
    if (!firedRef.current) {
      firedRef.current = true;
      onFirstPlay?.();
    }
  };

  return (
    <View
      style={{
        alignSelf: 'center',
        width: PLAYER_WIDTH,
        height: PLAYER_HEIGHT,
        borderRadius: radius.md,
        overflow: 'hidden',
        backgroundColor: color.slateInk,
      }}
    >
      {playing ? (
        <ActiveTape uri={videoUrl} />
      ) : (
        <Pressable
          onPress={handlePlay}
          accessibilityRole="button"
          accessibilityLabel={t('tape.playA11y')}
          style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}
        >
          {thumbUrl ? (
            <Image
              source={{ uri: thumbUrl }}
              style={{ position: 'absolute', top: 0, bottom: 0, start: 0, end: 0 }}
              contentFit="cover"
              cachePolicy="memory-disk"
            />
          ) : null}
          <PlayGlyph size={44} />
          {durationMs !== null ? (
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
                {formatDuration(durationMs)}
              </Text>
            </View>
          ) : null}
        </Pressable>
      )}
    </View>
  );
}

/**
 * Only mounted after the poster tap — mounting creates the native player,
 * unmounting (navigating away) releases it and stops playback.
 */
function ActiveTape({ uri }: { uri: string }) {
  const player = useVideoPlayer({ uri }, (p) => {
    p.play();
  });
  return (
    <VideoView
      player={player}
      style={{ width: '100%', height: '100%' }}
      contentFit="contain"
      nativeControls
      fullscreenOptions={{ enable: false }}
    />
  );
}
