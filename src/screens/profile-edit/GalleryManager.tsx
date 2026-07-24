import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Alert, Pressable, View, useWindowDimensions } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { Text, useToast } from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { radius, space } from '@/src/design/tokens';
import { deleteMedia, listMedia, reorderMedia, setPrimaryMedia } from '@/src/lib/media-client';
import { UploadError } from '@/src/lib/upload-asset';
import { uploadImageOptimized } from '@/src/lib/upload-image';
import { uploadVideoWithPoster } from '@/src/lib/upload-video';
import type { MediaAssetView } from '@/src/shared/dto/media';
import {
  MEDIA_MAX_GALLERY_ASSETS_PER_TALENT,
  MEDIA_MAX_VIDEO_DURATION_MS,
} from '@/src/shared/dto/media';
import { formatDuration, PlayGlyph } from '@/src/screens/talent-profile/MediaGallery';

// =============================================================================
// GalleryManager — the talent's gallery workbench inside profile-edit.
// -----------------------------------------------------------------------------
// Ordered grid of the talent's IMAGE+VIDEO assets with per-tile actions:
//   ★ set as cover (IMAGE only) · ▲▼ move earlier/later · ✕ delete
// plus an add-tile that picks photos or videos. Reordering applies
// optimistically and persists via ONE debounced PATCH /media/order call;
// a rejected order (stale set) reloads from the server.
//
// Videos are pre-checked client-side against the 60s cap so nobody waits
// through a 100MB upload just to get rejected at register time.
// =============================================================================

const REORDER_DEBOUNCE_MS = 800;
const PICKER_QUALITY = 0.8;
const GRID_COLUMNS = 3;
const TILE_ASPECT = 3 / 4;

interface Props {
  /** Fired when the cover (primary photo) changes, with its URL. */
  readonly onCoverChanged?: (url: string) => void;
}

