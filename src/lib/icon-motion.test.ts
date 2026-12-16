import {
  ICON_SELECT_MOTION,
  iconSelectMotion,
  IconMotions,
  isTabSelected,
  type IconMotion,
} from './icon-motion';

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

describe('isTabSelected', () => {
  it('is true only for the tab navigator\'s focused route', () => {
    expect(isTabSelected({ focusedRouteKey: 'hub-1', routeKey: 'hub-1' })).toBe(true);
    expect(isTabSelected({ focusedRouteKey: 'hub-1', routeKey: 'me-1' })).toBe(false);
  });

  it('is false when the navigator has no focused route', () => {
    expect(isTabSelected({ focusedRouteKey: undefined, routeKey: 'hub-1' })).toBe(false);
  });
});

describe('select motion over a session', () => {
  const ROUTE = 'messages-1';

  /** Motions the Messages icon plays as the tab navigator's focused key changes. */
  function play(platform: string, initialKey: string, laterKeys: string[]): IconMotion[] {
    let wasSelected = isTabSelected({ focusedRouteKey: initialKey, routeKey: ROUTE });
    return laterKeys.map((focusedRouteKey) => {
      const isSelected = isTabSelected({ focusedRouteKey, routeKey: ROUTE });
      const motion = iconSelectMotion({ platform, reduceMotion: false, wasSelected, isSelected });
      wasSelected = isSelected;
      return motion;
    });
  }

  it('plays once when the tab is selected, and again after leaving and coming back', () => {
    expect(play('ios', 'hub-1', [ROUTE, ROUTE, 'hub-1', ROUTE])).toEqual([
      IconMotions.SymbolBounce,
      IconMotions.None,
      IconMotions.None,
      IconMotions.SymbolBounce,
    ]);
  });

  it('plays nothing on first mount of the already-selected tab', () => {
    expect(play('ios', ROUTE, [ROUTE])).toEqual([IconMotions.None]);
  });

  it('plays nothing when the tabs lose and regain focus (pushed screen, modal)', () => {
    // A screen pushed over the tabs does not change the tab navigator's
    // state: the focused key is the same before, during and after, however
    // many times the bar re-renders.
    for (const platform of ['ios', 'android']) {
      expect(play(platform, ROUTE, [ROUTE, ROUTE, ROUTE])).toEqual([
        IconMotions.None,
        IconMotions.None,
        IconMotions.None,
      ]);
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
