import type { MediaAssetView } from '../shared/dto/media';

import { heroPhotos, type HeroPhoto } from './profile-view-model';

// =============================================================================
// Applicant photos — the large photo area at the top of the applicant page.
// -----------------------------------------------------------------------------
// The photos the talent picked for this application lead, then the
// profile's own hero photos (no photo twice). The full-screen viewer pages
// through the profile's media with the application's own files after it, so
// the profile tabs' indexes stay right and a picked file the gallery no
// longer holds still opens.
// =============================================================================

export interface ApplicantPhotos {
  readonly media: MediaAssetView[];
  readonly photos: HeroPhoto[];
}

export function applicantPhotos(
  profile: { readonly media: MediaAssetView[]; readonly primaryPhotoUrl: string | null },
  picks: readonly MediaAssetView[],
): ApplicantPhotos {
  const known = new Set(profile.media.map((m) => m.id));
  const media = [...profile.media, ...picks.filter((p) => !known.has(p.id))];
  const picked: HeroPhoto[] = picks
    .filter((p) => p.kind === 'IMAGE')
    .map((p) => ({
      id: p.id,
      url: p.url,
      shotType: p.shotType,
      capturedAt: p.capturedAt,
      mediaIndex: media.findIndex((m) => m.id === p.id),
    }));
  const pickedIds = new Set(picked.map((p) => p.id));
  const rest = heroPhotos({ media: profile.media, primaryPhotoUrl: profile.primaryPhotoUrl }).filter(
    (photo) => !pickedIds.has(photo.id),
  );
  return { media, photos: [...picked, ...rest] };
}
