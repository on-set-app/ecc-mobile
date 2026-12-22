import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, View } from 'react-native';

import { IconSymbol } from '@/components/ui/icon-symbol';
import { Button, ListGroup, ListRow, useToast } from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { radius, space } from '@/src/design/tokens';
import { PROFILE_INTRO_VIDEO_ROUTE } from '@/src/lib/profile-edit-routes';
import {
  PORTFOLIO_SLOTS,
  portfolioUploadFields,
  type PortfolioShotType,
  type PortfolioSlot,
} from '@/src/lib/setup-portfolio';
import { UploadError } from '@/src/lib/upload-asset';
import { uploadImageOptimized } from '@/src/lib/upload-image';
import { SetupNotice, SetupScreen, SetupSectionTitle } from '@/src/screens/setup/SetupParts';

import { MonthField, yearMonthToCapturedAt, type YearMonth } from './MonthField';

// =============================================================================
// Talent setup, step 3 — "Add your portfolio" (the design's talentMedia).
// -----------------------------------------------------------------------------
// The notice, the four photo slots as one list (src/lib/setup-portfolio.ts
// maps each to its shot type), the introduction video (the profile's own
// editor, opened over this step), then Finish setup and Skip for now. Both
// end on Account ready: every slot can be filled later from the profile.
//
// Each photo: picked from the library, then its month asked (a capture date
// is required for typed photos; cancelling discards the pick), then
// uploaded. The profile exists by now (made on the categories step), which
// the upload needs. The profile is saved, so there is no Back: its answers
// are edited from the profile.
// =============================================================================

const PICKER_QUALITY = 0.8;
const THUMB_SIZE = 41;

interface SlotState {
  status: 'empty' | 'uploading' | 'done';
  previewUri?: string;
}

type Slots = Partial<Record<PortfolioShotType, SlotState>>;

interface PendingPick {
  slot: PortfolioSlot;
  uri: string;
  width?: number;
  height?: number;
}

export function PortfolioStep({ onDone }: { onDone: () => void }) {
  const { t } = useTranslation();
  const router = useRouter();
  const toast = useToast();
  const theme = useTheme();
  const [slots, setSlots] = useState<Slots>({});
  // A picked image waiting for its capture month; MonthField is open while set.
  const [pending, setPending] = useState<PendingPick | null>(null);

  const patchSlot = (shotType: PortfolioShotType, next: SlotState) =>
    setSlots((prev) => ({ ...prev, [shotType]: next }));

  const pick = async (slot: PortfolioSlot) => {
    if (slots[slot.shotType]?.status === 'uploading' || pending !== null) return;
    const perms = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (perms.status !== 'granted') {
      toast.showError(t('avatar.permissionDenied'));
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: PICKER_QUALITY });
    if (result.canceled || result.assets.length === 0) return;
    const picked = result.assets[0];
    // The month comes BEFORE any bytes move: asking after a slow upload
    // would feel broken.
    setPending({ slot, uri: picked.uri, width: picked.width, height: picked.height });
  };

  const upload = async (ym: YearMonth) => {
    if (pending === null) return;
    const { slot, uri, width, height } = pending;
    setPending(null);
    patchSlot(slot.shotType, { status: 'uploading', previewUri: uri });
    try {
      const view = await uploadImageOptimized({
        uri,
        width,
        height,
        ...portfolioUploadFields(slot, yearMonthToCapturedAt(ym)),
      });
      patchSlot(slot.shotType, { status: 'done', previewUri: view.url });
    } catch (err) {
      patchSlot(slot.shotType, { status: 'empty' });
      toast.showServerError(err instanceof UploadError ? err.message : t('setup.portfolio.errors.upload'));
    }
  };

  return (
    <SetupScreen title={t('setup.portfolio.title')}>
      <SetupNotice>{t('setup.portfolio.notice')}</SetupNotice>

      <SetupSectionTitle>{t('setup.portfolio.photos')}</SetupSectionTitle>
      <ListGroup>
        {PORTFOLIO_SLOTS.map((slot) => {
          const state = slots[slot.shotType] ?? { status: 'empty' };
          const title = t(slot.titleKey);
          const subtitle =
            state.status === 'done'
              ? t('setup.portfolio.added')
              : slot.primary
                ? t('setup.portfolio.mainPhoto')
                : t('setup.portfolio.addOrReplace');
          return (
            <ListRow
              key={slot.shotType}
              title={title}
              subtitle={subtitle}
              icon={state.status === 'done' && state.previewUri ? undefined : 'camera'}
              leading={
                state.status === 'done' && state.previewUri ? (
                  <Image
                    source={{ uri: state.previewUri }}
                    style={{ width: THUMB_SIZE, height: THUMB_SIZE, borderRadius: radius.icon }}
                    contentFit="cover"
                    accessibilityIgnoresInvertColors
                  />
                ) : undefined
              }
              trailing={
                state.status === 'uploading' ? <ActivityIndicator color={theme.text.secondary} /> : undefined
              }
              chevron={state.status !== 'uploading'}
              disabled={state.status === 'uploading'}
              onPress={() => void pick(slot)}
              accessibilityLabel={`${title}, ${subtitle}`}
            />
          );
        })}
      </ListGroup>

      <SetupSectionTitle>{t('setup.portfolio.video')}</SetupSectionTitle>
      <Button
        label={t('setup.portfolio.uploadSample')}
        variant="secondary"
        size="lg"
        fullWidth
        glass
        leadingIcon={<IconSymbol name="square.and.arrow.up" size={20} color={theme.text.primary} />}
        onPress={() => router.push(PROFILE_INTRO_VIDEO_ROUTE as never)}
      />

      <View style={{ gap: space[1], paddingTop: space[1] }}>
        <Button label={t('setup.portfolio.finish')} variant="primary" size="lg" fullWidth onPress={onDone} />
        <Button label={t('setup.portfolio.skip')} variant="ghost" size="md" fullWidth onPress={onDone} />
      </View>

      {pending !== null ? (
        <MonthField
          key={`${pending.slot.shotType}-${pending.uri}`}
          visible
          title={t('wizard.photos.capturedQ')}
          helper={t('wizard.photos.capturedHelp')}
          onCancel={() => setPending(null)}
          onConfirm={(ym) => void upload(ym)}
        />
      ) : null}
    </SetupScreen>
  );
}
