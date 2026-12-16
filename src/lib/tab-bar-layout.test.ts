import {
  NO_TAB_BAR_INSET,
  tabBarBackgroundKind,
  TabBarBackgroundKinds,
  tabBarFloats,
  tabBarHasHairline,
  tabBarInset,
} from './tab-bar-layout';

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

  it('is always solid on Android and web, whatever the flags say', () => {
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

describe('tabBarHasHairline', () => {
  it('drops the hairline on glass only', () => {
    expect(tabBarHasHairline(TabBarBackgroundKinds.Glass)).toBe(false);
    expect(tabBarHasHairline(TabBarBackgroundKinds.Blur)).toBe(true);
    expect(tabBarHasHairline(TabBarBackgroundKinds.Solid)).toBe(true);
  });
});

describe('tabBarFloats', () => {
  it('floats on iOS only', () => {
    expect(tabBarFloats('ios')).toBe(true);
    expect(tabBarFloats('android')).toBe(false);
    expect(tabBarFloats('web')).toBe(false);
  });
});

describe('tabBarInset', () => {
  it('covers the whole bar on iOS and insets the indicator by the bar minus the safe area', () => {
    expect(tabBarInset({ platform: 'ios', tabBarHeight: 94, safeAreaBottom: 34 })).toEqual({
      overlap: 94,
      scrollIndicatorBottom: 60,
    });
  });

  it('handles an iPhone without a home indicator', () => {
    expect(tabBarInset({ platform: 'ios', tabBarHeight: 60, safeAreaBottom: 0 })).toEqual({
      overlap: 60,
      scrollIndicatorBottom: 60,
    });
  });

  it('changes nothing on Android and web', () => {
    expect(tabBarInset({ platform: 'android', tabBarHeight: 84, safeAreaBottom: 24 })).toBe(
      NO_TAB_BAR_INSET,
    );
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

  it('never returns a negative indicator inset', () => {
    expect(
      tabBarInset({ platform: 'ios', tabBarHeight: 20, safeAreaBottom: 34 }).scrollIndicatorBottom,
    ).toBe(0);
  });
});
