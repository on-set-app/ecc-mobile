import type { ProducerOwnView } from '../shared/dto/producer';
import { createProducerLogoUrl, updateProducerProfile } from './producer-client';
import { UploadError } from './upload-asset';
import { uploadImageForKey } from './upload-image-key';

// =============================================================================
// uploadProducerLogo — the logo half of the shared image-key pipeline.
// The key travels home, never a URL; see upload-image-key.ts.
// =============================================================================

export async function uploadProducerLogo(uri: string): Promise<ProducerOwnView> {
  const key = await uploadImageForKey(uri, (contentType, sizeBytes) =>
    createProducerLogoUrl({ contentType, sizeBytes }),
  );

  try {
    return await updateProducerProfile({ logoKey: key });
  } catch (err) {
    throw new UploadError('The logo uploaded but could not be saved.', 'register', err);
  }
}
