import {
  RecordingPresets,
  requestRecordingPermissionsAsync,
  useAudioRecorder,
  useAudioRecorderState,
} from 'expo-audio';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Pressable, View } from 'react-native';

import { uploadAsset } from '../../lib/upload-asset';
import type { Dialect } from '../../shared/enums';
import { useTheme } from '../theme';
import { color, MIN_TOUCH_TARGET, space } from '../tokens';
import { Text } from './Text';

// =============================================================================
// VoiceSampleRecorder — single-row mic affordance for one dialect.
// -----------------------------------------------------------------------------
// Tap to start, tap to stop. On stop, uploads the recorded clip with
// kind: 'AUDIO' + the dialect tag, calls onUploaded with the new asset URL.
//
// Uses expo-audio's useAudioRecorder + RecordingPresets.HIGH_QUALITY for
// reasonable cross-platform encoding (web → webm/opus, iOS → m4a/AAC,
// Android → m4a/AAC). The backend accepts audio/mpeg, audio/mp4, and
// audio/aac — most expo-audio outputs land cleanly.
// =============================================================================

interface Props {
  readonly dialect: Dialect;
  readonly label: string;
  readonly onUploaded: (url: string, durationMs: number | null) => void;
  readonly onError?: (message: string) => void;
}

export function VoiceSampleRecorder({ dialect, label, onUploaded, onError }: Props) {
  const { t } = useTranslation();
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const state = useAudioRecorderState(recorder, 250);
  const [uploading, setUploading] = useState(false);

  const isRecording = state.isRecording;

  const onPress = async () => {
    if (uploading) return;
    if (isRecording) {
      // Stop and upload.
      try {
        await recorder.stop();
        const uri = recorder.uri;
        if (!uri) {
          onError?.(t('voice.recorder.errorEmpty'));
          return;
        }
        setUploading(true);
        const asset = await uploadAsset({
          uri,
          kind: 'AUDIO',
          dialect,
          durationMs: Math.max(1, Math.round(state.durationMillis ?? 0)) || undefined,
        });
        onUploaded(asset.url, asset.durationMs);
      } catch (err) {
        const message = err instanceof Error ? err.message : t('voice.recorder.errorGeneric');
        onError?.(message);
      } finally {
        setUploading(false);
      }
      return;
    }

    // Start recording.
    const perms = await requestRecordingPermissionsAsync();
    if (perms.status !== 'granted') {
      onError?.(t('voice.recorder.permissionDenied'));
      return;
    }
    try {
      await recorder.prepareToRecordAsync();
      recorder.record();
    } catch (err) {
      const message = err instanceof Error ? err.message : t('voice.recorder.errorGeneric');
      onError?.(message);
    }
  };

  const seconds = Math.floor((state.durationMillis ?? 0) / 1000);
  const subtitle = isRecording
    ? t('voice.recorder.recording', { seconds })
    : uploading
      ? t('voice.recorder.uploading')
      : t('voice.recorder.tapToRecord');

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${label}, ${subtitle}`}
      style={({ pressed }) => ({ opacity: pressed ? 0.7 : 1 })}
    >
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: space[3],
          minHeight: MIN_TOUCH_TARGET,
          paddingVertical: space[3],
        }}
      >
        <MicDot active={isRecording} uploading={uploading} />
        <View style={{ flex: 1, gap: 2 }}>
          <Text variant="rowTitle">{label}</Text>
          <Text variant="footnote" tone="secondary">
            {subtitle}
          </Text>
        </View>
        <Text variant="label" tone={isRecording ? 'danger' : 'accent'}>
          {isRecording ? t('voice.recorder.stop') : t('voice.recorder.record')}
        </Text>
      </View>
    </Pressable>
  );
}

function MicDot({ active, uploading }: { active: boolean; uploading: boolean }) {
  const theme = useTheme();
  const size = 32;
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: theme.chip,
      }}
    >
      {uploading ? (
        <ActivityIndicator color={theme.text.secondary} size="small" />
      ) : (
        // The tally light: red only while recording (DESIGN.md).
        <View
          style={{
            width: 12,
            height: 12,
            borderRadius: 6,
            backgroundColor: active ? color.tally : theme.text.secondary,
          }}
        />
      )}
    </View>
  );
}
