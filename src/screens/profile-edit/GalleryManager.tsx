import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Pressable, View, useWindowDimensions } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { Text, useConfirmSheet, useToast, type ConfirmSheetAction } from '@/src/design/components';
import { PlusGlyph } from '@/src/design/icons/glyphs';
import { useTheme } from '@/src/design/theme';
import { color, radius, space } from '@/src/design/tokens';
import { apiErrorCopy } from '@/src/lib/api-error-copy';
import { FRESHNESS_BADGE_MIN_MONTHS, photoAgeMonths } from '@/src/lib/freshness';
import {
  addsToSlot,
  galleryAssetActions,
  galleryShotGroups,
  galleryShotLimit,
  groupOfAsset,
  isPortfolioAsset,
  isReplaceSlot,
  photosOfGroup,
  relabelChoices,
  shotTypeRoom,
  slotFullError,
  type GalleryAssetAction,
  type GalleryShotGroup,
  type RelabelChoice,
} from '@/src/lib/gallery-shots';
import {
  deleteMedia,
  listMedia,
  relabelMedia,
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
import type { ShotType } from '@/src/shared/enums';
import { AgeBadge, formatDuration, PlayGlyph } from '@/src/screens/talent-profile/MediaBadges';
import { shotLabel } from '@/src/screens/talent-profile/profile-words';
import {
  MonthField,
  yearMonthToCapturedAt,
  type YearMonth,
} from '@/src/screens/talent-wizard/MonthField';

import { FieldLabel } from './EditSection';

// =============================================================================
// GalleryManager — the talent's gallery workbench inside profile-edit.
// -----------------------------------------------------------------------------
// Three zones:
//   1. One-photo SLOT CELLS in industry order (headshot, full body, side
//      profile, 3/4). An empty cell picks a photo; a filled one opens the
//      photo's menu (replace, change shot type, cover, remove). Every slot
//      upload asks the capture month first (MonthField, as the setup's portfolio step) and
//      the server SUPERSEDES the previous same-slot photo, so we refetch.
//   2. DIGITALS (up to 4) and NATURAL (up to 6) groups (talent profile
//      phase, SHOT_TYPE_LIMITS): their photos plus a dashed "Add" tile while
//      there is room. A full group answers 409 MEDIA_SLOT_FULL from
//      upload-url before any bytes move; the gallery checks first and says
//      the same line. Against a server before the phase, digitals is a
//      one-photo slot and natural is not offered (src/lib/gallery-shots.ts).
//   3. The free PORTFOLIO grid (OTHER/untyped images + videos).
// Tapping any photo or video opens one action menu (HIG: a menu, not tiny
// overlay buttons). "Change shot type" relabels a photo in place (PATCH
// /media/:id): into a full type it is refused with the same line.
// Reordering rearranges portfolio tiles only, but PATCH /media/order wants
// the FULL active id set — moves swap positions inside the complete array.
// =============================================================================

const REORDER_DEBOUNCE_MS = 800;
const PICKER_QUALITY = 0.8;
const GRID_COLUMNS = 3;
const TILE_ASPECT = 3 / 4;
const ADD_GLYPH_SIZE = 22;
const SLOT_ADD_GLYPH_SIZE = 20;
const PRESSED_OPACITY = 0.85;
const UPLOAD_PREVIEW_OPACITY = 0.4;
const BADGE_INSET = 4;
const PENCIL_BADGE_SIZE = 22;
const PENCIL_GLYPH_SIZE = 11;
const PLAY_GLYPH_SIZE = 26;
const MEDIA_LABEL_PADDING_H = 6;
const MEDIA_LABEL_PADDING_V = 1;

/** Result of a refetch — 'superseded' means a newer write won the race. */
type ReloadOutcome = 'ok' | 'failed' | 'superseded';

interface PendingShotPick {
  shotType: GalleryShotGroup;
  uri: string;
  width?: number;
  height?: number;
}

interface Props {
  /** Whether the server knows the talent profile phase (knowsProfilePhase). */
  readonly phase: boolean;
  /** Fired when the cover (primary photo) changes, with its URL. */
  readonly onCoverChanged?: (url: string) => void;
}

export function GalleryManager({ phase, onCoverChanged }: Props) {
  const { t } = useTranslation();
  const theme = useTheme();
  const toast = useToast();
  const confirmSheet = useConfirmSheet();
  const { width } = useWindowDimensions();

  const [assets, setAssets] = useState<MediaAssetView[] | null>(null);
  const [uploading, setUploading] = useState(0);
  // Labelled flow: a picked image waiting for its capture month, then the
  // shot type currently uploading (with its local preview).
  const [pendingShot, setPendingShot] = useState<PendingShotPick | null>(null);
  const [uploadingShot, setUploadingShot] = useState<{ shotType: GalleryShotGroup; uri: string } | null>(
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

  // Section chrome: screen margin (4) + group padding (4) per side.
  const gap = space[1];
  const innerWidth = width - space[4] * 2 - space[4] * 2;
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
      setAssets(all);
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

  // A labelled upload adds to the count unless it replaces a one-photo
  // slot's photo: that supersedes server-side (net-zero), and the outgoing
  // asset is still in `assets` until the refetch lands — counting both
  // showed a talent at 14/15 a momentary "16 of 15" and hid the add tile.
  const shotUploadIsNew =
    uploadingShot !== null &&
    !(isReplaceSlot(uploadingShot.shotType, phase) && photosOfGroup(assets ?? [], uploadingShot.shotType).length > 0);
  const totalCount = (assets?.length ?? 0) + uploading + (shotUploadIsNew ? 1 : 0);

  const labelOf = (shotType: ShotType): string =>
    shotType === 'OTHER' ? t('profile.gallery.portfolio') : shotLabel(t, shotType);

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

  /** The server's MEDIA_SLOT_FULL line, said before asking it. */
  const warnShotFull = (shotType: ShotType) => {
    toast.showWarning(t('profile.gallery.errors.slotFull', { max: galleryShotLimit(shotType, phase) }));
  };

  /** A 409 MEDIA_SLOT_FULL from the server: its line, then its truth. */
  const reportShotFull = (full: unknown) => {
    toast.showWarning(apiErrorCopy(full, t, { fallbackKey: 'profile.gallery.uploadFailed' }));
    void reload(true);
  };

  // ---------------------------------------------------------------------------
  // Labelled flow: pick → month gate → upload with shotType → refetch
  // ---------------------------------------------------------------------------

  const pickForShot = async (shotType: GalleryShotGroup) => {
    if (!assets || pendingShot !== null) return;
    if (uploadingShot !== null) {
      toast.showInfo(t('profile.gallery.waitForUpload'));
      return;
    }
    // Replacing a filled one-photo slot supersedes server-side (count
    // unchanged); anything else needs a free gallery slot and room in its type.
    const replacing = isReplaceSlot(shotType, phase) && photosOfGroup(assets, shotType).length > 0;
    if (!replacing) {
      if (totalCount >= MEDIA_MAX_GALLERY_ASSETS_PER_TALENT) {
        warnGalleryFull();
        return;
      }
      if (shotTypeRoom(assets, shotType, phase) === 0) {
        warnShotFull(shotType);
        return;
      }
    }
    if (!(await requireLibraryPermission())) return;

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: PICKER_QUALITY,
    });
    if (result.canceled || result.assets.length === 0) return;
    const picked = result.assets[0];

    // Month question BEFORE any bytes move — same gate as the setup's portfolio step.
    setPendingShot({ shotType, uri: picked.uri, width: picked.width, height: picked.height });
  };

  const uploadPendingShot = async (ym: YearMonth) => {
    if (pendingShot === null) return;
    const { shotType, uri, width: w, height: h } = pendingShot;
    setPendingShot(null);
    setUploadingShot({ shotType, uri });
    try {
      const registered = await uploadImageOptimized({
        uri,
        width: w,
        height: h,
        shotType,
        capturedAt: yearMonthToCapturedAt(ym),
        // Delta 2: fill a new digitals / natural cell, never replace one.
        ...(addsToSlot(shotType, phase) ? { addToSlot: true } : {}),
      });
      if (addsToSlot(shotType, phase)) {
        // A group adds: nothing was superseded.
        commitAssets((prev) => (prev ? [...prev, registered] : [registered]));
        return;
      }
      // The server supersedes the previous same-slot asset — refetch for
      // its truth instead of guessing which row got soft-deleted.
      if ((await reload(true)) === 'failed') {
        // Refetch failed, but the upload itself succeeded and we KNOW the
        // outcome: the old same-slot photo is soft-deleted and `registered`
        // took its place. Applying that beats keeping the pre-upload list,
        // which would keep rendering a dead asset (stale age badge, count off
        // by one, and a reorder built from it would 409 on the dead id).
        commitAssets((prev) => [
          ...(prev ?? []).filter((a) => !(a.kind === 'IMAGE' && a.shotType === shotType)),
          registered,
        ]);
        toastRef.current.showWarning(
          t('profile.gallery.savedButStale', {
            defaultValue: 'Photo saved, but we could not refresh your gallery. Pull to reload.',
          }),
        );
      }
    } catch (err) {
      const full = slotFullError(err);
      if (full !== null) {
        reportShotFull(full);
        return;
      }
      toast.showServerError(
        err instanceof UploadError
          ? err.message
          : t('profile.gallery.uploadFailed', { defaultValue: 'Upload failed.' }),
      );
    } finally {
      setUploadingShot(null);
    }
  };

  // ---------------------------------------------------------------------------
  // Photo and video actions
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
      const portfolio = prev.filter((a) => isPortfolioAsset(a, phase));
      const portfolioIndex = portfolio.findIndex((a) => a.id === assetId);
      // Gone (deleted, or relabelled into a group) since paint — no-op.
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

  /**
   * Making the intro video the showreel stops it being the intro (the
   * server keeps one role per video): asked first.
   */
  const askSetShowreel = (asset: MediaAssetView) => {
    if (!asset.isIntro) {
      void setShowreel(asset);
      return;
    }
    confirmSheet.show({
      title: t('profile.gallery.introToShowreelTitle'),
      message: t('profile.gallery.introToShowreelBody'),
      cancelLabel: t('common.cancel'),
      actions: [{ label: t('profile.showreel.set'), variant: 'primary', onPress: () => void setShowreel(asset) }],
    });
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

  const relabel = async (asset: MediaAssetView, choice: RelabelChoice) => {
    if (choice.current) return;
    if (choice.full) {
      warnShotFull(choice.shotType);
      return;
    }
    try {
      const next = await relabelMedia(asset.id, { shotType: choice.shotType });
      commitAssets((prev) => (prev ? prev.map((a) => (a.id === next.id ? next : a)) : prev));
    } catch (err) {
      const full = slotFullError(err);
      if (full !== null) {
        reportShotFull(full);
        return;
      }
      toast.showServerError(apiErrorCopy(err, t, { fallbackKey: 'profile.gallery.relabelFailed' }));
    }
  };

  const openRelabel = (asset: MediaAssetView) => {
    if (!assets) return;
    confirmSheet.show({
      presentation: 'menu',
      title: t('profile.gallery.shotMenuTitle'),
      cancelLabel: t('common.cancel'),
      actions: relabelChoices(asset, assets, phase, uploadingShot?.shotType ?? null).map((choice) => ({
        label: choice.full
          ? t('profile.gallery.shotFull', { slot: labelOf(choice.shotType) })
          : labelOf(choice.shotType),
        selected: choice.current,
        onPress: () => void relabel(asset, choice),
      })),
    });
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

  /** Every action on one photo or video, in one menu (galleryAssetActions). */
  const openActions = (asset: MediaAssetView) => {
    if (!assets) return;
    const isVideo = asset.kind === 'VIDEO';
    const group = groupOfAsset(asset, phase);
    const entry = (action: GalleryAssetAction): ConfirmSheetAction => {
      switch (action) {
        case 'replace':
          return {
            label: t('profile.gallery.replacePhoto'),
            variant: 'secondary',
            onPress: () => void pickForShot(group as GalleryShotGroup),
          };
        case 'changeShot':
          return { label: t('profile.gallery.changeShot'), variant: 'secondary', onPress: () => openRelabel(asset) };
        case 'setCover':
          return { label: t('profile.gallery.setCover'), variant: 'secondary', onPress: () => void setCover(asset) };
        case 'setShowreel':
          return { label: t('profile.showreel.set'), variant: 'secondary', onPress: () => askSetShowreel(asset) };
        case 'moveEarlier':
          return { label: t('profile.gallery.moveEarlier'), variant: 'secondary', onPress: () => movePortfolio(asset.id, -1) };
        case 'moveLater':
          return { label: t('profile.gallery.moveLater'), variant: 'secondary', onPress: () => movePortfolio(asset.id, 1) };
        case 'remove':
          return { label: t('profile.gallery.delete'), variant: 'destructive', onPress: () => confirmDelete(asset) };
      }
    };
    const actions = galleryAssetActions(asset, assets, phase).map(entry);
    confirmSheet.show({
      presentation: 'menu',
      title: isVideo
        ? t('profile.gallery.videoTileA11y')
        : group !== null
          ? labelOf(group)
          : t('profile.gallery.photoTileA11y'),
      cancelLabel: t('common.cancel'),
      actions,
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
        <ActivityIndicator color={theme.text.secondary} />
      </View>
    );
  }

  const groups = galleryShotGroups(phase);
  const slotGroups = groups.filter((group) => isReplaceSlot(group, phase));
  const photoGroups = groups.filter((group) => !isReplaceSlot(group, phase));
  const portfolio = assets.filter((a) => isPortfolioAsset(a, phase));
  const slotsLeft = MEDIA_MAX_GALLERY_ASSETS_PER_TALENT - totalCount;
  const tile = { width: tileWidth, height: tileHeight };

  return (
    <View style={{ gap: space[3] }}>
      <Text variant="footnote" tone="secondary">
        {t('profile.gallery.note')}
      </Text>

      {/* Zone 1 — the one-photo slot cells (fixed industry order). */}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap }}>
        {slotGroups.map((slot) => {
          const asset = photosOfGroup(assets, slot)[0];
          return (
            <SlotCell
              key={slot}
              label={labelOf(slot)}
              asset={asset}
              {...tile}
              uploadingUri={uploadingShot?.shotType === slot ? uploadingShot.uri : null}
              onPress={() => (asset ? openActions(asset) : void pickForShot(slot))}
            />
          );
        })}
      </View>

      {/* Zone 2 — digitals and natural photos, several each. */}
      {photoGroups.map((group) => {
        const photos = photosOfGroup(assets, group);
        const max = galleryShotLimit(group, phase) ?? 0;
        const uploadingHere = uploadingShot?.shotType === group ? uploadingShot.uri : null;
        const held = photos.length + (uploadingHere !== null ? 1 : 0);
        const label = labelOf(group);
        return (
          <View key={group} style={{ gap: space[2] }}>
            <FieldLabel trailing={t('profile.gallery.groupCount', { n: held, max })}>{label}</FieldLabel>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap }}>
              {photos.map((asset) => (
                <ManagedTile key={asset.id} asset={asset} {...tile} onPress={() => openActions(asset)} />
              ))}
              {uploadingHere !== null ? <UploadingTile {...tile} previewUri={uploadingHere} /> : null}
              {held < max ? (
                <AddTile
                  {...tile}
                  label={t('profile.gallery.addShort')}
                  accessibilityLabel={t('profile.gallery.addShot', { slot: label })}
                  disabled={uploadingShot !== null}
                  onPress={() => void pickForShot(group)}
                />
              ) : null}
            </View>
          </View>
        );
      })}

      {/* Zone 3 — free portfolio grid (OTHER/untyped images + videos). */}
      <View style={{ gap: space[2] }}>
        <FieldLabel>{t('profile.gallery.portfolio')}</FieldLabel>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap }}>
          {portfolio.map((asset) => (
            <ManagedTile key={asset.id} asset={asset} {...tile} onPress={() => openActions(asset)} />
          ))}
          {Array.from({ length: uploading }).map((_, i) => (
            <UploadingTile key={`uploading-${i}`} {...tile} previewUri={null} />
          ))}
          {slotsLeft > 0 ? (
            <AddTile
              {...tile}
              label={t('profile.gallery.addShort')}
              accessibilityLabel={t('profile.gallery.add', { defaultValue: 'Add photo or video' })}
              onPress={() => void addPortfolioMedia()}
            />
          ) : null}
        </View>
      </View>
      <Text variant="footnote" tone="secondary">
        {t('profile.gallery.slots', {
          used: totalCount,
          max: MEDIA_MAX_GALLERY_ASSETS_PER_TALENT,
        })}
      </Text>

      {/* Month gate for labelled uploads — keyed by pick so each open is fresh. */}
      {pendingShot !== null ? (
        <MonthField
          key={`${pendingShot.shotType}-${pendingShot.uri}`}
          visible
          title={t('wizard.photos.capturedQ')}
          helper={t('wizard.photos.capturedHelp')}
          onCancel={() => setPendingShot(null)}
          onConfirm={(ym) => void uploadPendingShot(ym)}
        />
      ) : null}
    </View>
  );
}

