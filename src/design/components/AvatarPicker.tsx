import * as ImagePicker from 'expo-image-picker';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  View,
} from 'react-native';

import type { MediaAssetView } from '../../shared/dto/media';
import { uploadImageOptimized } from '../../lib/upload-image';
import { PencilGlyph, PlusGlyph } from '../icons/glyphs';
import { useTheme } from '../theme';
import { color } from '../tokens';
import { Avatar, CompletenessAvatar } from './Avatar';

// =============================================================================
// AvatarPicker — tap to choose a photo from camera roll, upload it, and
// receive the resulting MediaAssetView via onUploaded. Pairs with the home
// screen's CompletenessAvatar so the same visual element doubles as the
// edit affordance on the edit screen.
// -----------------------------------------------------------------------------
// Uses expo-image-picker which on Web maps to a hidden <input type="file">,
// on iOS asks for photo-library permission, on Android uses MediaStore.
// =============================================================================

export interface AvatarPickerProps {
  readonly name: string;
  readonly photoUrl?: string | null;
  /** When provided, render with a completeness ring (talent-only). */
  readonly completeness?: number;
  /** Diameter of the avatar disc; ring adds ~24px outside that. */
  readonly size?: number;
  readonly onUploaded: (asset: MediaAssetView) => void;
  /** Optional surface for surfaced upload errors above the bubble. */
  readonly onError?: (message: string) => void;
}

type Status = 'idle' | 'picking' | 'uploading';

export function AvatarPicker({
  name,
  photoUrl,
  completeness,
  size = 128,
  onUploaded,
  onError,
}: AvatarPickerProps) {
  const theme = useTheme();
  const { t } = useTranslation();
  const [status, setStatus] = useState<Status>('idle');

  const onPress = async () => {
    if (status !== 'idle') return;
    setStatus('picking');

    try {
      // Permission gate. Web ignores the permission prompt — it returns
      // granted immediately and falls back to the file input on launch.
      const perms = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (perms.status !== 'granted') {
        onError?.(t('avatar.permissionDenied'));
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.9,
      });

      if (result.canceled) return;
      const asset = result.assets[0];
      if (!asset?.uri) return;

      setStatus('uploading');
      const uploaded = await uploadImageOptimized({
        uri: asset.uri,
        width: asset.width,
        height: asset.height,
        isPrimary: true,
      });
      onUploaded(uploaded);
    } catch (err) {
      const message = err instanceof Error ? err.message : t('avatar.uploadFailed');
      onError?.(message);
    } finally {
      setStatus('idle');
    }
  };

  return (
    <View style={{ alignItems: 'center' }}>
      <Pressable onPress={onPress} disabled={status !== 'idle'} accessibilityRole="button">
        <View>
          {completeness !== undefined ? (
            <CompletenessAvatar
              name={name}
              photoUrl={photoUrl}
              completeness={completeness}
              size={size}
            />
          ) : (
            <Avatar name={name} photoUrl={photoUrl} size={size} />
          )}

          {/* Camera-icon pip at the bottom-right edge — tells the user the
              avatar is editable without crowding the accent disc. */}
          <View
            style={[
              styles.cameraPip,
              {
                backgroundColor: theme.accent,
                borderColor: theme.bg,
              },
            ]}
          >
            {photoUrl ? (
              <PencilGlyph color={theme.accentContrast} />
            ) : (
              <PlusGlyph color={theme.accentContrast} />
            )}
          </View>

          {/* Loading scrim while uploading. Sits over the whole avatar so
              the user gets clear feedback the progress ring won't lie about. */}
          {status === 'uploading' ? (
            <View style={[StyleSheet.absoluteFill, styles.scrim]}>
              <ActivityIndicator color={theme.accentContrast} />
            </View>
          ) : null}
        </View>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  cameraPip: {
    position: 'absolute',
    right: 4,
    bottom: 4,
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scrim: {
    backgroundColor: color.scrim.strong,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 999,
  },
});
