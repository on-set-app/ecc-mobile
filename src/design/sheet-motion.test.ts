import { sheetMotion } from './sheet-motion';
import { motion } from './tokens';

describe('sheetMotion', () => {
  it('slides the sheet from below the window, entering slower than it leaves', () => {
    const m = sheetMotion({ motionAllowed: true, windowHeight: 844 });
    expect(m.slides).toBe(true);
    expect(m.offscreen).toBe(844);
    expect(m.enter.duration).toBe(motion.duration.slow);
    expect(m.exit.duration).toBeLessThan(m.enter.duration);
    expect(m.enter.easing).toEqual(motion.easing.emphasized);
  });

  it('moves nothing under Reduce Motion: a quick fade in and out', () => {
    const m = sheetMotion({ motionAllowed: false, windowHeight: 844 });
    expect(m.slides).toBe(false);
    expect(m.offscreen).toBe(0);
    expect(m.enter.duration).toBe(motion.duration.fast);
    expect(m.exit.duration).toBe(motion.duration.fast);
  });

  it('never starts above the resting place', () => {
    expect(sheetMotion({ motionAllowed: true, windowHeight: 0 }).offscreen).toBe(0);
  });
});
