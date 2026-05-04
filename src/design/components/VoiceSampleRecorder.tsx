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
import { space } from '../tokens';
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
  const theme = useTheme();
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
    <Pressable onPress={onPress}>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: space[3],
          paddingVertical: space[3],
        }}
      >
        <MicDot active={isRecording} uploading={uploading} />
        <View style={{ flex: 1 }}>
          <Text variant="body" tone="primary" weight="600">
            {label}
          </Text>
          <Text variant="caption" tone="tertiary" style={{ marginTop: 2 }}>
            {subtitle}
          </Text>
        </View>
        <Text variant="label" tone="accent" weight="600" style={{ color: theme.accent }}>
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
        backgroundColor: active ? theme.danger : theme.accentSoft,
        borderWidth: 1,
        borderColor: theme.glassBorder,
      }}
    >
      {uploading ? (
        <ActivityIndicator color={theme.accent} size="small" />
      ) : (
        <Text variant="label" tone={active ? 'onAccent' : 'accent'} weight="700">
          ●
        </Text>
      )}
    </View>
  );
}
