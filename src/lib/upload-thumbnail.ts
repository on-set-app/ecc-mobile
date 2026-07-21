import { getUploadUrl } from './media-client';

// =============================================================================
// uploadThumbnailFromUri — shared THUMBNAIL presign + PUT.
// -----------------------------------------------------------------------------
// Used by upload-video (poster frame) and upload-image (downsized grid
// thumb). Thumbnails are decorative: every failure returns null so the
// caller degrades to a plain upload instead of blocking the real asset.
// =============================================================================

export const THUMBNAIL_CONTENT_TYPE = 'image/jpeg';

export async function uploadThumbnailFromUri(
  localUri: string,
): Promise<string | null> {
  try {
    const res = await fetch(localUri);
    if (!res.ok) return null;
    const blob = await res.blob();
    if (!Number.isFinite(blob.size) || blob.size <= 0) return null;

    const signed = await getUploadUrl({
      kind: 'IMAGE',
      contentType: THUMBNAIL_CONTENT_TYPE,
      sizeBytes: blob.size,
      purpose: 'THUMBNAIL',
    });

    const putRes = await fetch(signed.uploadUrl, {
      method: 'PUT',
      body: blob,
      headers: signed.headers,
    });
    if (!putRes.ok) return null;

    return signed.key;
  } catch {
    return null;
  }
}
