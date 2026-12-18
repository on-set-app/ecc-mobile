import ar from '../i18n/locales/ar.json';
import en from '../i18n/locales/en.json';
import { MIN_TOUCH_TARGET, space } from '../design/tokens';
import {
  FLOATING_TAB_BAR_HEIGHT,
  FLOATING_TAB_BAR_MAX_WIDTH,
  floatingTabBarFrame,
  LIBRARY_TAB_ITEM_PADDING,
  NO_TAB_BAR_INSET,
  tabBarBackgroundKind,
  TabBarBackgroundKinds,
  tabBarChrome,
  tabBarFloats,
  tabBarInset,
  TabBarLabelsByRole,
  TabBarOutlines,
  tabItemSize,
} from './tab-bar-layout';

const PHONE = { windowWidth: 393, safeAreaBottom: 34, safeAreaLeft: 0, safeAreaRight: 0 };

describe('tabBarBackgroundKind', () => {
  const SETTINGS_OFF = { reduceTransparency: false, increaseContrast: false };

  it('uses Liquid Glass on iOS when it is available', () => {
    expect(tabBarBackgroundKind({ platform: 'ios', glassAvailable: true, ...SETTINGS_OFF })).toBe(
      TabBarBackgroundKinds.Glass,
    );
  });

  it('falls back to blur on older iOS', () => {
    expect(tabBarBackgroundKind({ platform: 'ios', glassAvailable: false, ...SETTINGS_OFF })).toBe(
      TabBarBackgroundKinds.Blur,
    );
  });

  it('is solid on iOS with Reduce Transparency, glass or not', () => {
    for (const glassAvailable of [true, false]) {
      expect(
        tabBarBackgroundKind({
          platform: 'ios',
          glassAvailable,
          reduceTransparency: true,
          increaseContrast: false,
        }),
      ).toBe(TabBarBackgroundKinds.Solid);
    }
  });

  it('is solid on iOS with Increase Contrast, glass or not', () => {
    for (const glassAvailable of [true, false]) {
      expect(
        tabBarBackgroundKind({
          platform: 'ios',
          glassAvailable,
          reduceTransparency: false,
          increaseContrast: true,
        }),
      ).toBe(TabBarBackgroundKinds.Solid);
    }
  });

  it('is solid on iOS with both settings on', () => {
    expect(
      tabBarBackgroundKind({
        platform: 'ios',
        glassAvailable: true,
        reduceTransparency: true,
        increaseContrast: true,
      }),
    ).toBe(TabBarBackgroundKinds.Solid);
  });

  it('is always solid on Android and web, whatever the flags say (Android floats, solid)', () => {
    for (const platform of ['android', 'web']) {
      for (const glassAvailable of [true, false]) {
        for (const reduceTransparency of [true, false]) {
          for (const increaseContrast of [true, false]) {
            expect(
              tabBarBackgroundKind({ platform, glassAvailable, reduceTransparency, increaseContrast }),
            ).toBe(TabBarBackgroundKinds.Solid);
          }
        }
      }
    }
  });
});

describe('tabBarChrome', () => {
  it('leaves glass alone: no outline, no shadow, never clipped', () => {
    for (const platform of ['ios', 'android']) {
      expect(tabBarChrome({ platform, kind: TabBarBackgroundKinds.Glass })).toEqual({
        outline: TabBarOutlines.None,
        shadow: false,
        clipBar: false,
      });
    }
  });

  it('gives blur a hairline and lets the blur clip itself on iOS', () => {
    expect(tabBarChrome({ platform: 'ios', kind: TabBarBackgroundKinds.Blur })).toEqual({
      outline: TabBarOutlines.Hairline,
      shadow: false,
      clipBar: false,
    });
  });

  it('gives solid the control outline and a shadow; clips the bar on Android only', () => {
    expect(tabBarChrome({ platform: 'ios', kind: TabBarBackgroundKinds.Solid })).toEqual({
      outline: TabBarOutlines.Control,
      shadow: true,
      clipBar: false,
    });
    expect(tabBarChrome({ platform: 'android', kind: TabBarBackgroundKinds.Solid })).toEqual({
      outline: TabBarOutlines.Control,
      shadow: true,
      clipBar: true,
    });
  });
});

