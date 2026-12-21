import { MIN_TOUCH_TARGET, typography } from '../design/tokens';
import {
  FLOATING_ACTION_BAR_HEIGHT,
  FLOATING_ACTION_BAR_MAX_SECONDARY,
  FLOATING_ACTION_ITEM_SIZE,
  FLOATING_CHROME_MAX_WIDTH,
  floatingActionBarFrame,
  floatingActionBarInset,
  floatingActionPrimaryLayout,
  floatingTopBarFrame,
  floatingActionSecondaryCount,
  floatingActionSecondaryOnlyWidth,
  NO_FLOATING_ACTION_BAR_INSET,
  PRIMARY_LABEL_MAX_LINES,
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

describe('floatingActionPrimaryLayout', () => {
  const frameFor = (windowWidth: number) =>
    floatingActionBarFrame({
      windowWidth,
      safeAreaBottom: 34,
      safeAreaLeft: 0,
      safeAreaRight: 0,
      tabBarOverlap: 0,
    });
  // The label's tallest line at scale 1 (compact Arabic headline).
  const LINE = Math.max(
    typography.scale.headline.lineHeight,
    Math.round(typography.scale.headline.size * 1.4),
  );

  it('gives a 360 pt phone with two secondaries a 144 pt label and drops the glyph', () => {
    const layout = floatingActionPrimaryLayout({
      frame: frameFor(360),
      windowWidth: 360,
      secondaryCount: 2,
      hasIcon: true,
    });
    // 360 − 2·16 sides − 2·8 padding − 2·(60 + 8) secondaries − 2·16 label padding.
    expect(layout.labelWidth).toBe(144);
    expect(layout.showIcon).toBe(false);
  });

  it('keeps the glyph where the label still has room (393 pt, two secondaries)', () => {
    const layout = floatingActionPrimaryLayout({
      frame: frameFor(393),
      windowWidth: 393,
      secondaryCount: 2,
      hasIcon: true,
    });
    expect(layout.showIcon).toBe(true);
    expect(layout.labelWidth).toBeGreaterThanOrEqual(144);
  });

  it('wraps to two lines that fit the pill at the largest text size it allows', () => {
    const frame = frameFor(360);
    const layout = floatingActionPrimaryLayout({ frame, windowWidth: 360, secondaryCount: 2, hasIcon: false });
    expect(layout.maxLines).toBe(PRIMARY_LABEL_MAX_LINES);
    expect(layout.maxFontScale).toBeGreaterThanOrEqual(1);
    expect(layout.maxLines * LINE * layout.maxFontScale).toBeLessThanOrEqual(frame.itemSize);
  });

  it('counts no more than the maximum secondaries, and none when broken', () => {
    const frame = frameFor(360);
    const two = floatingActionPrimaryLayout({ frame, windowWidth: 360, secondaryCount: FLOATING_ACTION_BAR_MAX_SECONDARY, hasIcon: false });
    const five = floatingActionPrimaryLayout({ frame, windowWidth: 360, secondaryCount: 5, hasIcon: false });
    const none = floatingActionPrimaryLayout({ frame, windowWidth: 360, secondaryCount: Number.NaN, hasIcon: false });
    expect(five.labelWidth).toBe(two.labelWidth);
    expect(none.labelWidth).toBe(two.labelWidth + 2 * (frame.itemSize + frame.padding));
  });

  it('never reports a negative width on a tiny window', () => {
    const layout = floatingActionPrimaryLayout({
      frame: frameFor(100),
      windowWidth: 100,
      secondaryCount: 2,
      hasIcon: true,
    });
    expect(layout.labelWidth).toBe(0);
    expect(layout.showIcon).toBe(false);
  });
});

describe('floatingTopBarFrame', () => {
  it('sits just under the status bar and starts content below the buttons', () => {
    const frame = floatingTopBarFrame({ safeAreaTop: 59, safeAreaLeft: 0, safeAreaRight: 0 });
    expect(frame.top).toBe(59 + 8);
    expect(frame.height).toBe(roundButtonMetrics(RoundButtonSizes.Regular).hitBox);
    expect(frame.height).toBeGreaterThanOrEqual(MIN_TOUCH_TARGET);
    expect(frame.contentPaddingTop).toBe(frame.top + frame.height + 8);
    expect(frame.sideInset).toBe(16);
  });

  it('clears a landscape notch on either side, and treats broken insets as zero', () => {
    expect(floatingTopBarFrame({ safeAreaTop: 0, safeAreaLeft: 47, safeAreaRight: 0 }).sideInset).toBe(63);
    expect(floatingTopBarFrame({ safeAreaTop: 0, safeAreaLeft: 0, safeAreaRight: 47 }).sideInset).toBe(63);
    const broken = floatingTopBarFrame({ safeAreaTop: Number.NaN, safeAreaLeft: -4, safeAreaRight: Infinity });
    expect(broken.top).toBe(8);
    expect(broken.sideInset).toBe(16);
  });
});

describe('a bar with no primary', () => {
  const frame = floatingActionBarFrame({
    windowWidth: 393,
    safeAreaBottom: 34,
    safeAreaLeft: 0,
    safeAreaRight: 0,
    tabBarOverlap: 0,
  });

  it('is a round 76 capsule around one secondary', () => {
    const width = floatingActionSecondaryOnlyWidth({ frame, secondaryCount: 1 });
    expect(width).toBe(76);
    expect(width).toBe(frame.height);
  });

  it('holds two secondaries with the bar padding between them', () => {
    // 8 + 60 + 8 + 60 + 8.
    expect(floatingActionSecondaryOnlyWidth({ frame, secondaryCount: 2 })).toBe(144);
  });

  it('never grows past the maximum secondaries, and draws nothing with none', () => {
    expect(floatingActionSecondaryOnlyWidth({ frame, secondaryCount: 5 })).toBe(144);
    expect(floatingActionSecondaryOnlyWidth({ frame, secondaryCount: 0 })).toBe(0);
    expect(floatingActionSecondaryOnlyWidth({ frame, secondaryCount: Number.NaN })).toBe(0);
  });

  it('fits inside the full bar width on the narrowest phone', () => {
    const narrow = floatingActionBarFrame({
      windowWidth: 320,
      safeAreaBottom: 0,
      safeAreaLeft: 0,
      safeAreaRight: 0,
      tabBarOverlap: 0,
    });
    expect(floatingActionSecondaryOnlyWidth({ frame: narrow, secondaryCount: 2 })).toBeLessThanOrEqual(
      320 - 2 * narrow.sideInset,
    );
  });

  it('counts secondaries the same way as the full bar', () => {
    expect([0, 1, 2, 3, -1, 1.7].map(floatingActionSecondaryCount)).toEqual([0, 1, 2, 2, 0, 1]);
  });

  it('needs the same content inset as a bar with a primary (same height)', () => {
    expect(floatingActionBarInset({ frame, safeAreaBottom: 34, shown: true })).toEqual(
      floatingActionBarInset({ frame, safeAreaBottom: 34 }),
    );
  });

  it('leaves no inset when the screen shows no bar', () => {
    expect(floatingActionBarInset({ frame, safeAreaBottom: 34, shown: false })).toEqual(
      NO_FLOATING_ACTION_BAR_INSET,
    );
  });
});
