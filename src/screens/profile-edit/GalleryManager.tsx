import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Pressable, View, useWindowDimensions } from 'react-native';
import Svg, { Path, Rect } from 'react-native-svg';

import { Text, useConfirmSheet, useToast } from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { radius, space } from '@/src/design/tokens';
import {
  FRESHNESS_BADGE_MIN_MONTHS,
  isTypedPhotoSlot,
  photoAgeMonths,
  SLOT_LABELS,
  TYPED_PHOTO_SLOTS,
  type TypedPhotoSlot,
} from '@/src/lib/freshness';
import {
  deleteMedia,
  listMedia,
  reorderMedia,
  setPrimaryMedia,
  setShowreelMedia,
} from '@/src/lib/media-client';
import { UploadError } from '@/src/lib/upload-asset';
import { uploadImageOptimized } from '@/src/lib/upload-image';
import { uploadVideoWithPoster } from '@/src/lib/upload-video';
import type { MediaAssetView } from '@/src/shared/dto/media';
import {
  MEDIA_MAX_GALLERY_ASSETS_PER_TALENT,
  MEDIA_MAX_VIDEO_DURATION_MS,
} from '@/src/shared/dto/media';
import { AgeBadge, formatDuration, PlayGlyph } from '@/src/screens/talent-profile/MediaGallery';
import {
  MonthField,
  yearMonthToCapturedAt,
  type YearMonth,
} from '@/src/screens/talent-wizard/MonthField';

// =============================================================================
// GalleryManager — the talent's gallery workbench inside profile-edit.
// -----------------------------------------------------------------------------
// Phase 4 typed-gallery layout, two zones:
//   1. Five labeled SLOT CELLS in industry order. Tap (empty or filled =
//      replace) → pick image → capture-month gate (MonthField, same as
//      PhotosStep) → upload with that shotType. The server SUPERSEDES the
//      previous same-slot asset, so we refetch after every slot upload.
//   2. The free PORTFOLIO grid (OTHER/untyped images + videos) with the
//      original mechanics: ★ cover · ▲▼ reorder · ✕ delete · add tile.
//      New untyped image uploads register as shotType OTHER; video tiles
//      gain "Set as showreel" + a badge on the current showreel.
// Reordering rearranges portfolio tiles only, but PATCH /media/order wants
// the FULL active id set — moves swap positions inside the complete array.
// =============================================================================

const REORDER_DEBOUNCE_MS = 800;
const PICKER_QUALITY = 0.8;
const GRID_COLUMNS = 3;
const TILE_ASPECT = 3 / 4;

/** Typed slot images live in the slot cells; everything else is portfolio. */
function isSlotImage(asset: MediaAssetView): boolean {
  return asset.kind === 'IMAGE' && isTypedPhotoSlot(asset.shotType);
}

/** Result of a refetch — 'superseded' means a newer write won the race. */
type ReloadOutcome = 'ok' | 'failed' | 'superseded';

interface PendingSlotPick {
  slot: TypedPhotoSlot;
  uri: string;
  width?: number;
  height?: number;
}

interface Props {
  /** Fired when the cover (primary photo) changes, with its URL. */
  readonly onCoverChanged?: (url: string) => void;
}

