import { manipulateAsync, SaveFormat } from 'expo-image-manipulator';

import type { MediaAssetView } from '../shared/dto/media';
import type { ShotType } from '../shared/enums';
import { uploadAsset } from './upload-asset';
import { uploadThumbnailFromUri } from './upload-thumbnail';

// =============================================================================
// uploadImageOptimized
// -----------------------------------------------------------------------------
// Phones hand us 12–48MP originals; profile surfaces never render more
// than ~1920px. Upload pipeline:
//   1. Re-encode the original to JPEG capped at MAX_IMAGE_EDGE_PX (no
//      upscaling) — this is the asset that gets stored and served.
//   2. Render a THUMB_EDGE_PX thumbnail, upload it with purpose
//      THUMBNAIL, and register the asset with its thumbKey so grid /
//      avatar surfaces load a fraction of the bytes.
// Both steps are best-effort: if the manipulator fails we fall back to
// uploading the original untouched (never block the user on optimization).
// =============================================================================

/** Long-edge cap for the stored asset — matches the largest render size. */
const MAX_IMAGE_EDGE_PX = 1920;
/** Long-edge size for grid/avatar thumbnails. */
const THUMB_EDGE_PX = 480;
const ASSET_JPEG_QUALITY = 0.85;
const THUMB_JPEG_QUALITY = 0.7;

export interface UploadImageInput {
  /** Local URI from expo-image-picker / camera. */
  readonly uri: string;
  /** Pixel dimensions as reported by the picker (used to avoid upscaling). */
  readonly width?: number;
  readonly height?: number;
  readonly isPrimary?: boolean;
  /** ON-SET Phase 3 typed wizard slot — forwarded to register. */
  readonly shotType?: ShotType;
  /** Self-declared capture date (ISO datetime) — forwarded to register. */
  readonly capturedAt?: string;
  /** Delta 2: add a DIGITALS / NATURAL cell (see UploadAssetInput). */
  readonly addToSlot?: boolean;
}

export async function uploadImageOptimized(
  input: UploadImageInput,
): Promise<MediaAssetView> {
  const optimizedUri = await renderCapped(input, MAX_IMAGE_EDGE_PX, ASSET_JPEG_QUALITY);
  const thumbUri = await renderCapped(input, THUMB_EDGE_PX, THUMB_JPEG_QUALITY);
  const thumbKey = thumbUri ? await uploadThumbnailFromUri(thumbUri) : null;

  return uploadAsset({
    uri: optimizedUri ?? input.uri,
    kind: 'IMAGE',
    isPrimary: input.isPrimary ?? false,
    ...(thumbKey !== null ? { thumbKey } : {}),
    ...(input.shotType !== undefined ? { shotType: input.shotType } : {}),
    ...(input.capturedAt !== undefined ? { capturedAt: input.capturedAt } : {}),
    ...(input.addToSlot !== undefined ? { addToSlot: input.addToSlot } : {}),
  });
}

/**
 * Re-encode to JPEG with the long edge capped at `edgePx`. Returns null on
 * any failure so callers can degrade to the original file. Skips the
 * resize action (compress-only) when the source is already smaller.
 */
async function renderCapped(
  input: UploadImageInput,
  edgePx: number,
  quality: number,
): Promise<string | null> {
  try {
    const { width, height } = input;
    const longEdge =
      width !== undefined && height !== undefined
        ? Math.max(width, height)
        : undefined;
    const needsResize = longEdge === undefined || longEdge > edgePx;
    const resizeAction = needsResize
      ? [
          width !== undefined && height !== undefined && height > width
            ? { resize: { height: edgePx } }
            : { resize: { width: edgePx } },
        ]
      : [];
    const result = await manipulateAsync(input.uri, resizeAction, {
      compress: quality,
      format: SaveFormat.JPEG,
    });
    return result.uri;
  } catch {
    return null;
  }
}
