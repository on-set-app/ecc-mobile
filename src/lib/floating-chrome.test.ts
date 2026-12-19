import { MIN_TOUCH_TARGET } from '../design/tokens';
import {
  FLOATING_ACTION_BAR_HEIGHT,
  FLOATING_ACTION_ITEM_SIZE,
  FLOATING_CHROME_MAX_WIDTH,
  floatingActionBarFrame,
  floatingActionBarInset,
  floatingChromeKind,
  FloatingChromeKinds,
  roundButtonMetrics,
  RoundButtonSizes,
  translucentChromeAllowed,
} from './floating-chrome';
import { FLOATING_TAB_BAR_MAX_WIDTH, tabBarBackgroundKind, TabBarBackgroundKinds } from './tab-bar-layout';

const BOOLS = [true, false] as const;

function everySetting(platforms: readonly string[]) {
  return platforms.flatMap((platform) =>
    BOOLS.flatMap((glassAvailable) =>
      BOOLS.flatMap((reduceTransparency) =>
        BOOLS.map((increaseContrast) => ({
          platform,
          glassAvailable,
          reduceTransparency,
          increaseContrast,
        })),
      ),
    ),
  );
}

describe('floatingChromeKind', () => {
  const SETTINGS_OFF = { reduceTransparency: false, increaseContrast: false };

  it('is Liquid Glass on iOS 26+ with transparency allowed', () => {
    expect(floatingChromeKind({ platform: 'ios', glassAvailable: true, ...SETTINGS_OFF })).toBe(
      FloatingChromeKinds.Glass,
    );
  });

  it('is solid on older iOS (no blur step, unlike the tab bar)', () => {
    expect(floatingChromeKind({ platform: 'ios', glassAvailable: false, ...SETTINGS_OFF })).toBe(
      FloatingChromeKinds.Solid,
    );
  });

  it('is solid on iOS 26+ with Reduce Transparency or Increase Contrast', () => {
    for (const [reduceTransparency, increaseContrast] of [
      [true, false],
      [false, true],
      [true, true],
    ] as const) {
      expect(
        floatingChromeKind({ platform: 'ios', glassAvailable: true, reduceTransparency, increaseContrast }),
      ).toBe(FloatingChromeKinds.Solid);
    }
  });

  it('is always solid on Android and web, whatever the flags say', () => {
    for (const settings of everySetting(['android', 'web'])) {
      expect(floatingChromeKind(settings)).toBe(FloatingChromeKinds.Solid);
    }
  });

  it('is glass in exactly one case of every combination', () => {
    const glass = everySetting(['ios', 'android', 'web']).filter(
      (settings) => floatingChromeKind(settings) === FloatingChromeKinds.Glass,
    );
    expect(glass).toEqual([
      { platform: 'ios', glassAvailable: true, reduceTransparency: false, increaseContrast: false },
    ]);
  });
});

describe('one material rule for all floating chrome', () => {
  it('translucency is allowed only on iOS with both settings off', () => {
    expect(translucentChromeAllowed({ platform: 'ios', reduceTransparency: false, increaseContrast: false })).toBe(true);
    expect(translucentChromeAllowed({ platform: 'ios', reduceTransparency: true, increaseContrast: false })).toBe(false);
    expect(translucentChromeAllowed({ platform: 'ios', reduceTransparency: false, increaseContrast: true })).toBe(false);
    expect(translucentChromeAllowed({ platform: 'android', reduceTransparency: false, increaseContrast: false })).toBe(false);
  });

  it('the tab bar and the floating controls agree on glass and on solid', () => {
    for (const settings of everySetting(['ios', 'android', 'web'])) {
      const chrome = floatingChromeKind(settings);
      const tabBar = tabBarBackgroundKind(settings);
      // Glass on one means glass on the other; the tab bar's extra blur step
      // replaces only what is solid for the floating controls.
      expect(chrome === FloatingChromeKinds.Glass).toBe(tabBar === TabBarBackgroundKinds.Glass);
      if (tabBar === TabBarBackgroundKinds.Solid) expect(chrome).toBe(FloatingChromeKinds.Solid);
    }
  });

  it('capsules share one maximum width', () => {
    expect(FLOATING_TAB_BAR_MAX_WIDTH).toBe(FLOATING_CHROME_MAX_WIDTH);
  });
});

