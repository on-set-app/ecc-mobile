import { applicantPhotos } from './applicant-photos';
import type { MediaAssetView } from '../shared/dto/media';

const m = (id: string, over: Partial<MediaAssetView> = {}): MediaAssetView =>
  ({
    id, kind: 'IMAGE', url: `https://img.test/${id}.jpg`, thumbUrl: null, durationMs: null, sizeBytes: null,
    mimeType: 'image/jpeg', isPrimary: false, isShowreel: false, isIntro: false, shotType: null, capturedAt: null,
    createdAt: '2026-10-01T10:00:00.000Z', ...over,
  }) as MediaAssetView;

describe('applicant photos', () => {
  it('leads with the picks, then the profile photos, none twice', () => {
    const profile = { media: [m('head', { isPrimary: true }), m('full'), m('side')], primaryPhotoUrl: 'https://img.test/head.jpg' };
    const { photos, media } = applicantPhotos(profile, [m('side'), m('extra')]);
    expect(photos.map((p) => p.id)).toEqual(['side', 'extra', 'head', 'full']);
    // A pick the gallery lacks is added after the profile's media, and opens there.
    expect(media.map((x) => x.id)).toEqual(['head', 'full', 'side', 'extra']);
    expect(photos.find((p) => p.id === 'extra')?.mediaIndex).toBe(3);
    expect(photos.find((p) => p.id === 'side')?.mediaIndex).toBe(2);
  });

  it('is the profile hero with no picks, and skips picked videos', () => {
    const profile = { media: [m('head', { isPrimary: true }), m('reel', { kind: 'VIDEO' })], primaryPhotoUrl: null };
    expect(applicantPhotos(profile, [m('reel', { kind: 'VIDEO' })]).photos.map((p) => p.id)).toEqual(['head']);
  });
});
