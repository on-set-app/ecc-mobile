import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Pressable, ScrollView, View, useWindowDimensions } from 'react-native';

import { Button, Stack, Text, useToast } from '@/src/design/components';
import { WithPageIllustration } from '@/src/design/illustrations/PageIllustration';
import { PlusGlyph } from '@/src/design/icons/glyphs';
import { useTheme } from '@/src/design/theme';
import { color, radius, space } from '@/src/design/tokens';
import { UploadError } from '@/src/lib/upload-asset';
import { uploadImageOptimized } from '@/src/lib/upload-image';
import type { ShotType } from '@/src/shared/enums';
import { MonthField, yearMonthToCapturedAt, type YearMonth } from './MonthField';

// =============================================================================
// Wizard step 2 — "Add three photos" (typed slots).
// -----------------------------------------------------------------------------
// Headshot (large) + Full body / Profile side column, mapping to shotType
// HEADSHOT / FULL_BODY / PROFILE. The headshot upload sets isPrimary.
//
// Flow per slot: pick from the library (same expo-image-picker path as
// GalleryManager) → REQUIRE a capture month via MonthField → upload via
// uploadImageOptimized with {shotType, capturedAt}. capturedAt is the first
// day of the chosen month at 00:00 UTC; future months are unpickable.
// Cancelling the month question discards the pick — no month, no upload.
//
// Runs POST-create (BasicsStep already created the profile) so media
// register can resolve talentId. Entirely skippable.
// =============================================================================

const PICKER_QUALITY = 0.8;
/** Photo tiles keep the industry 3:4 portrait ratio. */
const TILE_ASPECT = 3 / 4;

type SlotId = Extract<ShotType, 'HEADSHOT' | 'FULL_BODY' | 'PROFILE'>;

const SLOT_ORDER: readonly SlotId[] = ['HEADSHOT', 'FULL_BODY', 'PROFILE'];

const SLOT_LABEL_KEY: Record<SlotId, string> = {
  HEADSHOT: 'wizard.photos.headshot',
  FULL_BODY: 'wizard.photos.fullBody',
  PROFILE: 'wizard.photos.profile',
};

export interface SlotState {
  status: 'empty' | 'uploading' | 'done';
  /** Local preview while uploading; server URL once registered. */
  previewUri?: string;
}

export type PhotoSlots = Record<SlotId, SlotState>;

export const EMPTY_PHOTO_SLOTS: PhotoSlots = {
  HEADSHOT: { status: 'empty' },
  FULL_BODY: { status: 'empty' },
  PROFILE: { status: 'empty' },
};

interface PendingPick {
  slot: SlotId;
  uri: string;
  width?: number;
  height?: number;
}

export interface PhotosStepProps {
  onContinue: () => void;
  onSkip: () => void;
  /** Lifted to the wizard shell so uploaded-slot state survives the
   * unmount when the user backs to Basics and returns (review finding —
   * losing it invited duplicate uploads + primary churn). */
  slots: PhotoSlots;
  onSlotsChange: (updater: (prev: PhotoSlots) => PhotoSlots) => void;
}

