import type { ProjectView } from '../shared/dto/project';
import { createProjectCoverUrl, updateProject } from './project-client';
import { UploadError } from './upload-asset';
import { uploadImageForKey } from './upload-image-key';

// =============================================================================
// uploadProjectCover — the cover half of the shared image-key pipeline.
// The key travels home, never a URL; see upload-image-key.ts.
// =============================================================================

export interface UploadCoverInput {
  readonly projectId: string;
  /** Local URI from expo-image-picker. */
  readonly uri: string;
}

export async function uploadProjectCover(input: UploadCoverInput): Promise<ProjectView> {
  const key = await uploadImageForKey(input.uri, (contentType, sizeBytes) =>
    createProjectCoverUrl(input.projectId, { contentType, sizeBytes }),
  );

  try {
    return await updateProject(input.projectId, { coverKey: key });
  } catch (err) {
    // The bytes are in the bucket but nothing points at them. Saying so is
    // better than a generic failure: retrying re-uploads, which is fine.
    throw new UploadError('The image uploaded but could not be saved.', 'register', err);
  }
}
