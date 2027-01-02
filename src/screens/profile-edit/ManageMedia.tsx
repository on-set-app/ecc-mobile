import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, View } from 'react-native';

import {
  Button,
  ListGroup,
  ListRow,
  Section,
  Stack,
  useConfirmSheet,
  useToast,
  type ConfirmSheetAction,
} from '@/src/design/components';
import { PlusGlyph } from '@/src/design/icons/glyphs';
import { useTheme } from '@/src/design/theme';
import { radius, space } from '@/src/design/tokens';
import { toLocaleChoice } from '@/src/i18n/direction';
import { ApiError } from '@/src/lib/api';
import { apiErrorCopy } from '@/src/lib/api-error-copy';
import { formatMonthYear } from '@/src/lib/date-format';
import { FRESHNESS_BADGE_MIN_MONTHS, photoAgeMonths } from '@/src/lib/freshness';
import {
  addsToSlot,
  galleryAssetActions,
  galleryShotGroups,
  galleryShotLimit,
  groupOfAsset,
  isPortfolioAsset,
  isReplaceSlot,
  managedPhotos,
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
import { PROFILE_INTRO_VIDEO_ROUTE } from '@/src/lib/profile-edit-routes';
import { knowsProfilePhase } from '@/src/lib/profile-view-model';
import { safeBack } from '@/src/lib/safe-back';
import { signOutToWelcome } from '@/src/lib/sign-out';
import { getOwnTalentProfile } from '@/src/lib/talent-client';
import { UploadError } from '@/src/lib/upload-asset';
import { uploadImageOptimized } from '@/src/lib/upload-image';
import { uploadVideoWithPoster } from '@/src/lib/upload-video';
import { knowsProfileExtras } from '@/src/lib/value-lists';
import { SettingsPage, SettingsPageState } from '@/src/screens/settings/SettingsPage';
import type { MediaAssetView } from '@/src/shared/dto/media';
import {
  MEDIA_MAX_GALLERY_ASSETS_PER_TALENT,
  MEDIA_MAX_VIDEO_DURATION_MS,
} from '@/src/shared/dto/media';
import type { ShotType } from '@/src/shared/enums';
import { formatDuration } from '@/src/screens/talent-profile/MediaBadges';
import { ProfileHeroPager } from '@/src/screens/talent-profile/ProfileHeroPager';
import { shotLabel } from '@/src/screens/talent-profile/profile-words';
import { VoiceSampleCard } from '@/src/screens/talent-profile/VoiceSampleCard';
import {
  MonthField,
  yearMonthToCapturedAt,
  type YearMonth,
} from '@/src/screens/talent-wizard/MonthField';

// =============================================================================
// ManageMedia — the talent's photos and videos, a page pushed from Edit
// profile ("Manage media"), the design's media page in the app's frame.
// -----------------------------------------------------------------------------
// Top to bottom, in the page's one scroll:
//   header   Back, the title, a round plus: add a photo or video to the
//            portfolio (the design's "Add media");
//   photo    the large photo (282 high), paging through every photo in the
//            page's order (managedPhotos); a tap opens that photo's menu;
//   "Photos & digitals"
//            the one-photo slots in industry order (headshot, full body,
//            side profile, 3/4): a row each, the photo as its thumbnail. An
//            empty row picks a photo; a filled one opens its menu. Then the
//            digitals (up to 4) and the natural photos (up to 6, talent
//            profile phase, SHOT_TYPE_LIMITS): a card each, a row per photo
//            and an "Add a photo" row while there is room. Every labelled
//            upload asks the capture month first (MonthField) and a slot
//            upload SUPERSEDES the slot's photo server-side, so we refetch.
//            Against a server before the phase, digitals is a one-photo
//            slot and natural is not offered (src/lib/gallery-shots.ts).
//   "Video and showreel"
//            the introduction video (its own editor), the showreel (its menu,
//            or add a video and make it the showreel) and the voice sample.
//   "Portfolio"
//            the free photos and videos (OTHER / untyped): a row each, with
//            Move earlier / later in its menu, and "Add photo or video".
//   then the slots used and the gold Done.
// Every menu is the short action sheet (galleryAssetActions: at most five
// lines). A full group answers 409 MEDIA_SLOT_FULL; the page checks first
// and says the same line. Reordering moves portfolio items only, but PATCH
// /media/order wants the FULL active id set — moves swap positions inside
// the complete array.
// =============================================================================

const REORDER_DEBOUNCE_MS = 800;
const PICKER_QUALITY = 0.8;
/** The design's large photo. */
const HERO_HEIGHT = 282;
/** A row's thumbnail (as the intro video editor's posters). */
const THUMB_WIDTH = 41;
const THUMB_HEIGHT = 52;
const PLUS_SIZE = 20;

/** Result of a refetch — 'superseded' means a newer write won the race. */
type ReloadOutcome = 'ok' | 'failed' | 'superseded';

interface PendingShotPick {
  shotType: GalleryShotGroup;
  uri: string;
  width?: number;
  height?: number;
}

/** What the page reads from the own profile, next to the media list. */
interface ProfileFacts {
  /** Whether the server knows the talent profile phase (knowsProfilePhase). */
  readonly phase: boolean;
  readonly name: string;
  /** Whether the server stores a voice sample at all (knowsProfileExtras). */
  readonly voiceExtras: boolean;
  readonly voiceSample: MediaAssetView | null;
}

export function ManageMedia() {
  const { t, i18n } = useTranslation();
  const lang = toLocaleChoice(i18n.language);
  const theme = useTheme();
  const toast = useToast();
  const confirmSheet = useConfirmSheet();
  const router = useRouter();
  const [facts, setFacts] = useState<ProfileFacts | null>(null);
  const [factsError, setFactsError] = useState<string | null>(null);
  const phase = facts?.phase ?? false;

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

  // The own profile: the phase, the name for the photo's label and the
  // voice sample. Read on mount and again when the page comes back into
  // view (the intro video editor sits on top of it).
  const loadFacts = useCallback(() => {
    getOwnTalentProfile()
      .then((profile) => {
        setFacts({
          phase: knowsProfilePhase(profile),
          name: profile.displayName,
          voiceExtras: knowsProfileExtras(profile),
          voiceSample: profile.voiceSample ?? null,
        });
        setFactsError(null);
      })
      .catch(async (err: unknown) => {
        if (err instanceof ApiError && err.status === 401) {
          await signOutToWelcome(router);
          return;
        }
        setFactsError(apiErrorCopy(err, tRef.current, { fallbackKey: 'profile.errors.load' }));
      });
  }, [router]);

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

  /** Add to the portfolio; `showreel`: a video only, made the showreel once up. */
  const addPortfolioMedia = async (showreel = false) => {
    if (!assets) return;
    if (totalCount >= MEDIA_MAX_GALLERY_ASSETS_PER_TALENT) {
      warnGalleryFull();
      return;
    }
    if (!(await requireLibraryPermission())) return;

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: showreel ? ['videos'] : ['images', 'videos'],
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
      if (showreel && isVideo) await setShowreel(view);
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

  // The profile facts on every focus; the media list again when the page
  // comes back (the intro video editor changes which video is the intro).
  const focusedOnce = useRef(false);
  useFocusEffect(
    useCallback(() => {
      loadFacts();
      if (focusedOnce.current) void reload(true);
      focusedOnce.current = true;
    }, [loadFacts, reload]),
  );

  // ---------------------------------------------------------------------------
  // Render
  // ---------------------------------------------------------------------------

  const onBack = () => safeBack(router, '/profile-edit');
  const title = t('profile.media.title');

  if (assets === null || facts === null) {
    const failed = assets !== null && factsError !== null;
    return (
      <SettingsPage
        title={title}
        backFallback="/profile-edit"
        state={
          <SettingsPageState
            title={failed ? t('profile.errors.title') : undefined}
            message={failed ? factsError : null}
            retryLabel={t('common.retry')}
            onRetry={failed ? loadFacts : undefined}
          />
        }
      />
    );
  }

  const groups = galleryShotGroups(phase);
  const slotGroups = groups.filter((group) => isReplaceSlot(group, phase));
  const photoGroups = groups.filter((group) => !isReplaceSlot(group, phase));
  const portfolio = assets.filter((a) => isPortfolioAsset(a, phase));
  const slotsLeft = MEDIA_MAX_GALLERY_ASSETS_PER_TALENT - totalCount;
  const photos = managedPhotos(assets, phase);
  const intro = assets.find((a) => a.kind === 'VIDEO' && a.isIntro === true) ?? null;
  const showreel = assets.find((a) => a.kind === 'VIDEO' && a.isShowreel) ?? null;

  /** "Cover photo · Nov 2026": what is special about it, then when it was taken. */
  const photoSubtitle = (asset: MediaAssetView): string =>
    [
      asset.isPrimary ? t('profile.media.coverPhoto') : null,
      t('profile.media.taken', { month: formatMonthYear(asset.capturedAt ?? asset.createdAt, lang) }),
      // The freshness note the old tiles drew as a badge.
      photoAgeMonths(asset.capturedAt, asset.createdAt) >= FRESHNESS_BADGE_MIN_MONTHS
        ? t('profile.gallery.ageBadge', { count: photoAgeMonths(asset.capturedAt, asset.createdAt) })
        : null,
    ]
      .filter(Boolean)
      .join(' · ');

  const videoSubtitle = (asset: MediaAssetView): string =>
    [
      asset.durationMs !== null ? formatDuration(asset.durationMs) : null,
      asset.isIntro === true ? t('profile.intro.badge') : null,
      asset.isShowreel ? t('profile.showreel.badge') : null,
    ]
      .filter(Boolean)
      .join(' · ');

  const thumb = (uri: string | null, busy = false) => (
    <View
      style={{
        width: THUMB_WIDTH,
        height: THUMB_HEIGHT,
        borderRadius: radius.icon,
        overflow: 'hidden',
        backgroundColor: theme.chip,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      {uri ? (
        <Image
          source={{ uri }}
          style={{ position: 'absolute', width: '100%', height: '100%', opacity: busy ? 0.4 : 1 }}
          contentFit="cover"
          cachePolicy="memory-disk"
          accessible={false}
        />
      ) : null}
      {busy ? <ActivityIndicator color={theme.text.secondary} size="small" /> : null}
    </View>
  );

  const uploadingRow = (key: string, uri: string | null) => (
    <ListRow key={key} title={t('profile.voiceSample.uploading')} leading={thumb(uri, true)} chevron={false} />
  );

  return (
    <SettingsPage
      title={title}
      backFallback="/profile-edit"
      items={[
        {
          type: 'button',
          label: t('profile.gallery.add'),
          sf: 'plus',
          glyph: (color) => <PlusGlyph size={PLUS_SIZE} color={color} />,
          onPress: () => void addPortfolioMedia(),
        },
      ]}
    >
      {photos.length > 0 ? (
        <ProfileHeroPager
          photos={photos}
          name={facts.name}
          height={HERO_HEIGHT}
          openHint={t('profile.gallery.photoMenuHint')}
          onOpen={(photo) => {
            const asset = assets.find((a) => a.id === photo.id);
            if (asset) openActions(asset);
          }}
        />
      ) : null}

      <Section title={t('profile.media.photos')}>
        <Stack gap={4}>
          {/* The one-photo slots, in industry order. */}
          <ListGroup footer={t('profile.gallery.note')}>
            {slotGroups.map((slot) => {
              const asset = photosOfGroup(assets, slot)[0];
              const label = labelOf(slot);
              if (uploadingShot?.shotType === slot) return uploadingRow(slot, uploadingShot.uri);
              return asset ? (
                <ListRow
                  key={slot}
                  title={label}
                  subtitle={photoSubtitle(asset)}
                  leading={thumb(asset.thumbUrl ?? asset.url)}
                  accessibilityLabel={t('profile.gallery.slotFilledA11y', { slot: label })}
                  accessibilityHint={t('profile.gallery.photoMenuHint')}
                  onPress={() => openActions(asset)}
                />
              ) : (
                <ListRow
                  key={slot}
                  title={label}
                  subtitle={t('profile.media.addPhoto')}
                  icon="camera"
                  accessibilityLabel={t('profile.gallery.addShot', { slot: label })}
                  onPress={() => void pickForShot(slot)}
                />
              );
            })}
          </ListGroup>

          {/* Digitals and natural photos: several each, up to their limit. */}
          {photoGroups.map((group) => {
            const groupPhotos = photosOfGroup(assets, group);
            const max = galleryShotLimit(group, phase) ?? 0;
            const uploadingHere = uploadingShot?.shotType === group ? uploadingShot.uri : null;
            const held = groupPhotos.length + (uploadingHere !== null ? 1 : 0);
            const label = labelOf(group);
            return (
              <ListGroup
                key={group}
                header={`${label} · ${t('profile.gallery.groupCount', { n: held, max })}`}
              >
                {groupPhotos.map((asset, i) => (
                  <ListRow
                    key={asset.id}
                    title={t('profile.media.photoN', { n: i + 1 })}
                    subtitle={photoSubtitle(asset)}
                    leading={thumb(asset.thumbUrl ?? asset.url)}
                    accessibilityLabel={`${label}, ${t('profile.media.photoN', { n: i + 1 })}`}
                    accessibilityHint={t('profile.gallery.photoMenuHint')}
                    onPress={() => openActions(asset)}
                  />
                ))}
                {uploadingHere !== null ? uploadingRow('uploading', uploadingHere) : null}
                {held < max ? (
                  <ListRow
                    key="add"
                    title={t('profile.media.addPhoto')}
                    icon="plus"
                    tone="accent"
                    chevron={false}
                    accessibilityLabel={t('profile.gallery.addShot', { slot: label })}
                    disabled={uploadingShot !== null}
                    onPress={() => void pickForShot(group)}
                  />
                ) : null}
              </ListGroup>
            );
          })}
        </Stack>
      </Section>

      <Section title={t('profile.media.videos')}>
        <Stack gap={4}>
          <ListGroup>
            {phase ? (
              <ListRow
                title={t('profile.intro.title')}
                subtitle={
                  intro
                    ? [intro.durationMs !== null ? formatDuration(intro.durationMs) : null, t('profile.media.change')]
                        .filter(Boolean)
                        .join(' · ')
                    : t('profile.media.introNone')
                }
                icon="play"
                onPress={() => router.push(PROFILE_INTRO_VIDEO_ROUTE as never)}
              />
            ) : null}
            <ListRow
              title={t('profile.showreel.label')}
              subtitle={showreel ? videoSubtitle(showreel) : t('profile.media.showreelNone')}
              icon="film"
              accessibilityHint={showreel ? t('profile.gallery.photoMenuHint') : undefined}
              onPress={() => (showreel ? openActions(showreel) : void addPortfolioMedia(true))}
            />
          </ListGroup>
          {facts.voiceExtras ? (
            <ListGroup>
              <View style={{ padding: space[4] }}>
                <VoiceSampleCard asset={facts.voiceSample} canManage onChanged={loadFacts} />
              </View>
            </ListGroup>
          ) : null}
        </Stack>
      </Section>

      {/* The free portfolio: photos and videos, in the profile's order. */}
      <Section title={t('profile.gallery.portfolio')}>
        <ListGroup footer={t('profile.gallery.slots', { used: totalCount, max: MEDIA_MAX_GALLERY_ASSETS_PER_TALENT })}>
          {portfolio.map((asset) =>
            asset.kind === 'VIDEO' ? (
              <ListRow
                key={asset.id}
                title={t('profile.media.video')}
                subtitle={videoSubtitle(asset) || undefined}
                leading={thumb(asset.thumbUrl)}
                accessibilityHint={t('profile.gallery.photoMenuHint')}
                onPress={() => openActions(asset)}
              />
            ) : (
              <ListRow
                key={asset.id}
                title={t('profile.media.photo')}
                subtitle={photoSubtitle(asset)}
                leading={thumb(asset.thumbUrl ?? asset.url)}
                accessibilityHint={t('profile.gallery.photoMenuHint')}
                onPress={() => openActions(asset)}
              />
            ),
          )}
          {Array.from({ length: uploading }).map((_, i) => uploadingRow(`uploading-${i}`, null))}
          {slotsLeft > 0 ? (
            <ListRow
              key="add"
              title={t('profile.gallery.add')}
              icon="plus"
              tone="accent"
              chevron={false}
              onPress={() => void addPortfolioMedia()}
            />
          ) : null}
        </ListGroup>
      </Section>

      <Button label={t('common.done')} variant="primary" size="lg" fullWidth onPress={onBack} />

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
    </SettingsPage>
  );
}
