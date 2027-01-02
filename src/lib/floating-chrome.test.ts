import { MIN_TOUCH_TARGET, typography } from '../design/tokens';
import {
  FLOATING_ACTION_BAR_HEIGHT,
  FLOATING_ACTION_BAR_MAX_SECONDARY,
  FLOATING_ACTION_ITEM_SIZE,
  FLOATING_CHROME_MAX_WIDTH,
  floatingActionBarFade,
  floatingActionBarFrame,
  floatingActionBarInset,
  floatingActionPrimaryLayout,
  floatingActionSecondaryCount,
  floatingActionSecondaryOnlyWidth,
  floatingEdgeTreatment,
  FloatingEdgeTreatments,
  floatingFadeColors,
  NO_FLOATING_ACTION_BAR_INSET,
  PRIMARY_LABEL_MAX_LINES,
  roundButtonMetrics,
  RoundButtonSizes,
} from './floating-chrome';

describe('floatingActionBarFrame', () => {
  const PHONE = { windowWidth: 393, safeAreaBottom: 34, safeAreaLeft: 0, safeAreaRight: 0 };

  it('is the floating dock: a row of 54 buttons, 10 apart, 16 from the sides like the page', () => {
    const frame = floatingActionBarFrame(PHONE);
    expect(frame.itemSize).toBe(54);
    // Nothing around the buttons: the row is as tall as one.
    expect(frame.height).toBe(frame.itemSize);
    expect(frame.gap).toBe(10);
    // The page's own side margin (space[4]), so the buttons line up with it.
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
    });
    expect(frame.bottom).toBe(12);
    expect(frame.sideInset).toBe(16);
  });
});

describe('floatingActionBarInset', () => {
  it('pads scroll content past the buttons’ top, with clearance', () => {
    const frame = floatingActionBarFrame({
      windowWidth: 393,
      safeAreaBottom: 34,
      safeAreaLeft: 0,
      safeAreaRight: 0,
    });
    const inset = floatingActionBarInset({ frame, safeAreaBottom: 34 });
    expect(inset.contentPadding).toBe(34 + FLOATING_ACTION_BAR_HEIGHT + 16);
    // iOS already insets the indicator by the safe area.
    expect(inset.scrollIndicatorBottom).toBe(FLOATING_ACTION_BAR_HEIGHT);
  });

});

describe('roundButtonMetrics', () => {
  it('is a 44 circle, in a full hit box', () => {
    expect(roundButtonMetrics(RoundButtonSizes.Regular)).toEqual({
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
    });
  // The label's tallest line at scale 1 (compact Arabic headline).
  const LINE = Math.max(
    typography.scale.headline.lineHeight,
    Math.round(typography.scale.headline.size * 1.4),
  );

  it('gives a 360 pt phone with two secondaries a 168 pt label and drops the glyph', () => {
    const layout = floatingActionPrimaryLayout({
      frame: frameFor(360),
      windowWidth: 360,
      secondaryCount: 2,
      hasIcon: true,
    });
    // 360 − 2·16 sides − 2·(54 + 10) secondaries and gaps − 2·16 label padding.
    expect(layout.labelWidth).toBe(168);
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
    expect(layout.labelWidth).toBeGreaterThanOrEqual(168);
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
    expect(none.labelWidth).toBe(two.labelWidth + 2 * (frame.itemSize + frame.gap));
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

describe('a bar with no primary', () => {
  const frame = floatingActionBarFrame({
    windowWidth: 393,
    safeAreaBottom: 34,
    safeAreaLeft: 0,
    safeAreaRight: 0,
  });

  it('is one round 54 button alone', () => {
    const width = floatingActionSecondaryOnlyWidth({ frame, secondaryCount: 1 });
    expect(width).toBe(54);
    expect(width).toBe(frame.height);
  });

  it('holds two secondaries with the gap between them', () => {
    // 54 + 10 + 54.
    expect(floatingActionSecondaryOnlyWidth({ frame, secondaryCount: 2 })).toBe(118);
  });

  it('never grows past the maximum secondaries, and draws nothing with none', () => {
    expect(floatingActionSecondaryOnlyWidth({ frame, secondaryCount: 5 })).toBe(118);
    expect(floatingActionSecondaryOnlyWidth({ frame, secondaryCount: 0 })).toBe(0);
    expect(floatingActionSecondaryOnlyWidth({ frame, secondaryCount: Number.NaN })).toBe(0);
  });

  it('fits inside the full bar width on the narrowest phone', () => {
    const narrow = floatingActionBarFrame({
      windowWidth: 320,
      safeAreaBottom: 0,
      safeAreaLeft: 0,
      safeAreaRight: 0,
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

describe('what lifts the dock off the page', () => {
  const IOS_26 = { platform: 'ios', glassAvailable: true, reduceTransparency: false, hasNativeView: true };

  it('is the system scroll edge effect on iOS 26+ with the native view', () => {
    expect(floatingEdgeTreatment(IOS_26)).toBe(FloatingEdgeTreatments.System);
  });

  it('is the soft fade on Android, older iOS, the web and with Reduce Transparency', () => {
    expect(floatingEdgeTreatment({ ...IOS_26, platform: 'android' })).toBe(FloatingEdgeTreatments.Fade);
    expect(floatingEdgeTreatment({ ...IOS_26, platform: 'web' })).toBe(FloatingEdgeTreatments.Fade);
    expect(floatingEdgeTreatment({ ...IOS_26, glassAvailable: false })).toBe(FloatingEdgeTreatments.Fade);
    expect(floatingEdgeTreatment({ ...IOS_26, reduceTransparency: true })).toBe(FloatingEdgeTreatments.Fade);
  });

  it('falls back to the fade in a binary without the native view', () => {
    expect(floatingEdgeTreatment({ ...IOS_26, hasNativeView: false })).toBe(FloatingEdgeTreatments.Fade);
  });
});

describe('the soft fade', () => {
  const frame = floatingActionBarFrame({ windowWidth: 393, safeAreaBottom: 34, safeAreaLeft: 0, safeAreaRight: 0 });

  it('rises from the window bottom to where the resting page ends', () => {
    const fade = floatingActionBarFade(frame);
    // 34 safe area + 54 buttons + 16 clearance.
    expect(fade.height).toBe(104);
    expect(fade.height).toBe(floatingActionBarInset({ frame, safeAreaBottom: 34 }).contentPadding);
  });

  it('is clear at its top and the full canvas from the buttons’ middle down', () => {
    const fade = floatingActionBarFade(frame);
    expect(fade.locations[0]).toBe(0);
    expect(fade.locations[2]).toBe(1);
    // The buttons' middle: 16 clearance + 27 down from the top.
    expect(fade.locations[1] * fade.height).toBeCloseTo(43);
  });

  it('fades to the canvas colour at no alpha, never to clear black', () => {
    expect(floatingFadeColors('#F6F5F3')).toEqual(['#F6F5F300', '#F6F5F3', '#F6F5F3']);
    expect(floatingFadeColors('rgb(1, 2, 3)')).toEqual(['transparent', 'rgb(1, 2, 3)', 'rgb(1, 2, 3)']);
  });
});