export function GalleryManager({ onCoverChanged }: Props) {
  const { t } = useTranslation();
  const theme = useTheme();
  const toast = useToast();
  const confirmSheet = useConfirmSheet();
  const { width } = useWindowDimensions();

  const [assets, setAssets] = useState<MediaAssetView[] | null>(null);
  const [uploading, setUploading] = useState(0);
  // Slot flow: a picked image waiting for its capture month, then the
  // slot currently uploading (with its local preview).
  const [pendingSlot, setPendingSlot] = useState<PendingSlotPick | null>(null);
  const [uploadingSlot, setUploadingSlot] = useState<{ slot: TypedPhotoSlot; uri: string } | null>(
    null,
  );
  const reorderTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  /** Ids waiting on the reorder debounce — flushed, never dropped, on unmount. */
  const pendingOrderIds = useRef<string[] | null>(null);
  /**
   * Monotonic write token. Every refetch takes a ticket before calling
   * listMedia(); every local write bumps it. A refetch whose ticket is no
   * longer current lost the race and its response is discarded, so a slow
   * listMedia() can never resurrect state that a newer write already replaced.
   */
  const reloadSeq = useRef(0);

  // Latest-value refs so `reload` can stay identity-stable (deps: []). A
  // stable reload is what keeps the mount effect and the unmount cleanup from
  // being re-run by unrelated re-renders.
  const tRef = useRef(t);
  const toastRef = useRef(toast);
  useEffect(() => {
    tRef.current = t;
    toastRef.current = toast;
  }, [t, toast]);

  // Card horizontal chrome: screen padding (5) + Surface padding (4) per side.
  const gap = space[1];
  const innerWidth = width - space[5] * 2 - space[4] * 2;
  const tileWidth = (innerWidth - gap * (GRID_COLUMNS - 1)) / GRID_COLUMNS;
  const tileHeight = tileWidth / TILE_ASPECT;

  /**
   * Commit a local write. Bumping the token first invalidates any refetch
   * already in flight, so an older listMedia() response cannot overwrite what
   * we just learned (e.g. a portfolio tile registered mid-refetch).
   */
  const commitAssets = useCallback(
    (updater: (prev: MediaAssetView[] | null) => MediaAssetView[] | null) => {
      reloadSeq.current += 1;
      setAssets(updater);
    },
    [],
  );

  /**
   * Refetch the server's truth. `silent` suppresses the generic failure toast
   * for callers that show a more specific message. The outcome lets a caller
   * fall back to applying a known result locally instead of keeping stale
   * state — 'superseded' means a newer write won and nothing was applied.
   */
  const reload = useCallback(async (silent = false): Promise<ReloadOutcome> => {
    const seq = ++reloadSeq.current;
    try {
      const all = await listMedia();
      if (seq !== reloadSeq.current) return 'superseded';
      setAssets(all.filter((a) => a.kind !== 'AUDIO'));
      return 'ok';
    } catch {
      if (seq !== reloadSeq.current) return 'superseded';
      setAssets((prev) => prev ?? []);
      if (!silent) {
        toastRef.current.showError(
          tRef.current('profile.gallery.loadFailed', {
            defaultValue: 'Could not load your gallery.',
          }),
        );
      }
      return 'failed';
    }
  }, []);

  // Mount-only refetch. `reload` is deliberately absent from the deps AND
  // ref-guarded: an identity flip (a provider that re-creates its context on
  // every toast, say) must never be able to turn this into a refetch loop.
  const didLoadRef = useRef(false);
  useEffect(() => {
    if (didLoadRef.current) return;
    didLoadRef.current = true;
    void reload();
  }, [reload]);

  // Unmount-only. Tying the reorder timer's cleanup to `reload` let any
  // unrelated re-render cancel a queued PATCH /media/order; and even on a real
  // unmount the user's move deserves to reach the server rather than be
  // dropped, so flush instead of discard.
  useEffect(() => {
    return () => {
      if (reorderTimer.current) {
        clearTimeout(reorderTimer.current);
        reorderTimer.current = null;
      }
      const ids = pendingOrderIds.current;
      pendingOrderIds.current = null;
      // Fire-and-forget: there is no state left to reconcile or report into.
      if (ids !== null && ids.length > 0) void reorderMedia({ ids }).catch(() => undefined);
    };
  }, []);

  // ---------------------------------------------------------------------------
  // Shared helpers
  // ---------------------------------------------------------------------------

  // A slot upload only adds to the count when that slot is currently EMPTY.
  // Replacing a filled slot supersedes server-side (net-zero), and the
  // outgoing asset is still in `assets` until the refetch lands — counting
  // both showed a talent at 14/15 a momentary "16 of 15" and hid the add tile.
  const slotUploadIsNew =
    uploadingSlot !== null &&
    !(assets ?? []).some((a) => a.kind === 'IMAGE' && a.shotType === uploadingSlot.slot);
  const totalCount = (assets?.length ?? 0) + uploading + (slotUploadIsNew ? 1 : 0);

  const requireLibraryPermission = async (): Promise<boolean> => {
    // Permission gate — same pattern as AvatarPicker; web auto-grants.
    const perms = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (perms.status !== 'granted') {
      toast.showError(t('avatar.permissionDenied'));
      return false;
    }
    return true;
  };

  const warnGalleryFull = () => {
    toast.showWarning(
      t('profile.gallery.limitReached', {
        defaultValue: 'Gallery is full ({{max}} items). Remove something first.',
        max: MEDIA_MAX_GALLERY_ASSETS_PER_TALENT,
      }),
    );
  };

  // ---------------------------------------------------------------------------
  // Typed slot flow: pick → month gate → upload with shotType → refetch
  // ---------------------------------------------------------------------------

  const pickForSlot = async (slot: TypedPhotoSlot, existing: MediaAssetView | undefined) => {
    if (!assets || pendingSlot !== null || uploadingSlot !== null) return;
    // Replacing a filled slot supersedes server-side (count unchanged);
    // only a brand-new slot photo needs a free gallery slot.
    if (existing === undefined && totalCount >= MEDIA_MAX_GALLERY_ASSETS_PER_TALENT) {
      warnGalleryFull();
      return;
    }
    if (!(await requireLibraryPermission())) return;

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: PICKER_QUALITY,
    });
    if (result.canceled || result.assets.length === 0) return;
    const picked = result.assets[0];

    // Month question BEFORE any bytes move — same gate as PhotosStep.
    setPendingSlot({ slot, uri: picked.uri, width: picked.width, height: picked.height });
  };

  const uploadPendingSlot = async (ym: YearMonth) => {
    if (pendingSlot === null) return;
    const { slot, uri, width: w, height: h } = pendingSlot;
    setPendingSlot(null);
    setUploadingSlot({ slot, uri });
    try {
      const registered = await uploadImageOptimized({
        uri,
        width: w,
        height: h,
        shotType: slot,
        capturedAt: yearMonthToCapturedAt(ym),
      });
      // The server supersedes the previous same-slot asset — refetch for
      // its truth instead of guessing which row got soft-deleted.
      if ((await reload(true)) === 'failed') {
        // Refetch failed, but the upload itself succeeded and we KNOW the
        // outcome: the old same-slot photo is soft-deleted and `registered`
        // took its place. Applying that beats keeping the pre-upload list,
        // which would keep rendering a dead asset (stale age badge, count off
        // by one, and a reorder built from it would 409 on the dead id).
        commitAssets((prev) => [
          ...(prev ?? []).filter((a) => !(a.kind === 'IMAGE' && a.shotType === slot)),
          registered,
        ]);
        toastRef.current.showWarning(
          t('profile.gallery.savedButStale', {
            defaultValue: 'Photo saved, but we could not refresh your gallery. Pull to reload.',
          }),
        );
      }
    } catch (err) {
      toast.showServerError(
        err instanceof UploadError
          ? err.message
          : t('profile.gallery.uploadFailed', { defaultValue: 'Upload failed.' }),
      );
    } finally {
      setUploadingSlot(null);
    }
  };

  // ---------------------------------------------------------------------------
  // Portfolio actions (original mechanics)
  // ---------------------------------------------------------------------------

  const persistOrder = (ordered: MediaAssetView[]) => {
    const ids = ordered.map((a) => a.id);
    // Parked where the unmount cleanup can flush it if the screen closes
    // inside the debounce window.
    pendingOrderIds.current = ids;
    if (reorderTimer.current) clearTimeout(reorderTimer.current);
    reorderTimer.current = setTimeout(() => {
      reorderTimer.current = null;
      pendingOrderIds.current = null;
      void reorderMedia({ ids })
        .then((next) => commitAssets(() => next))
        .catch(() => {
          // Stale set (e.g. a delete raced the reorder) — self-heal by
          // reloading the server's truth.
          void reload();
        });
    }, REORDER_DEBOUNCE_MS);
  };

  /** Swap the portfolio tile with `assetId` and its neighbor, inside the FULL
   *  assets order (the reorder endpoint wants every active id). Keyed by id,
   *  not by the index captured at render: the list can change between paint
   *  and tap, and an index would then swap the wrong pair AND persist it. */
  const movePortfolio = (assetId: string, delta: -1 | 1) => {
    setAssets((prev) => {
      if (!prev) return prev;
      const portfolio = prev.filter((a) => !isSlotImage(a));
      const portfolioIndex = portfolio.findIndex((a) => a.id === assetId);
      // Gone (deleted, or promoted into a typed slot) since paint — no-op.
      if (portfolioIndex < 0) return prev;
      const target = portfolioIndex + delta;
      if (target < 0 || target >= portfolio.length) return prev;
      const fromIdx = prev.findIndex((a) => a.id === assetId);
      const toIdx = prev.findIndex((a) => a.id === portfolio[target].id);
      if (fromIdx < 0 || toIdx < 0) return prev;
      const next = [...prev];
      [next[fromIdx], next[toIdx]] = [next[toIdx], next[fromIdx]];
      persistOrder(next);
      return next;
    });
  };

  const setCover = async (asset: MediaAssetView) => {
    try {
      await setPrimaryMedia(asset.id);
      commitAssets((prev) =>
        prev ? prev.map((a) => ({ ...a, isPrimary: a.id === asset.id })) : prev,
      );
      onCoverChanged?.(asset.url);
    } catch {
      toast.showError(
        t('profile.gallery.coverFailed', { defaultValue: 'Could not set the cover photo.' }),
      );
    }
  };

  const setShowreel = async (asset: MediaAssetView) => {
    try {
      await setShowreelMedia(asset.id);
      // Demote-others happens in a server transaction — refetch its truth.
      await reload();
    } catch {
      toast.showError(
        t('profile.showreel.setFailed', { defaultValue: 'Could not set the showreel.' }),
      );
    }
  };

  const confirmDelete = (asset: MediaAssetView) => {
    confirmSheet.show({
      title: t('profile.gallery.deleteTitle', { defaultValue: 'Remove from gallery?' }),
      message: t('profile.gallery.deleteBody', {
        defaultValue: 'This removes it from your public profile.',
      }),
      cancelLabel: t('common.cancel'),
      actions: [
        {
          label: t('profile.gallery.delete', { defaultValue: 'Remove' }),
          variant: 'destructive',
          onPress: () => {
            void deleteMedia(asset.id)
              .then(() =>
                commitAssets((prev) => (prev ? prev.filter((a) => a.id !== asset.id) : prev)),
              )
              .catch(() =>
                toast.showError(
                  t('profile.gallery.deleteFailed', { defaultValue: 'Could not remove it.' }),
                ),
              );
          },
        },
      ],
    });
  };

  const addPortfolioMedia = async () => {
    if (!assets) return;
    if (totalCount >= MEDIA_MAX_GALLERY_ASSETS_PER_TALENT) {
      warnGalleryFull();
      return;
    }
    if (!(await requireLibraryPermission())) return;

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
            // Phase 4: free portfolio uploads are explicitly untyped.
            shotType: 'OTHER',
          });
      // commit, not setAssets: a slot upload's refetch may still be in flight
      // and its (older) response would otherwise overwrite this new tile away.
      commitAssets((prev) => (prev ? [...prev, view] : [view]));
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

  const portfolio = assets.filter((a) => !isSlotImage(a));
  const slotsLeft = MEDIA_MAX_GALLERY_ASSETS_PER_TALENT - totalCount;

  return (
    <View style={{ gap: space[3] }}>
      <Text variant="caption" tone="tertiary">
        {t('profile.gallery.note', { defaultValue: 'Ordered to the global standard' })}
      </Text>

      {/* Zone 1 — the five typed slot cells (fixed industry order). */}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap }}>
        {TYPED_PHOTO_SLOTS.map((slot) => {
          const asset = assets.find((a) => a.kind === 'IMAGE' && a.shotType === slot);
          return (
            <SlotCell
              key={slot}
              label={t(SLOT_LABELS[slot].key, {
                defaultValue: SLOT_LABELS[slot].defaultValue,
              })}
              asset={asset}
              width={tileWidth}
              height={tileHeight}
              uploadingUri={uploadingSlot?.slot === slot ? uploadingSlot.uri : null}
              onPress={() => void pickForSlot(slot, asset)}
            />
          );
        })}
      </View>

      {/* Zone 2 — free portfolio grid (OTHER/untyped images + videos). */}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap }}>
        {portfolio.map((asset, index) => (
          <ManagedTile
            key={asset.id}
            asset={asset}
            width={tileWidth}
            height={tileHeight}
            canMoveEarlier={index > 0}
            canMoveLater={index < portfolio.length - 1}
            onMoveEarlier={() => movePortfolio(asset.id, -1)}
            onMoveLater={() => movePortfolio(asset.id, 1)}
            onSetCover={() => void setCover(asset)}
            onSetShowreel={() => void setShowreel(asset)}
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
            onPress={() => void addPortfolioMedia()}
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
              gap: space[1],
              opacity: pressed ? 0.7 : 1,
            })}
          >
            <Text variant="h1" tone="accent" weight="400" compact>
              +
            </Text>
            <Text variant="caption" tone="secondary" align="center" compact>
              {t('profile.gallery.portfolio', { defaultValue: 'Portfolio' })}
            </Text>
          </Pressable>
        ) : null}
      </View>
      <Text variant="caption" tone="tertiary">
        {t('profile.gallery.slots', {
          defaultValue: '{{used}} of {{max}} slots used · first items show on your profile',
          used: totalCount,
          max: MEDIA_MAX_GALLERY_ASSETS_PER_TALENT,
        })}
      </Text>

      {/* Month gate for slot uploads — keyed by pick so each open is fresh. */}
      {pendingSlot !== null ? (
        <MonthField
          key={`${pendingSlot.slot}-${pendingSlot.uri}`}
          visible
          title={t('wizard.photos.capturedQ')}
          helper={t('wizard.photos.capturedHelp')}
          onCancel={() => setPendingSlot(null)}
          onConfirm={(ym) => void uploadPendingSlot(ym)}
        />
      ) : null}
    </View>
  );
}

