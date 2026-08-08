import { MEDIA_ALLOWED_IMAGE_TYPES, MEDIA_MAX_IMAGE_BYTES } from '../shared/dto/media';
import { UploadError } from './upload-asset';

// =============================================================================
// uploadImageForKey — read, presign, PUT, return the KEY.
// -----------------------------------------------------------------------------
// Shared by the project cover and the producer logo. Both mint keys under
// their own prefix from their own ownership-checked endpoint, and both hand
// the key back rather than a URL: the server is the only thing that turns a
// key into a stored link, which is what makes those ownership checks
// unbypassable.
//
// Deliberately not folded into uploadAsset — that pipeline ends by
// registering a MediaAsset row against a talent. Same shape, different
// destination.
// =============================================================================

export type AllowedImageType = (typeof MEDIA_ALLOWED_IMAGE_TYPES)[number];

export interface PresignedTarget {
  readonly key: string;
  readonly uploadUrl: string;
  readonly headers: Record<string, string>;
}

export type PresignFn = (
  contentType: AllowedImageType,
  sizeBytes: number,
) => Promise<PresignedTarget>;

function isAllowedImageType(value: string): value is AllowedImageType {
  return (MEDIA_ALLOWED_IMAGE_TYPES as readonly string[]).includes(value);
}

/** Fallback when the platform hands back a blob with no type. */
export function guessImageType(uri: string): AllowedImageType {
  const lower = uri.toLowerCase();
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.webp')) return 'image/webp';
  return 'image/jpeg';
}

export async function uploadImageForKey(uri: string, presign: PresignFn): Promise<string> {
  let blob: Blob;
  try {
    const res = await fetch(uri);
    if (!res.ok) throw new Error(`fetch ${uri} -> ${res.status}`);
    blob = await res.blob();
  } catch (err) {
    throw new UploadError('Could not read the selected image.', 'fetch', err);
  }

  const contentType =
    blob.type && isAllowedImageType(blob.type) ? blob.type : guessImageType(uri);
  const sizeBytes = blob.size;
  if (!Number.isFinite(sizeBytes) || sizeBytes <= 0) {
    throw new UploadError('That image is empty or unreadable.', 'fetch');
  }
  // Checked here as well as server-side so an oversized pick fails before
  // the producer waits through an upload that was never going to be signed.
  if (sizeBytes > MEDIA_MAX_IMAGE_BYTES) {
    throw new UploadError('That image is too large.', 'fetch');
  }

  let target: PresignedTarget;
  try {
    target = await presign(contentType, sizeBytes);
  } catch (err) {
    throw new UploadError('Could not start the upload.', 'sign', err);
  }

  try {
    const put = await fetch(target.uploadUrl, {
      method: 'PUT',
      body: blob,
      headers: target.headers,
    });
    if (!put.ok) throw new Error(`image PUT -> ${put.status}`);
  } catch (err) {
    throw new UploadError('Upload failed.', 'put', err);
  }

  return target.key;
}