describe('floatingActionBarFrame', () => {
  const PHONE = { windowWidth: 393, safeAreaBottom: 34, safeAreaLeft: 0, safeAreaRight: 0, tabBarOverlap: 0 };

  it('matches the boards: a 76 capsule holding 60 buttons with 8 padding, 16 from the sides', () => {
    const frame = floatingActionBarFrame(PHONE);
    expect(frame.height).toBe(76);
    expect(frame.itemSize).toBe(60);
    expect(frame.padding).toBe(8);
    expect(frame.itemSize + 2 * frame.padding).toBe(frame.height);
    expect(frame.cornerRadius).toBe(frame.height / 2);
    expect(frame.sideInset).toBe(16);
  });

  it('keeps every button above the minimum hit area', () => {
    expect(FLOATING_ACTION_ITEM_SIZE).toBeGreaterThanOrEqual(MIN_TOUCH_TARGET);
  });

  it('sits on the safe-area line above a home indicator', () => {
    expect(floatingActionBarFrame(PHONE).bottom).toBe(34);
  });

  it('lifts off the bottom edge on a device with no home indicator', () => {
    expect(floatingActionBarFrame({ ...PHONE, safeAreaBottom: 0 }).bottom).toBe(12);
  });

  it('sits above the tab bar on a tab screen, with a gap', () => {
    const tabBarOverlap = 34 + 60;
    expect(floatingActionBarFrame({ ...PHONE, tabBarOverlap }).bottom).toBe(tabBarOverlap + 12);
  });

  it('clears a landscape notch with the same inset on both sides (LTR and RTL alike)', () => {
    const frame = floatingActionBarFrame({ ...PHONE, windowWidth: 500, safeAreaLeft: 59, safeAreaRight: 0 });
    expect(frame.sideInset).toBe(59 + 16);
  });

  it('stops growing past the shared maximum width on a wide window', () => {
    const windowWidth = 1024;
    const frame = floatingActionBarFrame({ ...PHONE, windowWidth });
    expect(windowWidth - 2 * frame.sideInset).toBe(FLOATING_CHROME_MAX_WIDTH);
  });

  it('treats missing or broken measurements as 0', () => {
    const frame = floatingActionBarFrame({
      windowWidth: Number.NaN,
      safeAreaBottom: Number.NaN,
      safeAreaLeft: -5,
      safeAreaRight: Number.POSITIVE_INFINITY,
      tabBarOverlap: Number.NaN,
    });
    expect(frame.bottom).toBe(12);
    expect(frame.sideInset).toBe(16);
  });
});

describe('floatingActionBarInset', () => {
  it('pads scroll content past the capsule top, with clearance', () => {
    const frame = floatingActionBarFrame({
      windowWidth: 393,
      safeAreaBottom: 34,
      safeAreaLeft: 0,
      safeAreaRight: 0,
      tabBarOverlap: 0,
    });
    const inset = floatingActionBarInset({ frame, safeAreaBottom: 34 });
    expect(inset.contentPadding).toBe(34 + FLOATING_ACTION_BAR_HEIGHT + 16);
    // iOS already insets the indicator by the safe area.
    expect(inset.scrollIndicatorBottom).toBe(FLOATING_ACTION_BAR_HEIGHT);
  });

  it('includes the tab bar under the bar on a tab screen', () => {
    const tabBarOverlap = 94;
    const frame = floatingActionBarFrame({
      windowWidth: 393,
      safeAreaBottom: 34,
      safeAreaLeft: 0,
      safeAreaRight: 0,
      tabBarOverlap,
    });
    const inset = floatingActionBarInset({ frame, safeAreaBottom: 34 });
    expect(inset.contentPadding).toBe(tabBarOverlap + 12 + FLOATING_ACTION_BAR_HEIGHT + 16);
  });
});

describe('roundButtonMetrics', () => {
  it('is a 48 circle at the top of a screen', () => {
    expect(roundButtonMetrics(RoundButtonSizes.Regular)).toEqual({ diameter: 48, hitBox: 48 });
  });

  it('is a 44 circle over a photo, still in a full hit box', () => {
    expect(roundButtonMetrics(RoundButtonSizes.Compact)).toEqual({
      diameter: 44,
      hitBox: MIN_TOUCH_TARGET,
    });
  });
});
