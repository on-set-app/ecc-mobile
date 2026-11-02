import { normaliseDurationMs, resolveVideoDurationMs } from './video-duration';

jest.mock('react-native', () => ({ Platform: { OS: 'ios' } }));

describe('video duration', () => {
  it('accepts a positive reported duration, rounded', () => {
    expect(normaliseDurationMs(12_345.6)).toBe(12_346);
  });

  it('treats null, zero, negative and NaN as unknown', () => {
    for (const value of [null, undefined, 0, -5, Number.NaN]) {
      expect(normaliseDurationMs(value)).toBeNull();
    }
  });

  it('returns null on native when the picker reported nothing — the submit is refused', async () => {
    await expect(resolveVideoDurationMs('file:///a.mp4', null)).resolves.toBeNull();
    await expect(resolveVideoDurationMs('file:///a.mp4', 9000)).resolves.toBe(9000);
  });
});