export function GalleryManager({ onCoverChanged }: Props) {
  const { t } = useTranslation();
  const theme = useTheme();
  const toast = useToast();
  const { width } = useWindowDimensions();

  const [assets, setAssets] = useState<MediaAssetView[] | null>(null);
  const [uploading, setUploading] = useState(0);
  const reorderTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Card horizontal chrome: screen padding (5) + Surface padding (4) per side.
  const gap = space[1];
  const innerWidth = width - space[5] * 2 - space[4] * 2;
  const tileWidth = (innerWidth - gap * (GRID_COLUMNS - 1)) / GRID_COLUMNS;
  const tileHeight = tileWidth / TILE_ASPECT;

  const reload = useCallback(async () => {
    try {
      const all = await listMedia();
      setAssets(all.filter((a) => a.kind !== 'AUDIO'));
    } catch {
      setAssets((prev) => prev ?? []);
      toast.showError(t('profile.gallery.loadFailed', { defaultValue: 'Could not load your gallery.' }));
    }
  }, [t, toast]);

  useEffect(() => {
    void reload();
    return () => {
      if (reorderTimer.current) clearTimeout(reorderTimer.current);
    };
  }, [reload]);

  // ---------------------------------------------------------------------------
  // Actions
  // ---------------------------------------------------------------------------

  const persistOrder = (ordered: MediaAssetView[]) => {
    if (reorderTimer.current) clearTimeout(reorderTimer.current);
    reorderTimer.current = setTimeout(() => {
      void reorderMedia({ ids: ordered.map((a) => a.id) })
        .then(setAssets)
        .catch(() => {
          // Stale set (e.g. a delete raced the reorder) — self-heal by
          // reloading the server's truth.
          void reload();
        });
    }, REORDER_DEBOUNCE_MS);
  };

  const move = (index: number, delta: -1 | 1) => {
    setAssets((prev) => {
      if (!prev) return prev;
      const target = index + delta;
      if (target < 0 || target >= prev.length) return prev;
      const next = [...prev];
      const [item] = next.splice(index, 1);
      next.splice(target, 0, item);
      persistOrder(next);
      return next;
    });
  };

  const setCover = async (asset: MediaAssetView) => {
    try {
      await setPrimaryMedia(asset.id);
      setAssets((prev) =>
        prev ? prev.map((a) => ({ ...a, isPrimary: a.id === asset.id })) : prev,
      );
      onCoverChanged?.(asset.url);
    } catch {
      toast.showError(
        t('profile.gallery.coverFailed', { defaultValue: 'Could not set the cover photo.' }),
      );
    }
  };

  const confirmDelete = (asset: MediaAssetView) => {
    Alert.alert(
      t('profile.gallery.deleteTitle', { defaultValue: 'Remove from gallery?' }),
      t('profile.gallery.deleteBody', {
        defaultValue: 'This removes it from your public profile.',
      }),
      [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('profile.gallery.delete', { defaultValue: 'Remove' }),
          style: 'destructive',
          onPress: () => {
            void deleteMedia(asset.id)
              .then(() =>
                setAssets((prev) => (prev ? prev.filter((a) => a.id !== asset.id) : prev)),
              )
              .catch(() =>
                toast.showError(
                  t('profile.gallery.deleteFailed', { defaultValue: 'Could not remove it.' }),
                ),
              );
          },
        },
      ],
    );
  };

  const addMedia = async () => {
    if (!assets) return;
    if (assets.length + uploading >= MEDIA_MAX_GALLERY_ASSETS_PER_TALENT) {
      toast.showWarning(
        t('profile.gallery.limitReached', {
          defaultValue: 'Gallery is full ({{max}} items). Remove something first.',
          max: MEDIA_MAX_GALLERY_ASSETS_PER_TALENT,
        }),
      );
      return;
    }

    // Permission gate — same pattern as AvatarPicker; web auto-grants.
    const perms = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (perms.status !== 'granted') {
      toast.showError(t('avatar.permissionDenied'));
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images', 'videos'],
      quality: PICKER_QUALITY,
      videoMaxDuration: MEDIA_MAX_VIDEO_DURATION_MS / 1000,
    });
    if (result.canceled || result.assets.length === 0) return;
    const picked = result.assets[0];

    const isVideo = picked.type === 'video';
    // Duration pre-check — reject BEFORE the upload, not after 100MB.
    if (isVideo && picked.duration != null && picked.duration > MEDIA_MAX_VIDEO_DURATION_MS) {
      toast.showError(
        t('profile.gallery.videoTooLong', {
          defaultValue: 'Videos can be at most {{seconds}} seconds.',
          seconds: MEDIA_MAX_VIDEO_DURATION_MS / 1000,
        }),
      );
      return;
    }

    setUploading((n) => n + 1);
    try {
      const view = isVideo
        ? await uploadVideoWithPoster({
            uri: picked.uri,
            durationMs: picked.duration ?? undefined,
          })
        : await uploadImageOptimized({
            uri: picked.uri,
            width: picked.width,
            height: picked.height,
          });
      setAssets((prev) => (prev ? [...prev, view] : [view]));
    } catch (err) {
      toast.showServerError(
        err instanceof UploadError
          ? err.message
          : t('profile.gallery.uploadFailed', { defaultValue: 'Upload failed.' }),
      );
    } finally {
      setUploading((n) => n - 1);
    }
  };

  // ---------------------------------------------------------------------------
  // Render
  // ---------------------------------------------------------------------------

  if (assets === null) {
    return (
      <View style={{ paddingVertical: space[4], alignItems: 'center' }}>
        <ActivityIndicator color={theme.accent} />
      </View>
    );
  }

  const slotsLeft = MEDIA_MAX_GALLERY_ASSETS_PER_TALENT - assets.length - uploading;

  return (
    <View style={{ gap: space[3] }}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap }}>
        {assets.map((asset, index) => (
          <ManagedTile
            key={asset.id}
            asset={asset}
            width={tileWidth}
            height={tileHeight}
            canMoveEarlier={index > 0}
            canMoveLater={index < assets.length - 1}
            onMoveEarlier={() => move(index, -1)}
            onMoveLater={() => move(index, 1)}
            onSetCover={() => void setCover(asset)}
            onDelete={() => confirmDelete(asset)}
          />
        ))}
        {Array.from({ length: uploading }).map((_, i) => (
          <View
            key={`uploading-${i}`}
            style={{
              width: tileWidth,
              height: tileHeight,
              borderRadius: radius.sm,
              backgroundColor: theme.surface,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <ActivityIndicator color={theme.accent} size="small" />
          </View>
        ))}
        {slotsLeft > 0 ? (
          <Pressable
            onPress={() => void addMedia()}
            accessibilityRole="button"
            accessibilityLabel={t('profile.gallery.add', { defaultValue: 'Add photo or video' })}
            style={({ pressed }) => ({
              width: tileWidth,
              height: tileHeight,
              borderRadius: radius.sm,
              borderWidth: 1.5,
              borderStyle: 'dashed',
              borderColor: theme.accent,
              alignItems: 'center',
              justifyContent: 'center',
              opacity: pressed ? 0.7 : 1,
            })}
          >
            <Text variant="h1" tone="accent" weight="400" compact>
              +
            </Text>
          </Pressable>
        ) : null}
      </View>
      <Text variant="caption" tone="tertiary">
        {t('profile.gallery.slots', {
          defaultValue: '{{used}} of {{max}} slots used · first items show on your profile',
          used: assets.length + uploading,
          max: MEDIA_MAX_GALLERY_ASSETS_PER_TALENT,
        })}
      </Text>
    </View>
  );
}

// =============================================================================
// ManagedTile — one gallery item with its action overlay.
// =============================================================================

