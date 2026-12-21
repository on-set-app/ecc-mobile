import { useEvent, useEventListener } from 'expo';
import { useVideoPlayer } from 'expo-video';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { Button, Text, useConfirmSheet, useToast } from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { MIN_TOUCH_TARGET, radius, space } from '@/src/design/tokens';
import { apiErrorCopy } from '@/src/lib/api-error-copy';
import { deleteMedia } from '@/src/lib/media-client';
import type { MediaAssetView } from '@/src/shared/dto/media';

import { formatDuration } from './MediaBadges';
import { ProfileCard } from './ProfileBlocks';

// =============================================================================
// VoiceSampleCard — the talent's voice sample (UX phase B3b, MediaKind
// AUDIO): a round play / pause button, the title and the length. Every
// audience that gets the media gets it. The owner can remove it (asks
// first). Played with expo-video's player, which plays audio-only sources
// too; no native audio dependency.
// =============================================================================

const BUTTON_SIZE = MIN_TOUCH_TARGET;
const GLYPH_SIZE = 20;

function PlayPauseGlyph({ playing, color }: { readonly playing: boolean; readonly color: string }) {
  return (
    <Svg width={GLYPH_SIZE} height={GLYPH_SIZE} viewBox="0 0 24 24" fill={color}>
      <Path d={playing ? 'M7 5h3.5v14H7zM13.5 5H17v14h-3.5z' : 'M8 5.5v13l10.5-6.5z'} />
    </Svg>
  );
}

interface Props {
  readonly asset: MediaAssetView;
  /** Owner: after the sample is removed (the screen reloads). Absent: no remove. */
  readonly onRemoved?: () => void;
}

export function VoiceSampleCard({ asset, onRemoved }: Props) {
  const { t } = useTranslation();
  const theme = useTheme();
  const toast = useToast();
  const confirmSheet = useConfirmSheet();
  const player = useVideoPlayer({ uri: asset.url }, (created) => {
    created.loop = false;
  });
  const { isPlaying } = useEvent(player, 'playingChange', { isPlaying: player.playing });
  // Once it has played to the end, the next tap plays it from the start.
  const [ended, setEnded] = useState(false);
  useEventListener(player, 'playToEnd', () => setEnded(true));

  const toggle = () => {
    if (isPlaying) {
      player.pause();
    } else if (ended) {
      setEnded(false);
      player.replay();
    } else {
      player.play();
    }
  };

  const remove = () =>
    confirmSheet.show({
      title: t('profile.voiceSample.removeTitle'),
      message: t('profile.voiceSample.removeBody'),
      cancelLabel: t('common.cancel'),
      actions: [
        {
          label: t('profile.voiceSample.remove'),
          variant: 'destructive',
          onPress: () => {
            player.pause();
            deleteMedia(asset.id)
              .then(() => onRemoved?.())
              .catch((err: unknown) =>
                toast.showError(apiErrorCopy(err, t, { fallbackKey: 'profile.voiceSample.removeFailed' })),
              );
          },
        },
      ],
    });

  const length = asset.durationMs !== null ? formatDuration(asset.durationMs) : null;

  return (
    <ProfileCard>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[3] }}>
        <Pressable
          onPress={toggle}
          accessibilityRole="button"
          accessibilityLabel={t(isPlaying ? 'profile.voiceSample.pause' : 'profile.voiceSample.play')}
          accessibilityState={{ selected: isPlaying }}
          style={({ pressed }) => ({
            width: BUTTON_SIZE,
            height: BUTTON_SIZE,
            borderRadius: radius.pill,
            backgroundColor: theme.text.primary,
            alignItems: 'center',
            justifyContent: 'center',
            opacity: pressed ? 0.7 : 1,
          })}
        >
          <PlayPauseGlyph playing={isPlaying} color={theme.bg} />
        </Pressable>
        <View style={{ flex: 1, gap: space[1] }}>
          <Text variant="rowTitle">{t('profile.sections.voiceSample')}</Text>
          {length !== null ? (
            <Text variant="footnote" tone="secondary" style={{ writingDirection: 'ltr', alignSelf: 'flex-start' }}>
              {length}
            </Text>
          ) : null}
        </View>
      </View>
      {onRemoved ? (
        <Button label={t('profile.voiceSample.remove')} variant="ghost" size="md" onPress={remove} />
      ) : null}
    </ProfileCard>
  );
}