describe('tabBarFloats', () => {
  it('floats on iOS and Android, docks on web', () => {
    expect(tabBarFloats('ios')).toBe(true);
    expect(tabBarFloats('android')).toBe(true);
    expect(tabBarFloats('web')).toBe(false);
  });
});

describe('floatingTabBarFrame', () => {
  it('is a capsule inset by the gutter on a phone, on the safe-area line', () => {
    expect(floatingTabBarFrame(PHONE)).toEqual({
      height: FLOATING_TAB_BAR_HEIGHT,
      bottom: 34,
      sideInset: space[3],
      cornerRadius: FLOATING_TAB_BAR_HEIGHT / 2,
      paddingVertical: space[1],
      paddingHorizontal: space[1],
    });
  });

  it('keeps a gap on devices without a home indicator, and treats a bad inset as none', () => {
    expect(floatingTabBarFrame({ ...PHONE, safeAreaBottom: 0 }).bottom).toBe(12);
    expect(floatingTabBarFrame({ ...PHONE, safeAreaBottom: Number.NaN }).bottom).toBe(12);
    expect(floatingTabBarFrame({ ...PHONE, safeAreaBottom: -10 }).bottom).toBe(12);
  });

  it('adds the side safe area when the screen is too narrow to centre', () => {
    const frame = floatingTabBarFrame({
      windowWidth: 560,
      safeAreaBottom: 21,
      safeAreaLeft: 59,
      safeAreaRight: 59,
    });
    expect(frame.sideInset).toBe(space[3] + 59);
    expect(frame.bottom).toBe(21);
  });

  it('caps the width and centres the capsule on a wide screen', () => {
    const windowWidth = 1024;
    const frame = floatingTabBarFrame({ ...PHONE, windowWidth });
    expect(windowWidth - 2 * frame.sideInset).toBe(FLOATING_TAB_BAR_MAX_WIDTH);
  });

  it('uses the same inset on both sides, so RTL needs nothing of its own', () => {
    const frame = floatingTabBarFrame({ ...PHONE, safeAreaLeft: 0, safeAreaRight: 47 });
    expect(frame.sideInset).toBe(space[3] + 47);
  });
});

// Advance widths of each bar label at the caption size (12 pt), shaped with
// HarfBuzz from the bundled fonts: IBM Plex Sans Medium (en) and IBM Plex Sans
// Arabic Medium (ar), weight 500 as the bar uses. The `text` must equal the
// locale string: a copy change fails here until the new label is re-measured.
const MEASURED_LABELS: Record<'en' | 'ar', Record<string, { text: string; width: number }>> = {
  en: {
    'tabs.today': { text: 'Today', width: 32.7 },
    'tabs.roles': { text: 'Roles', width: 30.4 },
    'tabs.applications': { text: 'Apps', width: 28.1 },
    'tabs.messagesTab': { text: 'Messages', width: 53.8 },
    'tabs.profileTab': { text: 'Profile', width: 35.9 },
    'tabs.projects': { text: 'Projects', width: 44.9 },
    'tabs.talent': { text: 'Talent', width: 34.1 },
    'tabs.account': { text: 'Account', width: 45.0 },
  },
  ar: {
    'tabs.today': { text: 'النهارده', width: 33.8 },
    'tabs.roles': { text: 'الأدوار', width: 26.6 },
    'tabs.applications': { text: 'طلباتي', width: 28.3 },
    'tabs.messagesTab': { text: 'الرسائل', width: 34.2 },
    'tabs.profileTab': { text: 'ملفي', width: 23.8 },
    'tabs.projects': { text: 'مشاريعي', width: 41.5 },
    'tabs.talent': { text: 'المواهب', width: 40.2 },
    'tabs.account': { text: 'الحساب', width: 37.8 },
  },
};
const LOCALES = { en, ar } as const;
const PHONE_WIDTHS = [360, 375, 390];

function localeString(locale: 'en' | 'ar', key: string): unknown {
  return key.split('.').reduce<unknown>(
    (node, part) => (node as Record<string, unknown> | undefined)?.[part],
    LOCALES[locale],
  );
}

