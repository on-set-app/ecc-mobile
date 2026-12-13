import * as ImagePicker from 'expo-image-picker';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Image, Pressable } from 'react-native';

import { Stack, Text } from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { MIN_TOUCH_TARGET, radius } from '@/src/design/tokens';

// =============================================================================
// DocumentCapture — one side of an identity or licence document.
// -----------------------------------------------------------------------------
// Camera-first, with a library fallback. Camera-first matters here beyond
// convenience: a freshly captured photo is harder to pass off as someone
// else's document than one saved from a chat.
//
// The captured image never leaves this component as anything but a local
// URI. Uploading it is the parent's job, and the upload returns an object
// key — there is no public URL anywhere in this flow.
// =============================================================================

const PREVIEW_HEIGHT = 180;
/** Documents are read by a human, not displayed — 0.7 is legible and small. */
const CAPTURE_QUALITY = 0.7;

export interface DocumentCaptureProps {
  readonly label: string;
  readonly hint?: string;
  readonly uri: string | null;
  readonly onPicked: (uri: string) => void;
  readonly disabled?: boolean;
  /** A problem with this side, shown under it (never in a toast). */
  readonly error?: string;
}

export function DocumentCapture({
  label,
  hint,
  uri,
  onPicked,
  disabled = false,
  error,
}: DocumentCaptureProps) {
  const { t, i18n } = useTranslation();
  const lang: 'en' | 'ar' = i18n.language === 'en' ? 'en' : 'ar';
  const theme = useTheme(lang);
  const [busy, setBusy] = useState(false);

  const pick = async (source: 'camera' | 'library') => {
    if (busy || disabled) return;
    setBusy(true);
    try {
      const permission =
        source === 'camera'
          ? await ImagePicker.requestCameraPermissionsAsync()
          : await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) return;

      const result =
        source === 'camera'
          ? await ImagePicker.launchCameraAsync({
              mediaTypes: ['images'],
              quality: CAPTURE_QUALITY,
            })
          : await ImagePicker.launchImageLibraryAsync({
              mediaTypes: ['images'],
              quality: CAPTURE_QUALITY,
            });

      const picked = result.canceled ? null : result.assets[0]?.uri;
      if (picked) onPicked(picked);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Stack gap={2}>
      {/* The preview itself shows the side is captured; no extra status tag. */}
      <Text variant="footnote" tone="secondary">
        {label}
      </Text>

      <Pressable
        accessibilityRole="button"
        accessibilityLabel={[label, uri ? t('verifyIdentity.captured') : null, error].filter(Boolean).join(', ')}
        onPress={() => void pick('camera')}
        disabled={disabled || busy}
        style={{
          height: PREVIEW_HEIGHT,
          borderRadius: radius.md,
          borderWidth: uri ? 0 : 1,
          borderStyle: 'dashed',
          borderColor: error ? theme.danger : theme.borderControl,
          backgroundColor: theme.surface,
          alignItems: 'center',
          justifyContent: 'center',
          overflow: 'hidden',
          opacity: disabled ? 0.5 : 1,
        }}
      >
        {uri ? (
          <Image
            source={{ uri }}
            style={{ width: '100%', height: '100%' }}
            resizeMode="cover"
          />
        ) : (
          <Text variant="callout" tone="secondary">
            {t('verifyIdentity.takePhoto')}
          </Text>
        )}
      </Pressable>

      {error ? (
        <Text variant="footnote" tone="danger" accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : hint ? (
        <Text variant="footnote" tone="secondary">
          {hint}
        </Text>
      ) : null}

      <Pressable
        accessibilityRole="button"
        onPress={() => void pick('library')}
        disabled={disabled || busy}
        style={({ pressed }) => ({
          minHeight: MIN_TOUCH_TARGET,
          justifyContent: 'center',
          alignSelf: 'flex-start',
          opacity: pressed ? 0.6 : 1,
        })}
      >
        <Text variant="label" tone="accent">
          {t('verifyIdentity.chooseFromLibrary')}
        </Text>
      </Pressable>
    </Stack>
  );
}
