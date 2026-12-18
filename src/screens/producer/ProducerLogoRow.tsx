import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActionSheetIOS, ActivityIndicator, Platform, Pressable, StyleSheet, View } from 'react-native';

import { FieldError, Stack, Text, useConfirmSheet } from '@/src/design/components';
import { CameraGlyph } from '@/src/design/icons/glyphs';
import { useTheme } from '@/src/design/theme';
import { color, radius, space } from '@/src/design/tokens';
import { pickInitials } from '@/src/lib/initials';
import { updateProducerProfile } from '@/src/lib/producer-client';
import { uploadProducerLogo } from '@/src/lib/upload-logo';
import type { ProducerOwnView } from '@/src/shared/dto/producer';

// =============================================================================
// ProducerLogoRow — the company mark, centred, and the one way to change it.
// -----------------------------------------------------------------------------
// A rounded square that shows the logo, or the company's initials until
// there is one. A tap opens the system action sheet (ActionSheetIOS on iOS;
// on Android the app's menu sheet, as its other "…" menus do): choose from
// photos, take a photo, and Remove only once a logo is set. The camera is
// expo-image-picker's, never expo-camera. Permissions follow AvatarPicker:
// ask, and say so in words when the answer is no.
//
// A logo has no review gate: unlike a project cover it is not the thing a
// talent browses a feed of, and it changes with a rebrand rather than per
// casting call. It is still uploaded through the producer's own presign
// prefix and stored from the key, never from a client-supplied URL.
// =============================================================================

/** Side of the mark. Well over the 44 pt touch target. */
const MARK_SIZE = 112;
/** Initials font size as a share of the mark's side (Avatar uses 0.38). */
const INITIALS_SCALE = 0.36;
/** Cairo needs ~1.4x line box or its ascenders clip (see Avatar). */
const INITIALS_LINE_RATIO = 1.4;
/** The camera badge at the bottom-end corner, and its glyph. */
const BADGE_SIZE = 32;
const BADGE_GLYPH_SIZE = 16;
const BADGE_BORDER_WIDTH = 2;
/** The badge overhangs the mark's corner by this much. */
const BADGE_OFFSET = -space[1];
const PRESSED_OPACITY = 0.7;
const PICKER_QUALITY = 0.9;
const SQUARE_CROP: [number, number] = [1, 1];

type Source = 'library' | 'camera';

export interface ProducerLogoRowProps {
  /** Company (or freelancer) name: its initials stand in until a logo is set. */
  name: string;
  logoUrl: string | null;
  onChanged?: (updated: ProducerOwnView) => void;
  /**
   * Round 4 set 3 sign-up: there is no profile to upload to yet, so the
   * picked image stays on the device (`uri`) and the wizard uploads it once
   * the profile exists. Nothing is sent from here in this mode.
   */
  deferred?: { uri: string | null; onChange: (uri: string | null) => void };
}

