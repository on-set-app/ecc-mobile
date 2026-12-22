import {
  BackdropTextures,
  DARK_TEXTURE_OPACITY,
  SUCCESS_CHECK,
  SUCCESS_MARK_COMPACT_MAX_HEIGHT,
  successBackdrop,
  successMarkEntrance,
  successMarkMetrics,
} from './success-moment';
import { motion } from './tokens';

describe('successMarkMetrics', () => {
  it('draws the 116 pt circle with a 48 pt check and 40 below it on a normal phone', () => {
    expect(successMarkMetrics(844)).toEqual({ size: 116, checkSize: 48, gapBelow: 40 });
  });

  it('draws the 80 pt circle with 28 below it from 690 pt tall down', () => {
    expect(successMarkMetrics(SUCCESS_MARK_COMPACT_MAX_HEIGHT)).toEqual({ size: 80, checkSize: 33, gapBelow: 28 });
    expect(successMarkMetrics(667)).toEqual({ size: 80, checkSize: 33, gapBelow: 28 });
    expect(successMarkMetrics(SUCCESS_MARK_COMPACT_MAX_HEIGHT + 1).size).toBe(116);
  });
});

describe('successMarkEntrance', () => {
  it('pops the circle and then draws the check while Reduce Motion is off', () => {
    const entrance = successMarkEntrance({ reduceMotion: false });
    expect(entrance).toEqual({
      pop: { fromScale: 0.7, fromOpacity: 0, duration: 650, easing: motion.easing.spring },
      draw: { delay: 130, duration: 700, easing: [0.25, 0.1, 0.25, 1] },
    });
  });

  it('shows the mark at once under the system Reduce Motion setting', () => {
    expect(successMarkEntrance({ reduceMotion: true })).toBeNull();
  });

  it('hides the whole check before it draws: the dash is longer than the path', () => {
    // m4 12 5 5 11-11: two strokes, √50 and √242 units.
    const pathLength = Math.hypot(5, 5) + Math.hypot(11, 11);
    expect(SUCCESS_CHECK.length).toBeGreaterThan(pathLength);
  });
});

describe('successBackdrop', () => {
  it('lays the ivory texture in light and the amber one at 0.45 in dark', () => {
    expect(successBackdrop('light')).toEqual({ texture: BackdropTextures.Ivory, opacity: 1 });
    expect(successBackdrop('dark')).toEqual({ texture: BackdropTextures.Amber, opacity: DARK_TEXTURE_OPACITY });
    expect(DARK_TEXTURE_OPACITY).toBe(0.45);
  });
});
