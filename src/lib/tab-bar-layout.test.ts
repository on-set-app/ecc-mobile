import ar from '../i18n/locales/ar.json';
import en from '../i18n/locales/en.json';
import {
  NATIVE_TAB_BAR_HEIGHT,
  nativeTabBarClearance,
  nativeTabContentInset,
  PRODUCER_TAB_ROUTES,
  screenShellKeepsBottomEdge,
  TAB_SYMBOLS,
  TALENT_TAB_ROUTES,
  TabBarLabelsByRole,
  tabsForRole,
} from './tab-bar-layout';

const LOCALES = { en, ar } as const;

function localeString(locale: 'en' | 'ar', key: string): unknown {
  return key.split('.').reduce<unknown>(
    (node, part) => (node as Record<string, unknown> | undefined)?.[part],
    LOCALES[locale],
  );
}

describe('the bars', () => {
  it('has four tabs for each role, in bar order', () => {
    expect(TALENT_TAB_ROUTES).toEqual(['hub', 'explore', 'messages', 'me']);
    expect(PRODUCER_TAB_ROUTES).toEqual(['projects', 'discover', 'messages', 'me']);
    expect(tabsForRole('talent').map((tab) => tab.route)).toEqual([...TALENT_TAB_ROUTES]);
    expect(tabsForRole('producer').map((tab) => tab.route)).toEqual([...PRODUCER_TAB_ROUTES]);
  });

  it('labels each tab with the strings e2e taps (TAB_TODAY, TAB_ROLES, …)', () => {
    expect(tabsForRole('talent').map((tab) => tab.labelKey)).toEqual([
      'tabs.today',
      'tabs.roles',
      'tabs.messagesTab',
      'tabs.profileTab',
    ]);
    expect(tabsForRole('producer').map((tab) => tab.labelKey)).toEqual([
      'tabs.projects',
      'tabs.talent',
      'tabs.messagesTab',
      'tabs.account',
    ]);
  });

  it.each(['en', 'ar'] as const)('has every %s label', (locale) => {
    for (const keys of Object.values(TabBarLabelsByRole)) {
      for (const key of keys) expect(typeof localeString(locale, key)).toBe('string');
    }
  });

  it('gives every tab an SF Symbol and a Material Symbol', () => {
    for (const route of [...TALENT_TAB_ROUTES, ...PRODUCER_TAB_ROUTES]) {
      expect(TAB_SYMBOLS[route].sf.default.length).toBeGreaterThan(0);
      expect(TAB_SYMBOLS[route].sf.selected.length).toBeGreaterThan(0);
      expect(TAB_SYMBOLS[route].md.length).toBeGreaterThan(0);
    }
    expect(TAB_SYMBOLS.projects.sf.default).toBe('folder');
    expect(TAB_SYMBOLS.explore).toEqual(TAB_SYMBOLS.discover);
  });
});

describe('nativeTabBarClearance', () => {
  it('lifts the toast above the bar and the home indicator on iOS', () => {
    expect(nativeTabBarClearance('ios', 34)).toBe(34 + NATIVE_TAB_BAR_HEIGHT.ios);
  });

  it('lifts it above the Material bar and the system bar on Android', () => {
    expect(nativeTabBarClearance('android', 24)).toBe(24 + NATIVE_TAB_BAR_HEIGHT.android);
  });

  it('treats a bad inset as none, and lifts nothing on web', () => {
    expect(nativeTabBarClearance('ios', Number.NaN)).toBe(NATIVE_TAB_BAR_HEIGHT.ios);
    expect(nativeTabBarClearance('web', 0)).toBeNull();
  });
});

describe('nativeTabContentInset', () => {
  it('is the tab’s own bottom inset on iOS (it includes the bar)', () => {
    expect(nativeTabContentInset({ platform: 'ios', inNativeTab: true, safeAreaBottom: 83 })).toBe(83);
  });

  it('is 0 on Android, where NativeTabs insets the screen itself', () => {
    expect(nativeTabContentInset({ platform: 'android', inNativeTab: true, safeAreaBottom: 24 })).toBe(0);
  });

  it('is 0 outside the tabs and on web', () => {
    expect(nativeTabContentInset({ platform: 'ios', inNativeTab: false, safeAreaBottom: 34 })).toBe(0);
    expect(nativeTabContentInset({ platform: 'web', inNativeTab: true, safeAreaBottom: 0 })).toBe(0);
  });

  it('ignores a non-finite inset', () => {
    expect(nativeTabContentInset({ platform: 'ios', inNativeTab: true, safeAreaBottom: Number.NaN })).toBe(0);
  });
});

describe('screenShellKeepsBottomEdge', () => {
  it('keeps it on every pushed screen', () => {
    for (const platform of ['ios', 'android', 'web']) {
      expect(screenShellKeepsBottomEdge({ platform, inNativeTab: false, underTabBar: true })).toBe(true);
    }
  });

  it('drops it on an iOS tab screen whose list runs beneath the glass, and keeps it otherwise', () => {
    expect(screenShellKeepsBottomEdge({ platform: 'ios', inNativeTab: true, underTabBar: true })).toBe(false);
    expect(screenShellKeepsBottomEdge({ platform: 'ios', inNativeTab: true, underTabBar: false })).toBe(true);
  });

  it('drops it on every Android tab screen (the bar already insets it)', () => {
    expect(screenShellKeepsBottomEdge({ platform: 'android', inNativeTab: true, underTabBar: false })).toBe(false);
    expect(screenShellKeepsBottomEdge({ platform: 'android', inNativeTab: true, underTabBar: true })).toBe(false);
  });
});