export function ProducerLogoRow({ name, logoUrl, onChanged, deferred }: ProducerLogoRowProps) {
  const { t } = useTranslation();
  const theme = useTheme();
  const confirmSheet = useConfirmSheet();
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const shown = deferred ? deferred.uri : (preview ?? logoUrl);
  const initials = pickInitials(name);

  const pick = async (source: Source) => {
    if (busy) return;
    setError(null);

    // Web grants at once and falls back to a file input on launch.
    const perms =
      source === 'camera'
        ? await ImagePicker.requestCameraPermissionsAsync()
        : await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (perms.status !== 'granted') {
      setError(t(source === 'camera' ? 'profile.producer.logo.cameraDenied' : 'profile.producer.logo.photosDenied'));
      return;
    }

    const options: ImagePicker.ImagePickerOptions = {
      mediaTypes: ['images'],
      quality: PICKER_QUALITY,
      allowsEditing: true,
      aspect: SQUARE_CROP,
    };
    let result: ImagePicker.ImagePickerResult;
    try {
      result =
        source === 'camera'
          ? await ImagePicker.launchCameraAsync(options)
          : await ImagePicker.launchImageLibraryAsync(options);
    } catch {
      // No camera (a simulator), or the picker could not open.
      setError(t('profile.producer.logo.uploadFailed'));
      return;
    }
    const uri = result.canceled ? null : result.assets[0]?.uri;
    if (!uri) return;

    if (deferred) {
      deferred.onChange(uri);
      return;
    }
    setPreview(uri);
    setBusy(true);
    try {
      const updated = await uploadProducerLogo(uri);
      onChanged?.(updated);
    } catch {
      // Drop the optimistic preview — leaving it up would say "saved".
      setPreview(null);
      setError(t('profile.producer.logo.uploadFailed'));
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (busy) return;
    setError(null);
    if (deferred) {
      deferred.onChange(null);
      return;
    }
    setBusy(true);
    try {
      // updateProducerProfileSchema takes null to clear the key.
      const updated = await updateProducerProfile({ logoKey: null });
      setPreview(null);
      onChanged?.(updated);
    } catch {
      setError(t('profile.producer.logo.removeFailed'));
    } finally {
      setBusy(false);
    }
  };

  const openSheet = () => {
    if (busy) return;
    const title = t('profile.producer.logo.title');
    const choose = t('profile.producer.logo.choosePhoto');
    const take = t('profile.producer.logo.takePhoto');
    const removeLabel = t('profile.producer.logo.remove');
    const cancel = t('common.cancel');

    if (Platform.OS === 'ios') {
      const choices: { label: string; run: () => void }[] = [
        { label: choose, run: () => void pick('library') },
        { label: take, run: () => void pick('camera') },
        ...(shown ? [{ label: removeLabel, run: () => void remove() }] : []),
      ];
      ActionSheetIOS.showActionSheetWithOptions(
        {
          title,
          options: [...choices.map((c) => c.label), cancel],
          cancelButtonIndex: choices.length,
          destructiveButtonIndex: shown ? choices.length - 1 : undefined,
        },
        (index) => choices[index]?.run(),
      );
      return;
    }

    confirmSheet.show({
      presentation: 'menu',
      title,
      actions: [
        { label: choose, onPress: () => void pick('library') },
        { label: take, onPress: () => void pick('camera') },
        ...(shown ? [{ label: removeLabel, variant: 'destructive' as const, onPress: () => void remove() }] : []),
      ],
      cancelLabel: cancel,
    });
  };

  const caption = busy
    ? t('profile.producer.logo.uploading')
    : shown
      ? t('profile.producer.logo.captionSet')
      : t('profile.producer.logo.captionEmpty');

  return (
    <Stack gap={3} align="center">
      <Pressable
        onPress={openSheet}
        disabled={busy}
        accessibilityRole="button"
        accessibilityLabel={
          shown ? t('profile.producer.logo.title') : t('profile.producer.logo.a11yLabel', { initials })
        }
        accessibilityHint={t('profile.producer.logo.a11yHint')}
        accessibilityState={{ busy, disabled: busy }}
        style={({ pressed }) => [styles.markWrap, pressed && !busy ? styles.pressed : null]}
      >
        <View
          style={[
            styles.mark,
            {
              backgroundColor: theme.chip,
              borderColor: theme.borderControl,
              borderWidth: shown ? 0 : StyleSheet.hairlineWidth,
            },
          ]}
        >
          {shown ? (
            <Image source={{ uri: shown }} style={styles.fill} contentFit="cover" cachePolicy="memory-disk" />
          ) : (
            // Ignores Dynamic Type, like Avatar: the mark is a fixed size.
            <Text
              variant="title2"
              tone="secondary"
              weight="600"
              allowFontScaling={false}
              numberOfLines={1}
              style={styles.initials}
            >
              {initials}
            </Text>
          )}
          {busy ? (
            <View style={[StyleSheet.absoluteFill, styles.scrim]}>
              <ActivityIndicator color={color.onMedia.primary} />
            </View>
          ) : null}
        </View>

        {/* Camera badge at the bottom-end corner: says "tap to change". Ink
            on the surface — amber is kept for the screen's primary action. */}
        <View style={[styles.badge, { backgroundColor: theme.surface, borderColor: theme.bg }]}>
          <CameraGlyph size={BADGE_GLYPH_SIZE} color={theme.text.primary} />
        </View>
      </Pressable>

      <Text variant="footnote" tone="secondary" align="center">
        {caption}
      </Text>
      {error ? (
        <View style={styles.errorRow}>
          <FieldError message={error} />
        </View>
      ) : null}
    </Stack>
  );
}

const styles = StyleSheet.create({
  markWrap: {
    width: MARK_SIZE,
    height: MARK_SIZE,
  },
  pressed: {
    opacity: PRESSED_OPACITY,
  },
  mark: {
    width: MARK_SIZE,
    height: MARK_SIZE,
    borderRadius: radius.xl,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  fill: {
    width: '100%',
    height: '100%',
  },
  initials: {
    fontSize: Math.round(MARK_SIZE * INITIALS_SCALE),
    lineHeight: Math.ceil(MARK_SIZE * INITIALS_SCALE * INITIALS_LINE_RATIO),
    letterSpacing: 0,
  },
  scrim: {
    backgroundColor: color.scrim.strong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badge: {
    position: 'absolute',
    end: BADGE_OFFSET,
    bottom: BADGE_OFFSET,
    width: BADGE_SIZE,
    height: BADGE_SIZE,
    borderRadius: radius.pill,
    borderWidth: BADGE_BORDER_WIDTH,
    alignItems: 'center',
    justifyContent: 'center',
  },
  errorRow: {
    alignSelf: 'stretch',
  },
});
