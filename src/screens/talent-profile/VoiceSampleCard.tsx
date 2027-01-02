import { useEvent, useEventListener } from 'expo';
import { useVideoPlayer } from 'expo-video';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { Button, ConfirmAnchor, Stack, Text, useConfirmSheet, useToast } from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { MIN_TOUCH_TARGET, radius, space } from '@/src/design/tokens';
import { ApiError } from '@/src/lib/api';
import { apiErrorCopy } from '@/src/lib/api-error-copy';
import { deleteMedia } from '@/src/lib/media-client';
import type { MediaAssetView } from '@/src/shared/dto/media';

import { formatDuration } from './MediaBadges';
import { useVoiceSampleUpload } from './useVoiceSampleUpload';

// =============================================================================
// VoiceSampleCard — the talent's own voice sample, managed in Profile /
// account (UX phase B3b, MediaKind AUDIO). VoiceSamplePlayer is the sample
// itself — a round play / pause button, the title and the length — which
// the profile draws inside its Languages & dialects panel for every
// audience that gets the media. Played with expo-video's player,
// which plays audio-only sources too. The source loads on the first tap,
// not on mount, and stays loaded while the asset is the same one (a reload
// that only signs a new URL does not restart it); after a playback error
// the next tap loads the current URL again.
//
// The card (the owner, on a server with the voice sample) adds:
//   - "Add audio sample" when there is none, "Replace" when there is one:
//     the system file chooser for audio, checked and uploaded by
//     useVoiceSampleUpload (no recording in the app);
//   - Remove (asks first). The card hides at once; a failure brings it back
//     with a toast, and a 404 means it was already gone.
// =============================================================================

const BUTTON_SIZE = MIN_TOUCH_TARGET;
const GLYPH_SIZE = 20;
const NOT_FOUND_STATUS = 404;

function PlayPauseGlyph({ playing, color }: { readonly playing: boolean; readonly color: string }) {
  return (
    <Svg width={GLYPH_SIZE} height={GLYPH_SIZE} viewBox="0 0 24 24" fill={color}>
      <Path d={playing ? 'M7 5h3.5v14H7zM13.5 5H17v14h-3.5z' : 'M8 5.5v13l10.5-6.5z'} />
    </Svg>
  );
}

interface Props {
  /** The live sample, or null (the owner then gets the add prompt). */
  readonly asset: MediaAssetView | null;
  /** Owner on a server with the voice sample: add, replace and remove. */
  readonly canManage: boolean;
  /** After an upload or a removal (the screen reloads). */
  readonly onChanged?: () => void;
}

export function VoiceSampleCard({ asset, canManage, onChanged }: Props) {
  const { t } = useTranslation();
  const toast = useToast();
  const confirmSheet = useConfirmSheet();
  const upload = useVoiceSampleUpload(() => onChanged?.());
  // The sample being removed or removed: hidden until the reload drops it.
  const [hiddenId, setHiddenId] = useState<string | null>(null);
  const removing = useRef(false);

  const shown = asset !== null && asset.id !== hiddenId ? asset : null;

  const remove = (target: MediaAssetView) =>
    confirmSheet.show({
      anchor: 'voice-sample-remove',
      title: t('profile.voiceSample.removeTitle'),
      message: t('profile.voiceSample.removeBody'),
      cancelLabel: t('common.cancel'),
      actions: [
        {
          label: t('profile.voiceSample.remove'),
          variant: 'destructive',
          onPress: () => {
            if (removing.current) return;
            removing.current = true;
            setHiddenId(target.id);
            deleteMedia(target.id)
              .then(() => onChanged?.())
              .catch((err: unknown) => {
                if (err instanceof ApiError && err.status === NOT_FOUND_STATUS) {
                  onChanged?.();
                  return;
                }
                setHiddenId(null);
                toast.showError(apiErrorCopy(err, t, { fallbackKey: 'profile.voiceSample.removeFailed' }));
              })
              .finally(() => {
                removing.current = false;
              });
          },
        },
      ],
    });

  if (shown === null) {
    return canManage ? <AddPrompt busy={upload.busy} onPress={() => void upload.pickAndUpload()} /> : null;
  }

  return (
    <Stack gap={3}>
      {/* A new sample (a replace) gets a fresh player. */}
      <VoiceSamplePlayer key={shown.id} asset={shown} />
      {canManage ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[2] }}>
          <Button
            label={upload.busy ? t('profile.voiceSample.uploading') : t('profile.voiceSample.replace')}
            accessibilityLabel={upload.busy ? t('profile.voiceSample.uploading') : t('profile.voiceSample.replaceA11y')}
            variant="secondary"
            size="md"
            loading={upload.busy}
            disabled={upload.busy}
            onPress={() => void upload.pickAndUpload()}
          />
          <ConfirmAnchor id="voice-sample-remove">
            <Button
              label={t('profile.voiceSample.remove')}
              variant="ghost"
              size="md"
              disabled={upload.busy}
              onPress={() => remove(shown)}
            />
          </ConfirmAnchor>
        </View>
      ) : null}
    </Stack>
  );
}

/** The owner's prompt with no sample: the line, then Add (busy while uploading). */
function AddPrompt({ busy, onPress }: { readonly busy: boolean; readonly onPress: () => void }) {
  const { t } = useTranslation();
  return (
    <Stack gap={3}>
      <Text variant="subhead" tone="secondary">
        {t('profile.voiceSample.empty')}
      </Text>
      <View style={{ alignItems: 'flex-start' }}>
        <Button
          label={busy ? t('profile.voiceSample.uploading') : t('profile.voiceSample.add')}
          variant="secondary"
          size="sm"
          loading={busy}
          disabled={busy}
          onPress={onPress}
        />
      </View>
    </Stack>
  );
}

/** The sample's player: play / pause, "Voice sample" and the length. */
export function VoiceSamplePlayer({ asset }: { readonly asset: MediaAssetView }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const toast = useToast();
  // No source until the first tap.
  const player = useVideoPlayer(null, (created) => {
    created.loop = false;
  });
  const { isPlaying } = useEvent(player, 'playingChange', { isPlaying: player.playing });
  // Which asset the player holds; null until the first tap or after an error.
  const loadedId = useRef<string | null>(null);
  // useVideoPlayer releases the player on unmount; a load still in flight
  // must not touch it after that.
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  // Once it has played to the end, the next tap plays it from the start.
  const [ended, setEnded] = useState(false);
  useEventListener(player, 'playToEnd', () => setEnded(true));
  useEventListener(player, 'statusChange', ({ status }) => {
    if (status !== 'error' || loadedId.current === null) return;
    loadedId.current = null;
    toast.showError(t('profile.voiceSample.playFailed'));
  });

  const toggle = async () => {
    if (isPlaying) {
      player.pause();
      return;
    }
    if (loadedId.current !== asset.id) {
      loadedId.current = asset.id;
      setEnded(false);
      try {
        await player.replaceAsync({ uri: asset.url });
        if (!mounted.current) return;
        player.play();
      } catch {
        if (!mounted.current) return;
        loadedId.current = null;
        toast.showError(t('profile.voiceSample.playFailed'));
      }
    } else if (ended) {
      setEnded(false);
      player.replay();
    } else {
      player.play();
    }
  };

  const length = asset.durationMs !== null ? formatDuration(asset.durationMs) : null;

  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[3] }}>
      <Pressable
        onPress={() => void toggle()}
        accessibilityRole="button"
        accessibilityLabel={t(isPlaying ? 'profile.voiceSample.pause' : 'profile.voiceSample.play')}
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
  );
}
