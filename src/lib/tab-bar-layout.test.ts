import {
  FLOATING_TAB_BAR_HEIGHT,
  FLOATING_TAB_BAR_MAX_WIDTH,
  floatingTabBarBottom,
  floatingTabBarFrame,
  floatingTabItemHeight,
  NO_TAB_BAR_INSET,
  tabBarBackgroundKind,
  TabBarBackgroundKinds,
  tabBarFloats,
  tabBarHasOutline,
  tabBarInset,
  tabItemsMeetTouchTarget,
} from './tab-bar-layout';
import { MIN_TOUCH_TARGET, space } from '../design/tokens';

const PHONE = { windowWidth: 393, safeAreaBottom: 34, safeAreaLeft: 0, safeAreaRight: 0 };

describe('tabBarBackgroundKind', () => {
  it('uses Liquid Glass on iOS when it is available', () => {
    expect(
      tabBarBackgroundKind({ platform: 'ios', glassAvailable: true, reduceTransparency: false }),
    ).toBe(TabBarBackgroundKinds.Glass);
  });

  it('falls back to blur on older iOS', () => {
    expect(
      tabBarBackgroundKind({ platform: 'ios', glassAvailable: false, reduceTransparency: false }),
    ).toBe(TabBarBackgroundKinds.Blur);
  });

  it('is solid on iOS with Reduce Transparency, glass or not', () => {
    for (const glassAvailable of [true, false]) {
      expect(
        tabBarBackgroundKind({ platform: 'ios', glassAvailable, reduceTransparency: true }),
      ).toBe(TabBarBackgroundKinds.Solid);
    }
  });

  it('is always solid on Android and web, whatever the flags say (Android floats, solid)', () => {
    for (const platform of ['android', 'web']) {
      for (const glassAvailable of [true, false]) {
        for (const reduceTransparency of [true, false]) {
          expect(tabBarBackgroundKind({ platform, glassAvailable, reduceTransparency })).toBe(
            TabBarBackgroundKinds.Solid,
          );
        }
      }
    }
  });
});

describe('tabBarHasOutline', () => {
  it('drops the outline on glass only', () => {
    expect(tabBarHasOutline(TabBarBackgroundKinds.Glass)).toBe(false);
    expect(tabBarHasOutline(TabBarBackgroundKinds.Blur)).toBe(true);
    expect(tabBarHasOutline(TabBarBackgroundKinds.Solid)).toBe(true);
  });
});

describe('tabBarFloats', () => {
  it('floats on iOS and Android, docks on web', () => {
    expect(tabBarFloats('ios')).toBe(true);
    expect(tabBarFloats('android')).toBe(true);
    expect(tabBarFloats('web')).toBe(false);
  });
});

describe('floatingTabBarBottom', () => {
  it('sits on the safe-area line above a home indicator', () => {
    expect(floatingTabBarBottom(34)).toBe(34);
  });

  it('keeps a gap on devices without one', () => {
    expect(floatingTabBarBottom(0)).toBe(space[3]);
  });

  it('treats a bad inset as none', () => {
    expect(floatingTabBarBottom(Number.NaN)).toBe(space[3]);
    expect(floatingTabBarBottom(-10)).toBe(space[3]);
  });
});

describe('floatingTabBarFrame', () => {
  it('is a capsule inset by the gutter on a phone', () => {
    expect(floatingTabBarFrame(PHONE)).toEqual({
      height: FLOATING_TAB_BAR_HEIGHT,
      bottom: 34,
      sideInset: space[4],
      cornerRadius: FLOATING_TAB_BAR_HEIGHT / 2,
      paddingVertical: space[1],
      paddingHorizontal: space[2],
    });
  });

  it('adds the side safe area when the screen is too narrow to centre', () => {
    const frame = floatingTabBarFrame({
      windowWidth: 560,
      safeAreaBottom: 21,
      safeAreaLeft: 59,
      safeAreaRight: 59,
    });
    expect(frame.sideInset).toBe(space[4] + 59);
    expect(frame.bottom).toBe(21);
  });

  it('caps the width and centres the capsule on a wide screen', () => {
    const windowWidth = 1024;
    const frame = floatingTabBarFrame({ ...PHONE, windowWidth });
    expect(windowWidth - 2 * frame.sideInset).toBe(FLOATING_TAB_BAR_MAX_WIDTH);
  });

  it('uses the same inset on both sides, so RTL needs nothing of its own', () => {
    const frame = floatingTabBarFrame({ ...PHONE, safeAreaLeft: 0, safeAreaRight: 47 });
    expect(frame.sideInset).toBe(space[4] + 47);
  });
});

describe('tabItemsMeetTouchTarget', () => {
  it('keeps five tabs at or above the touch target on the smallest phone', () => {
    const frame = floatingTabBarFrame({ ...PHONE, windowWidth: 320, safeAreaBottom: 0 });
    expect(floatingTabItemHeight(frame)).toBeGreaterThanOrEqual(MIN_TOUCH_TARGET);
    expect(tabItemsMeetTouchTarget({ frame, windowWidth: 320, visibleTabs: 5 })).toBe(true);
  });

  it('flags a bar too crowded for its tabs', () => {
    const frame = floatingTabBarFrame(PHONE);
    expect(tabItemsMeetTouchTarget({ frame, windowWidth: PHONE.windowWidth, visibleTabs: 8 })).toBe(
      false,
    );
  });
});

describe('tabBarInset', () => {
  it('covers the capsule and the lift beneath it; the indicator stops at the capsule', () => {
    expect(tabBarInset({ platform: 'ios', tabBarHeight: 60, safeAreaBottom: 34 })).toEqual({
      overlap: 94,
      scrollIndicatorBottom: 60,
    });
  });

  it('handles an iPhone without a home indicator', () => {
    expect(tabBarInset({ platform: 'ios', tabBarHeight: 60, safeAreaBottom: 0 })).toEqual({
      overlap: 60 + space[3],
      scrollIndicatorBottom: 60 + space[3],
    });
  });

  it('insets Android the same way, since the bar floats there too', () => {
    expect(tabBarInset({ platform: 'android', tabBarHeight: 60, safeAreaBottom: 24 })).toEqual({
      overlap: 84,
      scrollIndicatorBottom: 60,
    });
  });

  it('changes nothing on web', () => {
    expect(tabBarInset({ platform: 'web', tabBarHeight: 60, safeAreaBottom: 0 })).toBe(
      NO_TAB_BAR_INSET,
    );
  });

  it('is zero outside the tab navigator (no measured height)', () => {
    expect(tabBarInset({ platform: 'ios', tabBarHeight: undefined, safeAreaBottom: 34 })).toBe(
      NO_TAB_BAR_INSET,
    );
  });

  it('ignores a non-positive or non-finite height', () => {
    expect(tabBarInset({ platform: 'ios', tabBarHeight: 0, safeAreaBottom: 34 })).toBe(
      NO_TAB_BAR_INSET,
    );
    expect(tabBarInset({ platform: 'ios', tabBarHeight: Number.NaN, safeAreaBottom: 34 })).toBe(
      NO_TAB_BAR_INSET,
    );
  });

  it('never stops the indicator inside the capsule', () => {
    const inset = tabBarInset({ platform: 'ios', tabBarHeight: 60, safeAreaBottom: Number.NaN });
    expect(inset.scrollIndicatorBottom).toBeGreaterThanOrEqual(60);
  });
});
