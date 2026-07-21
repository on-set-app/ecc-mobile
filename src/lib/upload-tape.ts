import * as VideoThumbnails from 'expo-video-thumbnails';

import { getUploadUrl } from './media-client';
import { UploadError } from './upload-asset';
import { uploadThumbnailFromUri } from './upload-thumbnail';

// =============================================================================
// uploadTapeVideo — Sprint 11 self-tape upload.
// -----------------------------------------------------------------------------
// Same shape as upload-video.ts, minus the register step (tapes never
// become MediaAsset rows — the keys are attached to the TapeRequest via
// POST /tape-requests/:id/submit instead):
//   1. Grab a JPEG poster frame from the local video (expo-video-thumbnails)
//      and upload it with purpose THUMBNAIL — best-effort, null on failure.
//   2. Presign the video with purpose TAPE (kind VIDEO, ≤100MB) and PUT
//      the bytes.
//   3. Return { tapeKey, thumbKey, durationMs } for submitTape().
// Callers pre-check the ≤60s duration cap BEFORE invoking this (same
// pattern as GalleryManager) so nobody uploads 100MB just to be rejected.
// =============================================================================

const POSTER_FRAME_TIME_MS = 0;
const POSTER_JPEG_QUALITY = 0.7;

const VIDEO_MIME_MP4 = 'video/mp4';
const VIDEO_MIME_QUICKTIME = 'video/quicktime';

export interface UploadTapeInput {
  /** Local video URI from expo-image-picker / camera. */
  readonly uri: string;
  /** Duration in ms as reported by the picker; capped server-side at 60s. */
  readonly durationMs?: number;
}

export interface UploadTapeResult {
  /** R2 key of the uploaded tape (purpose TAPE) for submitTape(). */
  readonly tapeKey: string;
  /** Poster thumbnail key (purpose THUMBNAIL), null if poster failed. */
  readonly thumbKey: string | null;
  readonly durationMs: number | null;
}

export async function uploadTapeVideo(
  input: UploadTapeInput,
): Promise<UploadTapeResult> {
  const thumbKey = await uploadPoster(input.uri);

  // 1. Read the local URI as a Blob to learn its real size + content type.
  let blob: Blob;
  try {
    const res = await fetch(input.uri);
    if (!res.ok) throw new Error(`fetch ${input.uri} -> ${res.status}`);
    blob = await res.blob();
  } catch (err) {
    throw new UploadError(`Could not read local file: ${describe(err)}`, 'fetch', err);
  }
  if (!Number.isFinite(blob.size) || blob.size <= 0) {
    throw new UploadError('File is empty or unreadable.', 'fetch');
  }
  const contentType =
    blob.type && blob.type.length > 0 ? blob.type : guessVideoMime(input.uri);

  // 2. Presign with purpose TAPE.
  let signed;
  try {
    signed = await getUploadUrl({
      kind: 'VIDEO',
      contentType,
      sizeBytes: blob.size,
      purpose: 'TAPE',
    });
  } catch (err) {
    throw new UploadError(describe(err), 'sign', err);
  }

  // 3. PUT the bytes.
  try {
    const putRes = await fetch(signed.uploadUrl, {
      method: 'PUT',
      body: blob,
      headers: signed.headers,
    });
    if (!putRes.ok) {
      throw new Error(`upload PUT -> ${putRes.status}`);
    }
  } catch (err) {
    throw new UploadError(`Upload failed: ${describe(err)}`, 'put', err);
  }

  return {
    tapeKey: signed.key,
    thumbKey,
    durationMs: input.durationMs ?? null,
  };
}

/** Generate + upload the poster frame; null on any failure (degrade). */
async function uploadPoster(videoUri: string): Promise<string | null> {
  try {
    const { uri: posterUri } = await VideoThumbnails.getThumbnailAsync(videoUri, {
      time: POSTER_FRAME_TIME_MS,
      quality: POSTER_JPEG_QUALITY,
    });
    // Poster is decorative — never block the tape upload on it.
    return await uploadThumbnailFromUri(posterUri);
  } catch {
    return null;
  }
}

function describe(err: unknown): string {
  if (err instanceof Error) return err.message;
  return String(err);
}

function guessVideoMime(uri: string): string {
  const lower = uri.toLowerCase();
  if (lower.endsWith('.mov') || lower.endsWith('.qt')) return VIDEO_MIME_QUICKTIME;
  return VIDEO_MIME_MP4;
}
