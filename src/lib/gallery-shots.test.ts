import type { MediaAssetView } from '../shared/dto/media';
import {
  addsToSlot,
  galleryAssetActions,
  galleryShotGroups,
  galleryShotLimit,
  isPortfolioAsset,
  isReplaceSlot,
  managedPhotos,
  photosOfGroup,
  relabelChoices,
  shotTypeRoom,
  slotFullError,
} from './gallery-shots';

function asset(id: string, over: Partial<MediaAssetView> = {}): MediaAssetView {
  return {
    id,
    kind: 'IMAGE',
    url: `https://cdn/${id}.jpg`,
    thumbUrl: null,
    durationMs: null,
    sizeBytes: null,
    mimeType: null,
    isPrimary: false,
    isShowreel: false,
    shotType: 'OTHER',
    capturedAt: null,
    createdAt: '2026-11-01T00:00:00.000Z',
    ...over,
  };
}

const many = (shotType: MediaAssetView['shotType'], n: number) =>
  Array.from({ length: n }, (_, i) => asset(`${shotType}-${i}`, { shotType }));

describe('shot limits', () => {
  test('the phase: 4 digitals, 6 natural, one of each typed slot, portfolio unlimited', () => {
    expect(galleryShotLimit('DIGITALS', true)).toBe(4);
    expect(galleryShotLimit('NATURAL', true)).toBe(6);
    expect(galleryShotLimit('HEADSHOT', true)).toBe(1);
    expect(galleryShotLimit('OTHER', true)).toBeNull();
  });

  test('a server before the phase keeps one digitals photo and no natural', () => {
    expect(galleryShotLimit('DIGITALS', false)).toBe(1);
    expect(galleryShotLimit('NATURAL', false)).toBe(0);
    expect(galleryShotLimit('PROFILE', false)).toBe(1);
    expect(galleryShotGroups(false)).not.toContain('NATURAL');
    expect(galleryShotGroups(true)).toEqual(['HEADSHOT', 'FULL_BODY', 'PROFILE', 'THREE_QUARTER', 'DIGITALS', 'NATURAL']);
  });

  test('one-photo groups are replaced by a new upload; the others add', () => {
    expect(isReplaceSlot('HEADSHOT', true)).toBe(true);
    expect(isReplaceSlot('DIGITALS', true)).toBe(false);
    expect(isReplaceSlot('DIGITALS', false)).toBe(true);
    expect(isReplaceSlot('NATURAL', true)).toBe(false);
  });
});

describe('addToSlot (delta 2)', () => {
  test('digitals and natural uploads add a cell once the server knows the phase', () => {
    expect(addsToSlot('DIGITALS', true)).toBe(true);
    expect(addsToSlot('NATURAL', true)).toBe(true);
  });

  test('one-photo slots, and digitals on an old server, replace instead', () => {
    expect(addsToSlot('HEADSHOT', true)).toBe(false);
    expect(addsToSlot('THREE_QUARTER', true)).toBe(false);
    expect(addsToSlot('DIGITALS', false)).toBe(false);
  });
});

describe('slot counting', () => {
  const assets = [...many('DIGITALS', 3), ...many('NATURAL', 6), asset('h', { shotType: 'HEADSHOT' })];

  test('room left per type', () => {
    expect(shotTypeRoom(assets, 'DIGITALS', true)).toBe(1);
    expect(shotTypeRoom(assets, 'NATURAL', true)).toBe(0);
    expect(shotTypeRoom(assets, 'HEADSHOT', true)).toBe(0);
    expect(shotTypeRoom(assets, 'FULL_BODY', true)).toBe(1);
    expect(shotTypeRoom(assets, 'OTHER', true)).toBeNull();
  });

  test('a photo already of the type takes no new room', () => {
    expect(shotTypeRoom(assets, 'NATURAL', true, { movingId: 'NATURAL-0' })).toBe(1);
  });

  test('a running upload takes a cell in its type', () => {
    expect(shotTypeRoom(assets, 'DIGITALS', true, { uploading: 'DIGITALS' })).toBe(0);
    expect(shotTypeRoom(assets, 'FULL_BODY', true, { uploading: 'FULL_BODY' })).toBe(0);
    expect(shotTypeRoom(assets, 'FULL_BODY', true, { uploading: 'DIGITALS' })).toBe(1);
  });

  test('videos never count as photos of a type', () => {
    const withVideo = [...many('DIGITALS', 3), asset('v', { kind: 'VIDEO', shotType: null })];
    expect(photosOfGroup(withVideo, 'DIGITALS')).toHaveLength(3);
  });

  test('portfolio: videos, OTHER, untyped and natural on an old server', () => {
    expect(isPortfolioAsset(asset('v', { kind: 'VIDEO', shotType: null }), true)).toBe(true);
    expect(isPortfolioAsset(asset('o'), true)).toBe(true);
    expect(isPortfolioAsset(asset('u', { shotType: null }), true)).toBe(true);
    expect(isPortfolioAsset(asset('n', { shotType: 'NATURAL' }), true)).toBe(false);
    expect(isPortfolioAsset(asset('n', { shotType: 'NATURAL' }), false)).toBe(true);
    expect(isPortfolioAsset(asset('d', { shotType: 'DIGITALS' }), true)).toBe(false);
  });
});