// =============================================================================
// SlotCell — one labeled one-photo slot: photo + a pencil when filled (a tap
// opens its menu), dashed add-state when empty. The caption label sits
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
          filled ? t('profile.gallery.slotFilledA11y', { slot: label }) : t('profile.gallery.addShot', { slot: label })
        }
        accessibilityHint={filled ? t('profile.gallery.photoMenuHint') : undefined}
        style={({ pressed }) => ({
          width,
          height,
          borderRadius: radius.md,
          overflow: 'hidden',
          borderWidth: filled || uploadingUri !== null ? 0 : 1,
          borderStyle: 'dashed',
          borderColor: theme.borderControl,
          backgroundColor: filled ? theme.chip : pressed ? theme.pressedFill : theme.surface,
          alignItems: 'center',
          justifyContent: 'center',
          opacity: pressed && filled ? PRESSED_OPACITY : 1,
        })}
      >
        {uploadingUri !== null ? (
          <>
            <Image
              source={{ uri: uploadingUri }}
              style={{ position: 'absolute', width: '100%', height: '100%', opacity: UPLOAD_PREVIEW_OPACITY }}
              contentFit="cover"
            />
            <ActivityIndicator color={theme.text.secondary} size="small" />
          </>
        ) : filled ? (
          <>
            <Image
              source={{ uri: asset.thumbUrl ?? asset.url }}
              style={{ width: '100%', height: '100%' }}
              contentFit="cover"
              cachePolicy="memory-disk"
            />
            {/* The whole tile opens the menu; this pencil just signals it. */}
            <View
              pointerEvents="none"
              style={{
                position: 'absolute',
                top: BADGE_INSET,
                end: BADGE_INSET,
                width: PENCIL_BADGE_SIZE,
                height: PENCIL_BADGE_SIZE,
                borderRadius: PENCIL_BADGE_SIZE / 2,
                backgroundColor: color.scrim.overlay,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <PencilGlyph />
            </View>
            {ageMonths >= FRESHNESS_BADGE_MIN_MONTHS ? <AgeBadge months={ageMonths} /> : null}
          </>
        ) : (
          <PlusGlyph size={SLOT_ADD_GLYPH_SIZE} color={theme.text.secondary} />
        )}
      </Pressable>
      <Text variant="footnote" tone="secondary" align="center" numberOfLines={1} compact>
        {label}
      </Text>
    </View>
  );
}

