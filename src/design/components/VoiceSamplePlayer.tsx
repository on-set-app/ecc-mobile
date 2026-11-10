import { useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { useTheme } from '../theme';
import { MIN_TOUCH_TARGET, radius, size, space } from '../tokens';
import { Text } from './Text';

// =============================================================================
// VoiceSamplePlayer — compact tap-to-play chip for one VoiceSample.
// -----------------------------------------------------------------------------
// Pairs with TalentPublicView.voiceSamples on the home screen. One chip per
// dialect; tap toggles play/stop. Plays only one at a time per consumer
// instance — coordinating "only one playing across the screen" is up to
// the parent if needed.
// =============================================================================

interface Props {
  readonly url: string;
  readonly label: string;
  readonly durationMs?: number | null;
}

export function VoiceSamplePlayer({ url, label, durationMs }: Props) {
  const { t } = useTranslation();
  const theme = useTheme();
  const player = useAudioPlayer({ uri: url });
  const status = useAudioPlayerStatus(player);

  // When playback completes, reset to start so a second tap plays again.
  useEffect(() => {
    if (status.didJustFinish) {
      player.seekTo(0);
    }
  }, [status.didJustFinish, player]);

  const playing = status.playing;

  const seconds = (() => {
    const ms = durationMs ?? status.duration * 1000;
    const total = Math.max(0, Math.round(ms / 1000));
    if (total === 0) return null;
    const m = Math.floor(total / 60);
    const s = total % 60;
    return `${m}:${s.toString().padStart(2, '0')}`;
  })();

  const onPress = async () => {
    if (playing) {
      player.pause();
    } else {
      player.play();
    }
  };

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={[label, seconds].filter(Boolean).join(', ')}
      accessibilityState={{ selected: playing }}
      style={{ minHeight: MIN_TOUCH_TARGET, justifyContent: 'center', alignSelf: 'flex-start' }}
    >
      <View
        style={{
          minHeight: size.controlSm,
          flexDirection: 'row',
          alignItems: 'center',
          gap: space[2],
          paddingHorizontal: space[3],
          borderRadius: radius.pill,
          borderWidth: 1,
          borderColor: playing ? theme.text.primary : 'transparent',
          backgroundColor: theme.chip,
        }}
      >
        <Svg width={12} height={12} viewBox="0 0 24 24" fill="none">
          {playing ? (
            <Path d="M6 4h4v16H6zM14 4h4v16h-4z" fill={theme.text.primary} />
          ) : (
            <Path d="M7 4.5L20 12 7 19.5z" fill={theme.text.primary} />
          )}
        </Svg>
        <Text variant="label" compact>
          {label}
        </Text>
        {seconds ? (
          <Text variant="footnote" tone="secondary" tabular compact>
            {seconds}
          </Text>
        ) : null}
      </View>
    </Pressable>
  );
}
