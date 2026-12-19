import type {
  CreateUploadUrlInput,
  CreateUploadUrlResponse,
  MediaAssetView,
  RegisterMediaInput,
  RelabelMediaInput,
  ReorderMediaInput,
} from '../shared/dto/media';
import { apiRequest } from './api';

// Thin SDK over the backend's /media endpoints. Same shape as the
// auth/talent/producer clients in this folder: each function maps 1:1 to
// a route, and the return type matches the backend Zod schema.

export function getUploadUrl(
  input: CreateUploadUrlInput,
): Promise<CreateUploadUrlResponse> {
  return apiRequest<CreateUploadUrlResponse>('/media/upload-url', {
    method: 'POST',
    body: input,
  });
}

export function registerMedia(input: RegisterMediaInput): Promise<MediaAssetView> {
  return apiRequest<MediaAssetView>('/media', { method: 'POST', body: input });
}

export function listMedia(): Promise<MediaAssetView[]> {
  return apiRequest<MediaAssetView[]>('/media', { method: 'GET' });
}

export function deleteMedia(id: string): Promise<void> {
  return apiRequest<void>(`/media/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

/**
 * Full-array replace of the gallery order — `ids` must be exactly the
 * caller's active IMAGE+VIDEO asset ids. Returns the reordered list.
 */
export function reorderMedia(input: ReorderMediaInput): Promise<MediaAssetView[]> {
  return apiRequest<MediaAssetView[]>('/media/order', { method: 'PATCH', body: input });
}

/** Set an IMAGE asset as the profile cover (primary photo). */
export function setPrimaryMedia(id: string): Promise<void> {
  return apiRequest<void>(`/media/${encodeURIComponent(id)}/primary`, {
    method: 'POST',
  });
}

/**
 * Designate a VIDEO asset as the profile showreel (Phase 4). The backend
 * demotes any other showreel in the same transaction; non-VIDEO assets are
 * rejected with `media-showreel-invalid-kind`.
 */
export function setShowreelMedia(id: string): Promise<void> {
  return apiRequest<void>(`/media/${encodeURIComponent(id)}/showreel`, {
    method: 'POST',
  });
}

/**
 * Talent profile phase (B1): make a VIDEO the introduction video. Clears the
 * previous intro; a showreel made the intro stops being the showreel (no
 * other video is promoted). An IMAGE → 400 MEDIA_INTRO_INVALID_KIND.
 */
export function setIntroVideo(id: string): Promise<MediaAssetView> {
  return apiRequest<MediaAssetView>(`/media/${encodeURIComponent(id)}/intro`, { method: 'POST' });
}

/** Stop using a video as the introduction video. Idempotent. */
export function clearIntroVideo(id: string): Promise<MediaAssetView> {
  return apiRequest<MediaAssetView>(`/media/${encodeURIComponent(id)}/intro`, { method: 'DELETE' });
}

/**
 * Talent profile phase (B1): relabel a photo's shot type or capture date
 * (IMAGE, owner only; never deletes). Into a full slot → 409
 * MEDIA_SLOT_FULL {shotType, max}; a VIDEO → 400 MEDIA_SHOT_TYPE_INVALID_KIND.
 */
export function relabelMedia(id: string, input: RelabelMediaInput): Promise<MediaAssetView> {
  return apiRequest<MediaAssetView>(`/media/${encodeURIComponent(id)}`, { method: 'PATCH', body: input });
}
