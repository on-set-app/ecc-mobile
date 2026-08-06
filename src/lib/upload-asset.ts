import type { MediaAssetView } from '../shared/dto/media';
import type { Dialect, MediaKind, ShotType } from '../shared/enums';
import { ApiError } from './api';
import { getUploadUrl, registerMedia } from './media-client';

// =============================================================================
// uploadAsset
// -----------------------------------------------------------------------------
// 3-step pipeline that mirrors what the backend expects:
//   1. Read the local file as a Blob to know its real size + content-type.
//   2. POST /media/upload-url to get a presigned URL.
//   3. PUT the bytes to the upload URL.
//   4. POST /media to register the asset in the DB.
// Returns the final MediaAssetView.
//
// Works on Expo Web (fetch on a local URI returns a real Blob) and on native
// iOS/Android (RN's fetch + URI works the same way, including content://
// URIs from expo-image-picker).
// =============================================================================

export interface UploadAssetInput {
  /** Local URI from expo-image-picker / camera (file://, content://, blob://, http://localhost…) */
  readonly uri: string;
  readonly kind: MediaKind;
  /** Mark as the primary photo? Only one IMAGE asset per talent can be primary. */
  readonly isPrimary?: boolean;
  /** For VIDEO/AUDIO — capped server-side */
  readonly durationMs?: number;
  /** Required when kind === 'AUDIO'; rejected otherwise. */
  readonly dialect?: Dialect;
  /**
   * For VIDEO only: storage key of a poster thumbnail previously uploaded
   * with purpose THUMBNAIL (see upload-video.ts). Forwarded to register.
   */
  readonly thumbKey?: string;
  /**
   * ON-SET Phase 3 typed wizard slots — IMAGE only (backend rejects on
   * other kinds). Forwarded verbatim to register.
   */
  readonly shotType?: ShotType;
  /** Self-declared capture date (ISO datetime); backend rejects future dates. */
  readonly capturedAt?: string;
}

export class UploadError extends Error {
  constructor(
    message: string,
    public readonly stage: 'fetch' | 'sign' | 'put' | 'register',
    public readonly cause?: unknown,
  ) {
    super(message);
    this.name = 'UploadError';
  }
}

export async function uploadAsset(input: UploadAssetInput): Promise<MediaAssetView> {
  // 1. Read the local URI as a Blob.
  let blob: Blob;
  try {
    const res = await fetch(input.uri);
    if (!res.ok) throw new Error(`fetch ${input.uri} -> ${res.status}`);
    blob = await res.blob();
  } catch (err) {
    throw new UploadError(`Could not read local file: ${describe(err)}`, 'fetch', err);
  }

  const contentType = blob.type && blob.type.length > 0 ? blob.type : guessMime(input.uri, input.kind);
  const sizeBytes = blob.size;

  if (!Number.isFinite(sizeBytes) || sizeBytes <= 0) {
    throw new UploadError('File is empty or unreadable.', 'fetch');
  }

  // 2. Presigned URL.
  let signed;
  try {
    signed = await getUploadUrl({
      kind: input.kind,
      contentType,
      sizeBytes,
      purpose: 'ASSET',
      // The typed slot has to reach the presign too: replacing an occupied
      // comp-card slot supersedes the old photo, so the server exempts it
      // from the gallery cap — but only if it knows which slot this is.
      // Without this a talent at 15/15 is refused before the upload starts.
      ...(input.shotType !== undefined ? { shotType: input.shotType } : {}),
    });
  } catch (err) {
    throw new UploadError(asMessage(err) ?? 'Failed to get upload URL.', 'sign', err);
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

  // 4. Register the asset so it shows up in /media + on the profile.
  try {
    return await registerMedia({
      key: signed.key,
      kind: input.kind,
      isPrimary: input.isPrimary ?? false,
      sizeBytes,
      mimeType: contentType,
      ...(input.durationMs !== undefined ? { durationMs: input.durationMs } : {}),
      ...(input.dialect !== undefined ? { dialect: input.dialect } : {}),
      ...(input.thumbKey !== undefined ? { thumbKey: input.thumbKey } : {}),
      ...(input.shotType !== undefined ? { shotType: input.shotType } : {}),
      ...(input.capturedAt !== undefined ? { capturedAt: input.capturedAt } : {}),
    });
  } catch (err) {
    throw new UploadError(asMessage(err) ?? 'Failed to register asset.', 'register', err);
  }
}

function asMessage(err: unknown): string | undefined {
  if (err instanceof ApiError) return err.message;
  if (err instanceof Error) return err.message;
  return undefined;
}

function describe(err: unknown): string {
  if (err instanceof Error) return err.message;
  return String(err);
}

function guessMime(uri: string, kind: MediaKind): string {
  const lower = uri.toLowerCase();
  if (kind === 'IMAGE') {
    if (lower.endsWith('.png')) return 'image/png';
    if (lower.endsWith('.webp')) return 'image/webp';
    return 'image/jpeg';
  }
  if (kind === 'VIDEO') {
    if (lower.endsWith('.mov') || lower.endsWith('.qt')) return 'video/quicktime';
    return 'video/mp4';
  }
  if (kind === 'AUDIO') {
    if (lower.endsWith('.aac') || lower.endsWith('.m4a')) return 'audio/aac';
    if (lower.endsWith('.mp4')) return 'audio/mp4';
    return 'audio/mpeg';
  }
  return 'application/octet-stream';
}