// =============================================================================
// ManagedTile — one photo or video; a tap opens its menu.
// =============================================================================

function ManagedTile({
  asset,
  width,
  height,
  onPress,
}: {
  asset: MediaAssetView;
  width: number;
  height: number;
  onPress: () => void;
}) {
  const { t } = useTranslation();
  const theme = useTheme();
  const isVideo = asset.kind === 'VIDEO';
  const posterUri = isVideo ? asset.thumbUrl : asset.url;
  const ageMonths = isVideo ? 0 : photoAgeMonths(asset.capturedAt, asset.createdAt);
  const badge = !isVideo && asset.isPrimary
    ? t('profile.gallery.cover')
    : isVideo && asset.isIntro === true
      ? t('profile.intro.badge')
      : isVideo && asset.isShowreel
        ? t('profile.showreel.badge')
        : null;

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={[
        isVideo ? t('profile.gallery.videoTileA11y') : t('profile.gallery.photoTileA11y'),
        badge,
      ]
        .filter(Boolean)
        .join(', ')}
      accessibilityHint={t('profile.gallery.photoMenuHint')}
      style={({ pressed }) => ({
        width,
        height,
        borderRadius: radius.md,
        overflow: 'hidden',
        backgroundColor: theme.chip,
        opacity: pressed ? PRESSED_OPACITY : 1,
      })}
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
            start: 0,
            end: 0,
            bottom: 0,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <PlayGlyph size={PLAY_GLYPH_SIZE} />
        </View>
      ) : null}
      {isVideo && asset.durationMs !== null ? (
        <MediaLabel position={{ top: BADGE_INSET, end: BADGE_INSET }} text={formatDuration(asset.durationMs)} />
      ) : null}
      {badge ? <MediaLabel position={{ bottom: BADGE_INSET, start: BADGE_INSET }} text={badge} /> : null}
      {/* Photo age badge — top-end (free on photos). */}
      {ageMonths >= FRESHNESS_BADGE_MIN_MONTHS ? (
        <AgeBadge months={ageMonths} position={{ top: BADGE_INSET, end: BADGE_INSET }} />
      ) : null}
    </Pressable>
  );
}