// =============================================================================
// SlotCell — one labeled typed slot: photo + replace affordance + age
// badge when filled, dashed add-state when empty. The caption label sits
// UNDER the tile so filled and empty cells keep identical tile heights.
// =============================================================================

function SlotCell({
  label,
  asset,
  width,
  height,
  uploadingUri,
  onPress,
}: {
  label: string;
  asset: MediaAssetView | undefined;
  width: number;
  height: number;
  /** Local preview while this slot uploads; null when idle. */
  uploadingUri: string | null;
  onPress: () => void;
}) {
  const { t } = useTranslation();
  const theme = useTheme();
  const filled = asset !== undefined;
  const ageMonths = asset ? photoAgeMonths(asset.capturedAt, asset.createdAt) : 0;

  return (
    <View style={{ width, gap: 2 }}>
      <Pressable
        onPress={onPress}
        disabled={uploadingUri !== null}
        accessibilityRole="button"
        accessibilityLabel={
          filled
            ? t('profile.gallery.replace', { defaultValue: 'Replace {{slot}}', slot: label })
            : label
        }
        style={({ pressed }) => ({
          width,
          height,
          borderRadius: radius.sm,
          overflow: 'hidden',
          borderWidth: filled || uploadingUri !== null ? 0 : 1.5,
          borderStyle: 'dashed',
          borderColor: theme.accent,
          backgroundColor: filled ? theme.chip : theme.surface,
          alignItems: 'center',
          justifyContent: 'center',
          opacity: pressed ? 0.8 : 1,
        })}
      >
        {uploadingUri !== null ? (
          <>
            <Image
              source={{ uri: uploadingUri }}
              style={{ position: 'absolute', width: '100%', height: '100%', opacity: 0.4 }}
              contentFit="cover"
            />
            <ActivityIndicator color={theme.accent} size="small" />
          </>
        ) : filled ? (
          <>
            <Image
              source={{ uri: asset.thumbUrl ?? asset.url }}
              style={{ width: '100%', height: '100%' }}
              contentFit="cover"
              cachePolicy="memory-disk"
            />
            {/* Replace affordance — the whole tile is tappable; this pencil
                just signals it. */}
            <View
              pointerEvents="none"
              style={{
                position: 'absolute',
                top: 4,
                end: 4,
                width: 22,
                height: 22,
                borderRadius: 11,
                backgroundColor: 'rgba(0,0,0,0.55)',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <PencilGlyph />
            </View>
            {ageMonths >= FRESHNESS_BADGE_MIN_MONTHS ? <AgeBadge months={ageMonths} /> : null}
          </>
        ) : (
          <Text variant="h2" tone="accent" weight="400" compact>
            +
          </Text>
        )}
      </Pressable>
      <Text variant="caption" tone="secondary" align="center" numberOfLines={1} compact>
        {label}
      </Text>
    </View>
  );
}

// =============================================================================
// ManagedTile — one portfolio item with its action overlay.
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
  onSetShowreel,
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
  onSetShowreel: () => void;
  onDelete: () => void;
}) {
  const { t } = useTranslation();
  const theme = useTheme();
  const isVideo = asset.kind === 'VIDEO';
  const posterUri = isVideo ? asset.thumbUrl : asset.url;
  const ageMonths = isVideo ? 0 : photoAgeMonths(asset.capturedAt, asset.createdAt);

  return (
    <View
      style={{
        width,
        height,
        borderRadius: radius.sm,
        overflow: 'hidden',
        backgroundColor: theme.chip,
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
          <Text variant="caption" compact style={{ color: '#FFFFFF' }}>
            {formatDuration(asset.durationMs)}
          </Text>
        </View>
      ) : null}

      {/* Top-start action: cover badge / set-cover star on photos, showreel
          badge / set-showreel clapper on videos. */}
      {!isVideo && asset.isPrimary ? (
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
          <Text variant="caption" compact weight="700" style={{ color: theme.accentContrast }}>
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
      ) : asset.isShowreel ? (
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
          <Text variant="caption" compact weight="700" style={{ color: theme.accentContrast }}>
            {t('profile.showreel.badge', { defaultValue: 'Showreel' })}
          </Text>
        </View>
      ) : (
        <TileButton
          position={{ top: 4, start: 4 }}
          a11yLabel={t('profile.showreel.set', { defaultValue: 'Set as showreel' })}
          onPress={onSetShowreel}
        >
          <ClapperGlyph />
        </TileButton>
      )}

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

      {/* Order controls: earlier (▲) / later (▼) in portfolio order. */}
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

      {/* Photo age badge — top-end (free on photos; bottom corners host
          the reorder/delete controls, top-start the cover control). */}
      {ageMonths >= FRESHNESS_BADGE_MIN_MONTHS ? (
        <AgeBadge months={ageMonths} position={{ top: 4, end: 4 }} />
      ) : null}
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

/** Tiny film-clapper — the "set as showreel" affordance on video tiles. */
function ClapperGlyph() {
  return (
    <Svg width={12} height={12} viewBox="0 0 24 24" fill="none">
      <Rect x={3} y={9.5} width={18} height={11} rx={1.5} fill="#FFFFFF" />
      <Path
        d="M3.4 8.6 L20.6 4.2 L21.2 6.8 L4 11.2 Z M8 7.4 L10.8 6.7 L9.4 9.8 L6.6 10.5 Z M13.6 6 L16.4 5.3 L15 8.4 L12.2 9.1 Z"
        fill="#FFFFFF"
      />
    </Svg>
  );
}

/** Pencil — "replace this slot photo" affordance. */
function PencilGlyph() {
  return (
    <Svg width={11} height={11} viewBox="0 0 24 24" fill="none">
      <Path
        d="M4 20 L4.8 16.2 L15.9 5.1 A1.8 1.8 0 0 1 18.4 5.1 L18.9 5.6 A1.8 1.8 0 0 1 18.9 8.1 L7.8 19.2 Z"
        fill="#FFFFFF"
      />
    </Svg>
  );
}