export function PhotosStep({ onContinue, onSkip, slots, onSlotsChange }: PhotosStepProps) {
  const { t } = useTranslation();
  const toast = useToast();
  const { width } = useWindowDimensions();

  // A picked image waiting for its capture month; MonthField is open while set.
  const [pending, setPending] = useState<PendingPick | null>(null);

  const patchSlot = (slot: SlotId, next: SlotState) => {
    onSlotsChange((prev) => ({ ...prev, [slot]: next }));
  };

  const pick = async (slot: SlotId) => {
    if (slots[slot].status === 'uploading' || pending !== null) return;

    const perms = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (perms.status !== 'granted') {
      toast.showError(t('avatar.permissionDenied'));
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: PICKER_QUALITY,
    });
    if (result.canceled || result.assets.length === 0) return;
    const picked = result.assets[0];

    // Month question comes BEFORE any bytes move — capturedAt is required
    // for wizard slots, and asking after a slow upload would feel broken.
    setPending({ slot, uri: picked.uri, width: picked.width, height: picked.height });
  };

  const uploadPending = async (ym: YearMonth) => {
    if (pending === null) return;
    const { slot, uri, width: w, height: h } = pending;
    setPending(null);
    patchSlot(slot, { status: 'uploading', previewUri: uri });
    try {
      const view = await uploadImageOptimized({
        uri,
        width: w,
        height: h,
        isPrimary: slot === 'HEADSHOT',
        shotType: slot,
        capturedAt: yearMonthToCapturedAt(ym),
      });
      patchSlot(slot, { status: 'done', previewUri: view.url });
    } catch (err) {
      patchSlot(slot, { status: 'empty' });
      toast.showServerError(
        err instanceof UploadError ? err.message : t('wizard.errors.submit'),
      );
    }
  };

  // Layout: headshot takes the start column (~62%), the two smaller slots
  // stack in the end column. Screen padding ×2 + the inter-column gap.
  const innerWidth = width - space[4] * 2 - space[3];
  const headshotWidth = Math.round(innerWidth * 0.62);
  const sideWidth = innerWidth - headshotWidth;
  const headshotHeight = headshotWidth / TILE_ASPECT;
  const sideHeight = (headshotHeight - space[3]) / 2;

  return (
    <View style={{ flex: 1 }}>
      <ScrollView
        contentContainerStyle={{
          paddingHorizontal: space[4],
          paddingTop: space[5],
          paddingBottom: space[6],
          gap: space[5],
        }}
      >
        <WithPageIllustration kind="stills-camera">
          <Stack gap={1}>
            <Text variant="title1" accessibilityRole="header">
              {t('wizard.photos.title')}
            </Text>
            <Text variant="callout" tone="secondary">
              {t('wizard.photos.sub')}
            </Text>
          </Stack>
        </WithPageIllustration>

        <View style={{ flexDirection: 'row', gap: space[3] }}>
          <PhotoSlot
            label={t(SLOT_LABEL_KEY.HEADSHOT)}
            state={slots.HEADSHOT}
            width={headshotWidth}
            height={headshotHeight}
            onPress={() => void pick('HEADSHOT')}
          />
          <View style={{ width: sideWidth, gap: space[3] }}>
            <PhotoSlot
              label={t(SLOT_LABEL_KEY.FULL_BODY)}
              state={slots.FULL_BODY}
              width={sideWidth}
              height={sideHeight}
              onPress={() => void pick('FULL_BODY')}
            />
            <PhotoSlot
              label={t(SLOT_LABEL_KEY.PROFILE)}
              state={slots.PROFILE}
              width={sideWidth}
              height={sideHeight}
              onPress={() => void pick('PROFILE')}
            />
          </View>
        </View>

        <Text variant="footnote" tone="secondary">
          {t('wizard.photos.note')}
        </Text>
      </ScrollView>

      <View
        style={{
          paddingHorizontal: space[4],
          paddingBottom: space[4],
          paddingTop: space[3],
          gap: space[1],
        }}
      >
        <Button
          label={t('common.continue')}
          variant="primary"
          size="lg"
          fullWidth
          onPress={onContinue}
        />
        <Button label={t('common.skip')} variant="ghost" size="md" fullWidth onPress={onSkip} />
      </View>

      {/* Month picker gate — keyed by pick so each open starts fresh. */}
      {pending !== null ? (
        <MonthField
          key={`${pending.slot}-${pending.uri}`}
          visible
          title={t('wizard.photos.capturedQ')}
          helper={t('wizard.photos.capturedHelp')}
          onCancel={() => setPending(null)}
          onConfirm={(ym) => void uploadPending(ym)}
        />
      ) : null}
    </View>
  );
}

// =============================================================================
// One typed photo slot — dashed border while empty, preview once filled.
// =============================================================================
function PhotoSlot({
  label,
  state,
  width,
  height,
  onPress,
}: {
  label: string;
  state: SlotState;
  width: number;
  height: number;
  onPress: () => void;
}) {
  const theme = useTheme();
  const filled = state.status === 'done' && state.previewUri !== undefined;

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={state.status === 'uploading'}
      style={({ pressed }) => ({
        width,
        height,
        borderRadius: radius.md,
        // Empty slot: a dashed control outline (never amber — amber is a
        // fill only). Pressed swaps to the pressed fill, not an opacity fade.
        borderWidth: filled ? 0 : 1.5,
        borderStyle: 'dashed',
        borderColor: theme.borderControl,
        backgroundColor: filled ? theme.chip : pressed ? theme.pressedFill : theme.surface,
        alignItems: 'center',
        justifyContent: 'center',
        overflow: 'hidden',
      })}
    >
      {filled ? (
        <>
          <Image
            source={{ uri: state.previewUri }}
            style={{ width: '100%', height: '100%' }}
            contentFit="cover"
            cachePolicy="memory-disk"
          />
          {/* The slot keeps its name once filled (QA: three photos and no
              way to tell which slot is which). */}
          <View
            pointerEvents="none"
            style={{
              position: 'absolute',
              bottom: space[1],
              start: space[1],
              end: space[1],
              alignItems: 'center',
            }}
          >
            <View
              style={{
                paddingHorizontal: space[2],
                borderRadius: radius.pill,
                backgroundColor: color.scrim.overlay,
              }}
            >
              <Text variant="caption" compact numberOfLines={1} style={{ color: color.onMedia.primary }}>
                {label}
              </Text>
            </View>
          </View>
        </>
      ) : state.status === 'uploading' ? (
        <>
          {state.previewUri ? (
            <Image
              source={{ uri: state.previewUri }}
              style={{ position: 'absolute', width: '100%', height: '100%', opacity: 0.4 }}
              contentFit="cover"
            />
          ) : null}
          <ActivityIndicator color={theme.text.secondary} />
        </>
      ) : (
        <View style={{ alignItems: 'center', gap: space[1], paddingHorizontal: space[2] }}>
          <PlusGlyph size={24} color={theme.text.secondary} />
          <Text variant="label" align="center">
            {label}
          </Text>
        </View>
      )}
    </Pressable>
  );
}