/** A tile while its photo or video uploads (with the local preview when known). */
function UploadingTile({ width, height, previewUri }: { width: number; height: number; previewUri: string | null }) {
  const theme = useTheme();
  return (
    <View
      style={{
        width,
        height,
        borderRadius: radius.md,
        overflow: 'hidden',
        backgroundColor: theme.chip,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      {previewUri !== null ? (
        <Image
          source={{ uri: previewUri }}
          style={{ position: 'absolute', width: '100%', height: '100%', opacity: UPLOAD_PREVIEW_OPACITY }}
          contentFit="cover"
        />
      ) : null}
      <ActivityIndicator color={theme.text.secondary} size="small" />
    </View>
  );
}

/** The dashed "Add" tile at the end of a group or the portfolio. */
function AddTile({
  width,
  height,
  label,
  accessibilityLabel,
  disabled = false,
  onPress,
}: {
  width: number;
  height: number;
  label: string;
  accessibilityLabel: string;
  disabled?: boolean;
  onPress: () => void;
}) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled }}
      style={({ pressed }) => ({
        width,
        height,
        borderRadius: radius.md,
        borderWidth: 1,
        borderStyle: 'dashed',
        borderColor: theme.borderControl,
        alignItems: 'center',
        justifyContent: 'center',
        gap: space[1],
        backgroundColor: pressed ? theme.pressedFill : 'transparent',
      })}
    >
      <PlusGlyph size={ADD_GLYPH_SIZE} color={theme.text.secondary} />
      <Text variant="footnote" tone="secondary" align="center" compact>
        {label}
      </Text>
    </Pressable>
  );
}

/** A small label on the media scrim (duration, Cover, Showreel, Intro). */
function MediaLabel({
  text,
  position,
}: {
  text: string;
  position: { top?: number; bottom?: number; start?: number; end?: number };
}) {
  return (
    <View
      pointerEvents="none"
      style={{
        position: 'absolute',
        ...position,
        paddingHorizontal: MEDIA_LABEL_PADDING_H,
        paddingVertical: MEDIA_LABEL_PADDING_V,
        borderRadius: radius.pill,
        backgroundColor: color.scrim.overlay,
      }}
    >
      <Text variant="caption" compact style={{ color: color.onMedia.primary }}>
        {text}
      </Text>
    </View>
  );
}

/** Pencil — "this slot photo has a menu" affordance. */
function PencilGlyph() {
  return (
    <Svg width={PENCIL_GLYPH_SIZE} height={PENCIL_GLYPH_SIZE} viewBox="0 0 24 24" fill="none">
      <Path
        d="M4 20 L4.8 16.2 L15.9 5.1 A1.8 1.8 0 0 1 18.4 5.1 L18.9 5.6 A1.8 1.8 0 0 1 18.9 8.1 L7.8 19.2 Z"
        fill={color.onMedia.primary}
      />
    </Svg>
  );
}