describe('relabel choices', () => {
  test('every type with portfolio last; the current one marked; full ones flagged', () => {
    const photo = asset('p');
    const assets = [photo, ...many('NATURAL', 6), asset('h', { shotType: 'HEADSHOT' })];
    const choices = relabelChoices(photo, assets, true);
    expect(choices.map((c) => c.shotType)).toEqual([
      'HEADSHOT',
      'FULL_BODY',
      'PROFILE',
      'THREE_QUARTER',
      'DIGITALS',
      'NATURAL',
      'OTHER',
    ]);
    expect(choices.find((c) => c.current)?.shotType).toBe('OTHER');
    expect(choices.filter((c) => c.full).map((c) => c.shotType)).toEqual(['HEADSHOT', 'NATURAL']);
  });

  test('its own type is never full', () => {
    const photo = asset('h', { shotType: 'HEADSHOT' });
    const choices = relabelChoices(photo, [photo], true);
    expect(choices.find((c) => c.shotType === 'HEADSHOT')).toEqual({ shotType: 'HEADSHOT', current: true, full: false });
  });

  test('the type of a running upload is not offered', () => {
    const photo = asset('p');
    const choices = relabelChoices(photo, [photo], true, 'HEADSHOT');
    expect(choices.map((c) => c.shotType)).not.toContain('HEADSHOT');
    expect(choices.find((c) => c.shotType === 'DIGITALS')?.full).toBe(false);
  });

  test('a running upload into its own type keeps that type listed as current', () => {
    const photo = asset('d', { shotType: 'DIGITALS' });
    const choices = relabelChoices(photo, [photo], true, 'DIGITALS');
    expect(choices.find((c) => c.shotType === 'DIGITALS')).toEqual({ shotType: 'DIGITALS', current: true, full: false });
  });

  test('a running upload fills the last digital cell', () => {
    const photo = asset('p');
    const assets = [photo, ...many('DIGITALS', 3)];
    expect(relabelChoices(photo, assets, true).find((c) => c.shotType === 'DIGITALS')?.full).toBe(false);
    expect(relabelChoices(photo, assets, true, 'NATURAL').find((c) => c.shotType === 'DIGITALS')?.full).toBe(false);
  });

  test('an old server offers no natural', () => {
    const photo = asset('p');
    expect(relabelChoices(photo, [photo], false).map((c) => c.shotType)).not.toContain('NATURAL');
  });
});

describe('gallery item menu', () => {
  test('profile-phase server: a one-photo slot can be replaced and relabelled', () => {
    const photo = asset('h', { shotType: 'HEADSHOT' });
    expect(galleryAssetActions(photo, [photo], true)).toEqual(['replace', 'changeShot', 'setCover', 'remove']);
  });

  test('older server: no shot type change (no relabel PATCH there)', () => {
    const photo = asset('h', { shotType: 'HEADSHOT' });
    expect(galleryAssetActions(photo, [photo], false)).toEqual(['replace', 'setCover', 'remove']);
    const digital = asset('d', { shotType: 'DIGITALS' });
    expect(galleryAssetActions(digital, [digital], false)).toEqual(['replace', 'setCover', 'remove']);
  });

  test('group photos: no replace; the cover offers no "set as cover"', () => {
    const digital = asset('d', { shotType: 'DIGITALS', isPrimary: true });
    expect(galleryAssetActions(digital, [digital], true)).toEqual(['changeShot', 'remove']);
  });

  test('portfolio items move within the portfolio; videos can become the showreel', () => {
    const first = asset('a');
    const video = asset('v', { kind: 'VIDEO', shotType: null });
    const showreel = asset('s', { kind: 'VIDEO', shotType: null, isShowreel: true });
    const all = [first, video, showreel];
    expect(galleryAssetActions(first, all, true)).toEqual(['changeShot', 'setCover', 'moveLater', 'remove']);
    expect(galleryAssetActions(video, all, true)).toEqual(['setShowreel', 'moveEarlier', 'moveLater', 'remove']);
    expect(galleryAssetActions(showreel, all, false)).toEqual(['moveEarlier', 'remove']);
  });
});

describe('slotFullError', () => {
  const full = { status: 409, code: 'MEDIA_SLOT_FULL', params: { shotType: 'DIGITALS', max: 4 } };

  test('a relabel throws the API error itself', () => {
    expect(slotFullError(full)).toBe(full);
  });

  test('an upload wraps it in its cause (upload-url refused before any bytes move)', () => {
    expect(slotFullError(Object.assign(new Error('sign'), { cause: full }))).toBe(full);
  });

  test('anything else is not a full slot', () => {
    expect(slotFullError(new Error('network'))).toBeNull();
    expect(slotFullError({ code: 'VALIDATION_FAILED' })).toBeNull();
    expect(slotFullError(Object.assign(new Error('x'), { cause: { code: 'OTHER' } }))).toBeNull();
    expect(slotFullError(null)).toBeNull();
  });
});

describe('managedPhotos', () => {
  test('slots first, then digitals and natural photos, then portfolio photos; no videos', () => {
    const assets = [
      asset('p1', { shotType: 'OTHER' }),
      asset('n1', { shotType: 'NATURAL' }),
      asset('v1', { kind: 'VIDEO', shotType: null }),
      asset('d1', { shotType: 'DIGITALS' }),
      asset('h1', { shotType: 'HEADSHOT' }),
      asset('f1', { shotType: 'FULL_BODY' }),
      asset('p2', { shotType: null }),
    ];
    const photos = managedPhotos(assets, true);
    expect(photos.map((p) => p.id)).toEqual(['h1', 'f1', 'd1', 'n1', 'p1', 'p2']);
    expect(photos[0].mediaIndex).toBe(4);
  });

  test('before the phase, natural photos are portfolio photos', () => {
    const assets = [asset('n1', { shotType: 'NATURAL' }), asset('h1', { shotType: 'HEADSHOT' })];
    expect(managedPhotos(assets, false).map((p) => p.id)).toEqual(['h1', 'n1']);
  });
});