function ManagedTile({
  asset,
  width,
  height,
  canMoveEarlier,
  canMoveLater,
  onMoveEarlier,
  onMoveLater,
  onSetCover,
  onDelete,
}: {
  asset: MediaAssetView;
  width: number;
  height: number;
  canMoveEarlier: boolean;
  canMoveLater: boolean;
  onMoveEarlier: () => void;
  onMoveLater: () => void;
  onSetCover: () => void;
  onDelete: () => void;
}) {
  const { t } = useTranslation();
  const theme = useTheme();
  const isVideo = asset.kind === 'VIDEO';
  const posterUri = isVideo ? asset.thumbUrl : asset.url;

  return (
    <View
      style={{
        width,
        height,
        borderRadius: radius.sm,
        overflow: 'hidden',
        backgroundColor: theme.scheme === 'dark' ? '#171310' : '#E8E2D6',
      }}
    >
      {posterUri ? (
        <Image
          source={{ uri: posterUri }}
          style={{ width: '100%', height: '100%' }}
          contentFit="cover"
          cachePolicy="memory-disk"
        />
      ) : null}
      {isVideo ? (
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <PlayGlyph size={26} />
        </View>
      ) : null}
      {isVideo && asset.durationMs !== null ? (
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            top: 4,
            end: 4,
            paddingHorizontal: 5,
            borderRadius: radius.pill,
            backgroundColor: 'rgba(0,0,0,0.6)',
          }}
        >
          <Text variant="caption" compact style={{ color: '#FFFFFF', fontSize: 9 }}>
            {formatDuration(asset.durationMs)}
          </Text>
        </View>
      ) : null}

      {/* Cover badge / set-cover star (photos only). */}
      {asset.isPrimary ? (
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            top: 4,
            start: 4,
            paddingHorizontal: 6,
            paddingVertical: 1,
            borderRadius: radius.pill,
            backgroundColor: theme.accent,
          }}
        >
          <Text variant="caption" compact weight="700" style={{ color: theme.accentContrast, fontSize: 9 }}>
            {t('profile.gallery.cover', { defaultValue: 'Cover' })}
          </Text>
        </View>
      ) : !isVideo ? (
        <TileButton
          position={{ top: 4, start: 4 }}
          a11yLabel={t('profile.gallery.setCover', { defaultValue: 'Set as cover photo' })}
          onPress={onSetCover}
        >
          <StarGlyph />
        </TileButton>
      ) : null}

      {/* Delete. */}
      <TileButton
        position={{ bottom: 4, end: 4 }}
        a11yLabel={t('profile.gallery.delete', { defaultValue: 'Remove' })}
        onPress={onDelete}
      >
        <Svg width={11} height={11} viewBox="0 0 24 24" fill="none">
          <Path d="M6 6 L18 18 M18 6 L6 18" stroke="#FFFFFF" strokeWidth={2.6} strokeLinecap="round" />
        </Svg>
      </TileButton>

      {/* Order controls: earlier (▲) / later (▼) in gallery order. */}
      <View style={{ position: 'absolute', bottom: 4, start: 4, flexDirection: 'row', gap: 4 }}>
        {canMoveEarlier ? (
          <TileButton
            a11yLabel={t('profile.gallery.moveEarlier', { defaultValue: 'Move earlier' })}
            onPress={onMoveEarlier}
          >
            <ArrowGlyph direction="up" />
          </TileButton>
        ) : null}
        {canMoveLater ? (
          <TileButton
            a11yLabel={t('profile.gallery.moveLater', { defaultValue: 'Move later' })}
            onPress={onMoveLater}
          >
            <ArrowGlyph direction="down" />
          </TileButton>
        ) : null}
      </View>
    </View>
  );
}

function TileButton({
  children,
  a11yLabel,
  onPress,
  position,
}: {
  children: React.ReactNode;
  a11yLabel: string;
  onPress: () => void;
  position?: { top?: number; bottom?: number; start?: number; end?: number };
}) {
  return (
    <Pressable
      onPress={onPress}
      hitSlop={6}
      accessibilityRole="button"
      accessibilityLabel={a11yLabel}
      style={({ pressed }) => ({
        ...(position ? { position: 'absolute' as const, ...position } : {}),
        width: 22,
        height: 22,
        borderRadius: 11,
        backgroundColor: pressed ? 'rgba(0,0,0,0.75)' : 'rgba(0,0,0,0.55)',
        alignItems: 'center',
        justifyContent: 'center',
      })}
    >
      {children}
    </Pressable>
  );
}

function ArrowGlyph({ direction }: { direction: 'up' | 'down' }) {
  const d = direction === 'up' ? 'M12 19 V5 M6 11 L12 5 L18 11' : 'M12 5 V19 M6 13 L12 19 L18 13';
  return (
    <Svg width={12} height={12} viewBox="0 0 24 24" fill="none">
      <Path d={d} stroke="#FFFFFF" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

function StarGlyph() {
  return (
    <Svg width={12} height={12} viewBox="0 0 24 24" fill="none">
      <Path
        d="M12 3 L14.6 8.6 L20.7 9.3 L16.2 13.4 L17.4 19.4 L12 16.4 L6.6 19.4 L7.8 13.4 L3.3 9.3 L9.4 8.6 Z"
        fill="#FFFFFF"
      />
    </Svg>
  );
}
