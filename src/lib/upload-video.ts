import * as VideoThumbnails from 'expo-video-thumbnails';

import type { MediaAssetView } from '../shared/dto/media';
import { uploadAsset } from './upload-asset';
import { uploadThumbnailFromUri } from './upload-thumbnail';

// =============================================================================
// uploadVideoWithPoster
// -----------------------------------------------------------------------------
// Video upload = poster first, then the video referencing it:
//   1. Grab a JPEG poster frame from the local video (expo-video-thumbnails).
//   2. Presign it with purpose THUMBNAIL (doesn't count toward the gallery
//      cap) and PUT the bytes.
//   3. uploadAsset() the video itself with thumbKey → backend persists
//      thumbUrl on the MediaAsset row.
// Poster generation/upload is best-effort: any failure falls back to a
// plain video upload (tile renders a dark placeholder instead of a frame).
// =============================================================================

const POSTER_FRAME_TIME_MS = 0;
const POSTER_JPEG_QUALITY = 0.7;

export interface UploadVideoInput {
  /** Local video URI from expo-image-picker / camera. */
  readonly uri: string;
  /** Duration in ms as reported by the picker; capped server-side at 60s. */
  readonly durationMs?: number;
}

export async function uploadVideoWithPoster(
  input: UploadVideoInput,
): Promise<MediaAssetView> {
  const thumbKey = await uploadPoster(input.uri);
  return uploadAsset({
    uri: input.uri,
    kind: 'VIDEO',
    ...(input.durationMs !== undefined ? { durationMs: input.durationMs } : {}),
    ...(thumbKey !== null ? { thumbKey } : {}),
  });
}

/** Generate + upload the poster frame; null on any failure (degrade). */
async function uploadPoster(videoUri: string): Promise<string | null> {
  try {
    const { uri: posterUri } = await VideoThumbnails.getThumbnailAsync(videoUri, {
      time: POSTER_FRAME_TIME_MS,
      quality: POSTER_JPEG_QUALITY,
    });
    // Poster is decorative — never block the video upload on it. Real
    // upload failures still surface via uploadAsset's UploadError.
    return await uploadThumbnailFromUri(posterUri);
  } catch {
    return null;
  }
}
