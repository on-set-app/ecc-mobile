import type { MediaAssetView } from '../shared/dto/media';
import {
  addsToSlot,
  galleryShotGroups,
  galleryShotLimit,
  isPortfolioAsset,
  isReplaceSlot,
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
    expect(shotTypeRoom(assets, 'NATURAL', true, 'NATURAL-0')).toBe(1);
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

  test('an old server offers no natural', () => {
    const photo = asset('p');
    expect(relabelChoices(photo, [photo], false).map((c) => c.shotType)).not.toContain('NATURAL');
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
