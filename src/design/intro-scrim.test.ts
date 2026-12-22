import { WELCOME_MEDIA } from './intro-scrim';

describe('welcome photo layers', () => {
  test('the scrim runs top to bottom, from 0 to 1', () => {
    const offsets = WELCOME_MEDIA.scrim.map((stop) => stop.offset);
    expect(offsets[0]).toBe(0);
    expect(offsets[offsets.length - 1]).toBe(1);
    expect([...offsets].sort((a, b) => a - b)).toEqual(offsets);
  });

  test('the scrim is clear through the face and deepest under the panel', () => {
    const alpha = (c: string) => Number(/,\s*([\d.]+)\)$/.exec(c)?.[1]);
    const at = (offset: number) => WELCOME_MEDIA.scrim.find((s) => s.offset === offset)!;
    expect(alpha(at(0.25).color)).toBe(0);
    expect(alpha(at(0.43).color)).toBe(0);
    expect(alpha(at(1).color)).toBeGreaterThan(alpha(at(0.72).color));
  });

  test('the photo fades out inside its own box', () => {
    const { fadeFrom, fadeTo, heightRatio } = WELCOME_MEDIA.photo;
    expect(fadeFrom).toBeLessThan(fadeTo);
    expect(fadeTo).toBeLessThanOrEqual(1);
    expect(heightRatio).toBeLessThan(1);
  });
});
