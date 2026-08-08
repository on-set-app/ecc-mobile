import type { ProjectView } from '../shared/dto/project';
import { MEDIA_ALLOWED_IMAGE_TYPES, MEDIA_MAX_IMAGE_BYTES } from '../shared/dto/media';
import { createProjectCoverUrl, updateProject } from './project-client';
import { UploadError } from './upload-asset';

// =============================================================================
// uploadProjectCover — presign, PUT, then hand the KEY back.
// -----------------------------------------------------------------------------
// Deliberately not a mode on uploadAsset: that pipeline ends by registering a
// MediaAsset row against a talent, and a cover is a column on a project. The
// two share a shape, not a destination.
//
// The key is what travels home, never a URL. The server builds the stored
// link from the key, which is what makes its ownership check unbypassable —
// see ProjectCoverUrlView.
// =============================================================================

type AllowedImageType = (typeof MEDIA_ALLOWED_IMAGE_TYPES)[number];

function isAllowedImageType(value: string): value is AllowedImageType {
  return (MEDIA_ALLOWED_IMAGE_TYPES as readonly string[]).includes(value);
}

/** Fallback when the platform hands back a blob with no type. */
function guessImageType(uri: string): AllowedImageType {
  const lower = uri.toLowerCase();
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.webp')) return 'image/webp';
  return 'image/jpeg';
}

export interface UploadCoverInput {
  readonly projectId: string;
  /** Local URI from expo-image-picker. */
  readonly uri: string;
}

export async function uploadProjectCover(input: UploadCoverInput): Promise<ProjectView> {
  let blob: Blob;
  try {
    const res = await fetch(input.uri);
    if (!res.ok) throw new Error(`fetch ${input.uri} -> ${res.status}`);
    blob = await res.blob();
  } catch (err) {
    throw new UploadError('Could not read the selected image.', 'fetch', err);
  }

  const contentType =
    blob.type && isAllowedImageType(blob.type) ? blob.type : guessImageType(input.uri);
  const sizeBytes = blob.size;
  if (!Number.isFinite(sizeBytes) || sizeBytes <= 0) {
    throw new UploadError('That image is empty or unreadable.', 'fetch');
  }
  // Checked here as well as server-side so an oversized pick fails before
  // the producer waits through an upload that was never going to be signed.
  if (sizeBytes > MEDIA_MAX_IMAGE_BYTES) {
    throw new UploadError('That image is too large.', 'fetch');
  }

  let signed;
  try {
    signed = await createProjectCoverUrl(input.projectId, { contentType, sizeBytes });
  } catch (err) {
    throw new UploadError('Could not start the upload.', 'sign', err);
  }

  try {
    const put = await fetch(signed.uploadUrl, {
      method: 'PUT',
      body: blob,
      headers: signed.headers,
    });
    if (!put.ok) throw new Error(`cover PUT -> ${put.status}`);
  } catch (err) {
    throw new UploadError('Upload failed.', 'put', err);
  }

  try {
    return await updateProject(input.projectId, { coverKey: signed.key });
  } catch (err) {
    // The bytes are in the bucket but nothing points at them. Saying so is
    // better than a generic failure: retrying re-uploads, which is fine.
    throw new UploadError('The image uploaded but could not be saved.', 'register', err);
  }
}
