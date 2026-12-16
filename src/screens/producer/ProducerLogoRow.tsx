import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import { Stack, Text, useToast } from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { color, MIN_TOUCH_TARGET, radius } from '@/src/design/tokens';
import { updateProducerProfile } from '@/src/lib/producer-client';
import { UploadError } from '@/src/lib/upload-asset';
import { uploadProducerLogo } from '@/src/lib/upload-logo';
import type { ProducerOwnView } from '@/src/shared/dto/producer';

// =============================================================================
// ProducerLogoRow — the company mark, and the two ways to change it.
// -----------------------------------------------------------------------------
// A logo has no review gate: unlike a project cover it is not the thing a
// talent browses a feed of, and it changes with a rebrand rather than per
// casting call. It is still uploaded through the producer's own presign
// prefix and stored from the key, never from a client-supplied URL.
// =============================================================================

const LOGO_SIZE = 72;
const PICKER_QUALITY = 0.9;

export interface ProducerLogoRowProps {
  logoUrl: string | null;
  onChanged?: (updated: ProducerOwnView) => void;
  /**
   * Round 4 set 3 sign-up: there is no profile to upload to yet, so the
   * picked image stays on the device (`uri`) and the wizard uploads it once
   * the profile exists. Nothing is sent from here in this mode.
   */
  deferred?: { uri: string | null; onChange: (uri: string | null) => void };
}

export function ProducerLogoRow({ logoUrl, onChanged, deferred }: ProducerLogoRowProps) {
  const { t } = useTranslation();
  const theme = useTheme();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState<string | null>(null);

  const shown = deferred ? deferred.uri : (preview ?? logoUrl);

  const pick = async () => {
    if (busy) return;
    const perms = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (perms.status !== 'granted') {
      toast.showError(t('avatar.permissionDenied'));
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: PICKER_QUALITY,
      allowsEditing: true,
      aspect: [1, 1],
    });
    if (result.canceled || result.assets.length === 0) return;

    const uri = result.assets[0].uri;
    if (deferred) {
      deferred.onChange(uri);
      return;
    }
    setPreview(uri);
    setBusy(true);
    try {
      const updated = await uploadProducerLogo(uri);
      onChanged?.(updated);
    } catch (err) {
      // Drop the optimistic preview — leaving it up would say "saved".
      setPreview(null);
      toast.showError(
        err instanceof UploadError ? err.message : t('profile.producer.logo.uploadFailed'),
      );
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (busy) return;
    if (deferred) {
      deferred.onChange(null);
      return;
    }
    setBusy(true);
    try {
      const updated = await updateProducerProfile({ logoKey: null });
      setPreview(null);
      onChanged?.(updated);
    } catch {
      toast.showError(t('profile.producer.logo.removeFailed'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Stack direction="row" gap={4} align="center">
      <Pressable
        onPress={pick}
        disabled={busy}
        accessibilityRole="button"
        accessibilityLabel={
          shown ? t('profile.producer.logo.replace') : t('profile.producer.logo.add')
        }
        style={{
          width: LOGO_SIZE,
          height: LOGO_SIZE,
          borderRadius: radius.md,
          overflow: 'hidden',
          backgroundColor: theme.chip,
          borderWidth: shown ? 0 : StyleSheet.hairlineWidth,
          borderColor: theme.borderControl,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        {shown ? (
          <Image
            source={{ uri: shown }}
            style={{ width: '100%', height: '100%' }}
            contentFit="cover"
            cachePolicy="memory-disk"
          />
        ) : (
          <Text variant="footnote" tone="tertiary">
            {t('profile.producer.logo.empty')}
          </Text>
        )}
        {busy ? (
          <View
            style={{
              position: 'absolute',
              top: 0,
              left: 0,
              right: 0,
              bottom: 0,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: color.scrim.soft,
            }}
          >
            <ActivityIndicator color={theme.text.secondary} />
          </View>
        ) : null}
      </Pressable>

      {/* Plain text actions, each padded to a full touch target. */}
      <View style={{ flex: 1, alignItems: 'flex-start' }}>
        <Pressable
          onPress={pick}
          disabled={busy}
          accessibilityRole="button"
          style={({ pressed }) => ({ minHeight: MIN_TOUCH_TARGET, justifyContent: 'center', opacity: pressed ? 0.6 : 1 })}
        >
          <Text variant="label" tone="accent">
            {shown ? t('profile.producer.logo.replace') : t('profile.producer.logo.add')}
          </Text>
        </Pressable>
        {shown ? (
          <Pressable
            onPress={remove}
            disabled={busy}
            accessibilityRole="button"
            style={({ pressed }) => ({ minHeight: MIN_TOUCH_TARGET, justifyContent: 'center', opacity: pressed ? 0.6 : 1 })}
          >
            <Text variant="label" tone="danger">
              {t('profile.producer.logo.remove')}
            </Text>
          </Pressable>
        ) : null}
      </View>
    </Stack>
  );
}