describe('tabItemSize', () => {
  it('uses the real per-item maths: content box over the tabs, less the library padding', () => {
    const frame = floatingTabBarFrame({ ...PHONE, windowWidth: 360 });
    const item = tabItemSize({ frame, windowWidth: 360, visibleTabs: 5 });
    // 360 − 2×12 gutter − 2×1 outline − 2×4 padding = 326; ÷ 5 = 65.2.
    expect(item.width).toBeCloseTo(65.2, 5);
    expect(item.labelWidth).toBeCloseTo(65.2 - 2 * LIBRARY_TAB_ITEM_PADDING, 5);
    expect(item.height).toBe(50);
  });

  it('keeps five tabs at or above the touch target from 320 pt up', () => {
    for (const windowWidth of [320, ...PHONE_WIDTHS]) {
      const frame = floatingTabBarFrame({ ...PHONE, windowWidth, safeAreaBottom: 0 });
      const item = tabItemSize({ frame, windowWidth, visibleTabs: 5 });
      expect(item.width).toBeGreaterThanOrEqual(MIN_TOUCH_TARGET);
      expect(item.height).toBeGreaterThanOrEqual(MIN_TOUCH_TARGET);
    }
  });

  describe.each(['en', 'ar'] as const)('%s labels', (locale) => {
    it.each(Object.keys(TabBarLabelsByRole) as (keyof typeof TabBarLabelsByRole)[])(
      'every %s bar label fits its item at full size on 360, 375 and 390 pt phones',
      (role) => {
        const keys = TabBarLabelsByRole[role];
        for (const key of keys) {
          const measured = MEASURED_LABELS[locale][key];
          expect(measured).toBeDefined();
          expect(localeString(locale, key)).toBe(measured.text);
        }
        for (const windowWidth of PHONE_WIDTHS) {
          const frame = floatingTabBarFrame({ ...PHONE, windowWidth });
          const { labelWidth } = tabItemSize({ frame, windowWidth, visibleTabs: keys.length });
          for (const key of keys) {
            const fits = MEASURED_LABELS[locale][key].width <= labelWidth;
            expect({ key, windowWidth, fits }).toEqual({ key, windowWidth, fits: true });
          }
        }
      },
    );
  });
});

function insetInput(platform: string, tabBarHeight: number | undefined, safeAreaBottom: number) {
  return {
    platform,
    tabBarHeight,
    safeAreaBottom,
    frame: floatingTabBarFrame({ ...PHONE, safeAreaBottom }),
  };
}

describe('tabBarInset', () => {
  it('covers the capsule and the lift beneath it; the indicator stops at the capsule', () => {
    expect(tabBarInset(insetInput('ios', 60, 34))).toEqual({
      overlap: 94,
      scrollIndicatorBottom: 60,
    });
  });

  it('handles an iPhone without a home indicator', () => {
    expect(tabBarInset(insetInput('ios', 60, 0))).toEqual({
      overlap: 72,
      scrollIndicatorBottom: 72,
    });
  });

  it('insets Android the same way, since the bar floats there too', () => {
    expect(tabBarInset(insetInput('android', 60, 24))).toEqual({
      overlap: 84,
      scrollIndicatorBottom: 60,
    });
  });

  it('changes nothing on web', () => {
    expect(tabBarInset(insetInput('web', 60, 0))).toBe(
      NO_TAB_BAR_INSET,
    );
  });

  it('is zero outside the tab navigator (no measured height)', () => {
    expect(tabBarInset(insetInput('ios', undefined, 34))).toBe(
      NO_TAB_BAR_INSET,
    );
  });

  it('ignores a non-positive or non-finite height', () => {
    expect(tabBarInset(insetInput('ios', 0, 34))).toBe(
      NO_TAB_BAR_INSET,
    );
    expect(tabBarInset(insetInput('ios', Number.NaN, 34))).toBe(
      NO_TAB_BAR_INSET,
    );
  });

  it('never stops the indicator inside the capsule', () => {
    const inset = tabBarInset(insetInput('ios', 60, Number.NaN));
    expect(inset.scrollIndicatorBottom).toBeGreaterThanOrEqual(60);
  });
});
