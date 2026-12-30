import type { AndroidSymbol } from 'expo-symbols';

// =============================================================================
// Tab bar — what the system tab bar shows and the room screens leave for it.
// Pure: no React, no native modules.
// -----------------------------------------------------------------------------
// The bar is the platform's own (expo-router NativeTabs, app/(tabs)/_layout):
// the system's Liquid Glass tab bar on iOS 26+, the older translucent bar
// before it, the Material bottom navigation bar on Android. This file holds
// each role's tabs, their labels and symbols, and the insets the native bar
// does not hand to React Native by itself.
// =============================================================================

// -----------------------------------------------------------------------------
// The tabs
// -----------------------------------------------------------------------------

/** The talent bar, in bar order (route names under app/(tabs)). */
export const TALENT_TAB_ROUTES = ['hub', 'explore', 'messages', 'me'] as const;
/** The producer bar, in bar order. */
export const PRODUCER_TAB_ROUTES = ['projects', 'discover', 'messages', 'me'] as const;

export type TabRoute = (typeof TALENT_TAB_ROUTES)[number] | (typeof PRODUCER_TAB_ROUTES)[number];

/** Bar labels (locale keys). Each is also the item's accessibility label (e2e taps it). */
export const TabBarLabelKeys = {
  hub: 'tabs.today',
  explore: 'tabs.roles',
  messages: 'tabs.messagesTab',
  meTalent: 'tabs.profileTab',
  projects: 'tabs.projects',
  discover: 'tabs.talent',
  meProducer: 'tabs.account',
} as const;

/** The labels each role's bar shows, in bar order. */
export const TabBarLabelsByRole = {
  talent: [
    TabBarLabelKeys.hub,
    TabBarLabelKeys.explore,
    TabBarLabelKeys.messages,
    TabBarLabelKeys.meTalent,
  ],
  producer: [
    TabBarLabelKeys.projects,
    TabBarLabelKeys.discover,
    TabBarLabelKeys.messages,
    TabBarLabelKeys.meProducer,
  ],
} as const;

export type TabBarRole = keyof typeof TabBarLabelsByRole;

/** One role's bar: route and label key, in bar order. */
export function tabsForRole(role: TabBarRole): readonly { route: TabRoute; labelKey: string }[] {
  const routes = role === 'producer' ? PRODUCER_TAB_ROUTES : TALENT_TAB_ROUTES;
  return routes.map((route, i) => ({ route, labelKey: TabBarLabelsByRole[role][i] }));
}

/**
 * Each tab's symbol: an SF Symbol on iOS (outline, filled when selected, as
 * Apple's own apps do) and a Material Symbol on Android (expo-symbols draws
 * it). The same pictures the old bar drew: a house for Today, a magnifying
 * glass for Roles and Talent, a folder for Projects, a speech bubble with
 * three dots for Messages, a person for Profile and Account.
 */
export const TAB_SYMBOLS = {
  hub: { sf: { default: 'house', selected: 'house.fill' }, md: 'home' },
  explore: { sf: { default: 'magnifyingglass', selected: 'magnifyingglass' }, md: 'search' },
  discover: { sf: { default: 'magnifyingglass', selected: 'magnifyingglass' }, md: 'search' },
  projects: { sf: { default: 'folder', selected: 'folder.fill' }, md: 'folder' },
  messages: { sf: { default: 'ellipsis.bubble', selected: 'ellipsis.bubble.fill' }, md: 'sms' },
  me: { sf: { default: 'person', selected: 'person.fill' }, md: 'person' },
} as const satisfies Record<TabRoute, { sf: { default: string; selected: string }; md: AndroidSymbol }>;

// -----------------------------------------------------------------------------
// Room for the native bar
// -----------------------------------------------------------------------------

/**
 * Height of the native bar above the bottom safe-area inset, used only to
 * lift the toast above it (NativeTabs reports no bar height to JS):
 *   - iOS: 49 pt, UIKit's tab bar height; the iOS 26 floating glass bar sits
 *     in the same band above the home indicator.
 *   - Android: 80 dp, the Material 3 navigation bar, above the gesture or
 *     button bar inset.
 * Web draws its own tabs in the layout flow: no lift.
 */
export const NATIVE_TAB_BAR_HEIGHT = { ios: 49, android: 80 } as const;

function finiteOrZero(value: number): number {
  return Number.isFinite(value) ? Math.max(0, value) : 0;
}

/**
 * What the toast clears on a tab screen, from the window's bottom edge (the
 * safe-area inset of the window, not of a tab); null where no bar covers
 * the screen.
 */
export function nativeTabBarClearance(platform: string, safeAreaBottom: number): number | null {
  if (platform !== 'ios' && platform !== 'android') return null;
  return finiteOrZero(safeAreaBottom) + NATIVE_TAB_BAR_HEIGHT[platform];
}

/**
 * The bottom space a tab screen's scroll content pads for (useTabBarInset).
 *
 * iOS: each tab screen gets its own safe-area provider whose bottom inset
 * already includes the bar, and the layout turns off UIKit's automatic
 * scroll-view inset (`disableAutomaticContentInsets`) so it is not added
 * twice. A screen whose list runs beneath the glass (ScreenShell
 * `underTabBar`) pads its content by that inset.
 *
 * Android: NativeTabs wraps every tab screen in a safe-area view that stops
 * above the Material bar and the system bar, so there is nothing to add.
 *
 * Outside a tab (a pushed screen) and on web: 0.
 */
export function nativeTabContentInset(input: {
  platform: string;
  inNativeTab: boolean;
  safeAreaBottom: number;
}): number {
  if (!input.inNativeTab || input.platform !== 'ios') return 0;
  return finiteOrZero(input.safeAreaBottom);
}

/**
 * Whether ScreenShell keeps its own bottom safe-area edge. Inside a tab on
 * Android the NativeTabs wrapper has already inset the screen (a second edge
 * would leave a gap above the bar); on iOS a screen that runs beneath the
 * glass drops it and pads its scroll content instead (nativeTabContentInset).
 */
export function screenShellKeepsBottomEdge(input: {
  platform: string;
  inNativeTab: boolean;
  underTabBar: boolean;
}): boolean {
  if (!input.inNativeTab) return true;
  if (input.platform === 'android') return false;
  if (input.platform === 'ios') return !input.underTabBar;
  return true;
}
