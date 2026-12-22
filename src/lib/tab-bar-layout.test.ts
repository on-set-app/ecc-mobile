import ar from '../i18n/locales/ar.json';
import en from '../i18n/locales/en.json';
import { MIN_TOUCH_TARGET, space } from '../design/tokens';
import {
  FLOATING_TAB_BAR_HEIGHT,
  FLOATING_TAB_BAR_MAX_WIDTH,
  floatingTabBarFrame,
  lensIndex,
  lensOffset,
  NAV_SCREEN_PARENT_TABS,
  navScreenParentTab,
  NO_TAB_BAR_INSET,
  PRODUCER_TAB_ROUTES,
  TAB_BAR_PADDING,
  TALENT_TAB_ROUTES,
  tabBarFloats,
  tabBarInset,
  TabBarLabelsByRole,
} from './tab-bar-layout';

const PHONE = { windowWidth: 393, safeAreaBottom: 34, safeAreaLeft: 0, safeAreaRight: 0 };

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
      sideInset: space[4],
      cornerRadius: FLOATING_TAB_BAR_HEIGHT / 2,
      paddingVertical: TAB_BAR_PADDING,
      paddingHorizontal: TAB_BAR_PADDING,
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

// Advance widths of each bar label at the tab-label size (11 pt), shaped with
// HarfBuzz from the bundled fonts at their widest weight, Bold (the selected
// tab): Inter (en) and IBM Plex Sans Arabic (ar). The `text` must equal the
// locale string: a copy change fails here until the new label is re-measured.
const MEASURED_LABELS: Record<'en' | 'ar', Record<string, { text: string; width: number }>> = {
  en: {
    'tabs.today': { text: 'Today', width: 33.0 },
    'tabs.roles': { text: 'Roles', width: 29.6 },
    'tabs.messagesTab': { text: 'Messages', width: 55.2 },
    'tabs.profileTab': { text: 'Profile', width: 35.1 },
    'tabs.projects': { text: 'Projects', width: 44.2 },
    'tabs.talent': { text: 'Talent', width: 33.4 },
    'tabs.account': { text: 'Account', width: 45.4 },
  },
  ar: {
    'tabs.today': { text: 'النهارده', width: 32.3 },
    'tabs.roles': { text: 'الأدوار', width: 25.3 },
    'tabs.messagesTab': { text: 'الرسائل', width: 32.3 },
    'tabs.profileTab': { text: 'ملفي', width: 22.7 },
    'tabs.projects': { text: 'المشاريع', width: 39.7 },
    'tabs.talent': { text: 'المواهب', width: 38.6 },
    'tabs.account': { text: 'الحساب', width: 35.5 },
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

/**
 * One tab's room for its label: the capsule's content box (inside the
 * padding) split evenly, less TabBar's 2 pt item inset on each side.
 */
function labelWidth(windowWidth: number, tabs: number): number {
  const frame = floatingTabBarFrame({ ...PHONE, windowWidth });
  const content = windowWidth - 2 * frame.sideInset - 2 * frame.paddingHorizontal;
  return content / tabs - 2 * 2;
}

describe('tab items', () => {
  it('are at or above the touch target with four tabs from 320 pt up', () => {
    for (const windowWidth of [320, ...PHONE_WIDTHS]) {
      const frame = floatingTabBarFrame({ ...PHONE, windowWidth });
      expect((windowWidth - 2 * frame.sideInset - 2 * frame.paddingHorizontal) / 4).toBeGreaterThanOrEqual(
        MIN_TOUCH_TARGET,
      );
      expect(frame.height - 2 * frame.paddingVertical).toBeGreaterThanOrEqual(MIN_TOUCH_TARGET);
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
          const room = labelWidth(windowWidth, keys.length);
          for (const key of keys) {
            const fits = MEASURED_LABELS[locale][key].width <= room;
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

describe('the bars', () => {
  it('has four tabs for each role, with a label for each', () => {
    expect(TALENT_TAB_ROUTES).toEqual(['hub', 'explore', 'messages', 'me']);
    expect(PRODUCER_TAB_ROUTES).toEqual(['projects', 'discover', 'messages', 'me']);
    expect(TabBarLabelsByRole.talent).toHaveLength(TALENT_TAB_ROUTES.length);
    expect(TabBarLabelsByRole.producer).toHaveLength(PRODUCER_TAB_ROUTES.length);
  });
});

describe('lensIndex', () => {
  it('is the focused route\'s place in the bar', () => {
    expect(lensIndex(TALENT_TAB_ROUTES, 'hub')).toBe(0);
    expect(lensIndex(TALENT_TAB_ROUTES, 'me')).toBe(3);
    expect(lensIndex(PRODUCER_TAB_ROUTES, 'discover')).toBe(1);
  });

  it('is -1 for a route with no tab (a redirect) or no focused route', () => {
    expect(lensIndex(TALENT_TAB_ROUTES, 'applications')).toBe(-1);
    expect(lensIndex(TALENT_TAB_ROUTES, 'projects')).toBe(-1);
    expect(lensIndex(TALENT_TAB_ROUTES, undefined)).toBe(-1);
  });
});

describe('lensOffset', () => {
  it('steps one item width per tab from the start edge', () => {
    expect(lensOffset({ index: 0, itemWidth: 80, rtl: false })).toBe(0);
    expect(lensOffset({ index: 2, itemWidth: 80, rtl: false })).toBe(160);
  });

  it('runs the other way in right-to-left layouts', () => {
    expect(lensOffset({ index: 2, itemWidth: 80, rtl: true })).toBe(-160);
    expect(lensOffset({ index: 0, itemWidth: 80, rtl: true }) === 0).toBe(true);
  });

  it('rests at the start for a hidden lens or an unmeasured bar', () => {
    expect(lensOffset({ index: -1, itemWidth: 80, rtl: false })).toBe(0);
    expect(lensOffset({ index: 3, itemWidth: Number.NaN, rtl: false })).toBe(0);
  });
});

describe('tabBarInset', () => {
  it('covers the capsule and the lift beneath it; the indicator stops at the capsule', () => {
    expect(tabBarInset(insetInput('ios', 60, 34))).toEqual({
      overlap: 100,
      scrollIndicatorBottom: 66,
    });
  });

  it('handles an iPhone without a home indicator', () => {
    expect(tabBarInset(insetInput('ios', 60, 0))).toEqual({
      overlap: 78,
      scrollIndicatorBottom: 78,
    });
  });

  it('insets Android the same way, since the bar floats there too', () => {
    expect(tabBarInset(insetInput('android', 60, 24))).toEqual({
      overlap: 90,
      scrollIndicatorBottom: 66,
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
    expect(inset.scrollIndicatorBottom).toBeGreaterThanOrEqual(FLOATING_TAB_BAR_HEIGHT);
  });
});

describe('navScreenParentTab', () => {
  it('keeps the bar on My applications, Saved roles, Saved talent and Notifications', () => {
    expect(navScreenParentTab('my-applications/index', 'talent')).toBe('explore');
    expect(navScreenParentTab('saved', 'talent')).toBe('explore');
    expect(navScreenParentTab('saved-talent', 'producer')).toBe('discover');
    expect(navScreenParentTab('notifications/index', 'talent')).toBe('hub');
    expect(navScreenParentTab('notifications/index', 'producer')).toBe('projects');
  });

  it('puts the lens on a tab of the role’s own bar', () => {
    for (const [route, parents] of Object.entries(NAV_SCREEN_PARENT_TABS)) {
      if (parents.talent) expect(TALENT_TAB_ROUTES).toContain(navScreenParentTab(route, 'talent'));
      if (parents.producer) expect(PRODUCER_TAB_ROUTES).toContain(navScreenParentTab(route, 'producer'));
    }
  });

  it('draws no bar anywhere else', () => {
    expect(navScreenParentTab('threads/[id]', 'talent')).toBeNull();
    expect(navScreenParentTab('my-applications/[id]', 'talent')).toBeNull();
    expect(navScreenParentTab('saved-talent', 'talent')).toBeNull();
    expect(navScreenParentTab('toString', 'talent')).toBeNull();
  });
});
