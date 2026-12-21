import type { MediaAssetView } from '../shared/dto/media';
import { currentIntroId, introVideoChange, introVideoOptions } from './intro-video-pick';

function asset(id: string, over: Partial<MediaAssetView> = {}): MediaAssetView {
  return {
    id,
    kind: 'VIDEO',
    url: `https://cdn/${id}.mp4`,
    thumbUrl: `https://cdn/${id}.jpg`,
    durationMs: 20000,
    sizeBytes: null,
    mimeType: null,
    isPrimary: false,
    isShowreel: false,
    isIntro: false,
    shotType: null,
    capturedAt: null,
    createdAt: '2026-11-01T00:00:00.000Z',
    ...over,
  };
}

describe('introVideoOptions', () => {
  test('videos only, in gallery order, with the intro and the showreel marked', () => {
    const options = introVideoOptions([
      asset('p', { kind: 'IMAGE', shotType: 'HEADSHOT' }),
      asset('reel', { isShowreel: true }),
      asset('intro', { isIntro: true }),
      asset('clip'),
    ]);
    expect(options.map((o) => [o.id, o.isIntro, o.isShowreel])).toEqual([
      ['reel', false, true],
      ['intro', true, false],
      ['clip', false, false],
    ]);
    expect(currentIntroId(options)).toBe('intro');
  });

  test('an older server sends no isIntro: nothing is the intro', () => {
    const { isIntro: _omit, ...old } = asset('v');
    expect(currentIntroId(introVideoOptions([old]))).toBeNull();
  });

  test('a video flagged both ways reads as the intro, never the showreel', () => {
    expect(introVideoOptions([asset('v', { isIntro: true, isShowreel: true })])[0]).toMatchObject({
      isIntro: true,
      isShowreel: false,
    });
  });
});

describe('introVideoChange', () => {
  test('nothing when unchanged', () => {
    expect(introVideoChange(null, null)).toBeNull();
    expect(introVideoChange('a', 'a')).toBeNull();
  });

  test('set the chosen video (the server clears the previous intro)', () => {
    expect(introVideoChange(null, 'a')).toEqual({ kind: 'set', id: 'a' });
    expect(introVideoChange('a', 'b')).toEqual({ kind: 'set', id: 'b' });
  });

  test('"none" clears the current intro', () => {
    expect(introVideoChange('a', null)).toEqual({ kind: 'clear', id: 'a' });
  });
});
