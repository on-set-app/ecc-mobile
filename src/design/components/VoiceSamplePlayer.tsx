import { useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';

import { useTheme } from '../theme';
import { space } from '../tokens';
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
    <Pressable onPress={onPress}>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: space[2],
          paddingVertical: space[2],
          paddingHorizontal: space[3],
          borderRadius: 999,
          borderWidth: 1,
          borderColor: playing ? theme.accent : theme.border,
          backgroundColor: playing ? theme.accentSoft : 'transparent',
        }}
      >
        <Text variant="label" tone="accent" weight="700" style={{ color: theme.accent }}>
          {playing ? '❚❚' : '▶'}
        </Text>
        <Text variant="label" tone="primary" weight="600">
          {label}
        </Text>
        {seconds ? (
          <Text variant="caption" tone="tertiary">
            {seconds}
          </Text>
        ) : null}
      </View>
    </Pressable>
  );
}
