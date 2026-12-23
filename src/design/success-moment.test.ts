import { SUCCESS_MARK_COMPACT_MAX_HEIGHT, successEntrance, successMarkMetrics } from './success-moment';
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

describe('successEntrance', () => {
  it('fades in once, opacity only, on the standard curve while Reduce Motion is off', () => {
    const entrance = successEntrance({ reduceMotion: false });
    expect(entrance).toEqual({
      fromOpacity: 0,
      duration: motion.duration.base,
      easing: motion.easing.standard,
    });
    // Short and quiet: no longer than a quarter second.
    expect(entrance?.duration).toBeGreaterThanOrEqual(200);
    expect(entrance?.duration).toBeLessThanOrEqual(250);
    // Nothing but opacity: no scale, no spring, no drawing.
    expect(Object.keys(entrance ?? {}).sort()).toEqual(['duration', 'easing', 'fromOpacity']);
    expect(entrance?.easing).not.toEqual(motion.easing.spring);
  });

  it('shows the moment at once under the system Reduce Motion setting', () => {
    expect(successEntrance({ reduceMotion: true })).toBeNull();
  });
});
