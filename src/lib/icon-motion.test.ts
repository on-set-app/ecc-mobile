import { ICON_SELECT_MOTION, iconSelectMotion, IconMotions } from './icon-motion';

const select = { wasSelected: false, isSelected: true, reduceMotion: false };

describe('iconSelectMotion', () => {
  it('bounces the SF Symbol on iOS when a tab becomes selected', () => {
    expect(iconSelectMotion({ ...select, platform: 'ios' })).toBe(IconMotions.SymbolBounce);
  });

  it('springs the glyph on Android when a tab becomes selected', () => {
    expect(iconSelectMotion({ ...select, platform: 'android' })).toBe(IconMotions.ScaleSpring);
  });

  it('does nothing on web', () => {
    expect(iconSelectMotion({ ...select, platform: 'web' })).toBe(IconMotions.None);
  });

  it('never moves under Reduce Motion', () => {
    for (const platform of ['ios', 'android', 'web']) {
      expect(iconSelectMotion({ ...select, platform, reduceMotion: true })).toBe(IconMotions.None);
    }
  });

  it('does not replay while the tab stays selected (re-render, first mount)', () => {
    for (const platform of ['ios', 'android']) {
      expect(
        iconSelectMotion({ platform, reduceMotion: false, wasSelected: true, isSelected: true }),
      ).toBe(IconMotions.None);
    }
  });

  it('does not play on deselection or while unselected', () => {
    for (const platform of ['ios', 'android']) {
      expect(
        iconSelectMotion({ platform, reduceMotion: false, wasSelected: true, isSelected: false }),
      ).toBe(IconMotions.None);
      expect(
        iconSelectMotion({ platform, reduceMotion: false, wasSelected: false, isSelected: false }),
      ).toBe(IconMotions.None);
    }
  });
});

describe('ICON_SELECT_MOTION', () => {
  it('stays short and subtle', () => {
    expect(ICON_SELECT_MOTION.springDurationMs).toBeLessThanOrEqual(250);
    expect(ICON_SELECT_MOTION.springFromScale).toBeGreaterThanOrEqual(0.8);
    expect(ICON_SELECT_MOTION.springFromScale).toBeLessThan(1);
    expect(ICON_SELECT_MOTION.springDampingRatio).toBeLessThanOrEqual(1);
  });
});
