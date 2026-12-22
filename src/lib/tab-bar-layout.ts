import { radius, space } from '../design/tokens';
import { FLOATING_CHROME_MAX_WIDTH } from './floating-chrome';

// =============================================================================
// Tab bar layout — the tab bar's shape, its sliding lens and the space screens
// leave for it. Pure: no React, no native modules.
// -----------------------------------------------------------------------------
// iOS and Android: the bar is a floating glass capsule (the `bar` tone, with
// its solid twin; src/lib/material.ts), inset from the screen's sides and
// lifted above the home indicator / gesture bar, drawn over the tab screens
// so content scrolls beneath it. Web docks it in the layout flow, so every
// inset below is 0 there. The selected tab sits on the lens, a highlight
// that slides from tab to tab.
// =============================================================================

const FLOATING_PLATFORMS: readonly string[] = ['ios', 'android'];

/** True where the bar floats over the screens instead of sitting beside them. */
export function tabBarFloats(platform: string): boolean {
  return FLOATING_PLATFORMS.includes(platform);
}

// -----------------------------------------------------------------------------
// Floating capsule geometry
// -----------------------------------------------------------------------------

/** Bar height: a 25 pt icon over an 11 pt label on the 56 pt lens, plus the padding. */
export const FLOATING_TAB_BAR_HEIGHT = 66;
/** Padding inside the capsule, all round: the lens sits this far in. */
export const TAB_BAR_PADDING = 5;
const BAR_PADDING_VERTICAL = TAB_BAR_PADDING;
const BAR_PADDING_HORIZONTAL = TAB_BAR_PADDING;
/** Distance from each side of the screen. */
const SIDE_GUTTER = space[4];
/** Lift above the bottom edge on devices with no home indicator. */
const MIN_BOTTOM_GAP = space[3];
/**
 * Widest the capsule grows (iPad, landscape): about 94 pt per tab for five
 * tabs. Past this the tabs drift too far apart to read as one control.
 */
export const FLOATING_TAB_BAR_MAX_WIDTH = FLOATING_CHROME_MAX_WIDTH;

export interface FloatingTabBarFrame {
  readonly height: number;
  /** Distance from the window's bottom edge to the capsule's bottom edge. */
  readonly bottom: number;
  /** Equal inset from each side (so the frame is the same in LTR and RTL). */
  readonly sideInset: number;
  readonly cornerRadius: number;
  readonly paddingVertical: number;
  readonly paddingHorizontal: number;
}

function finiteOrZero(value: number): number {
  return Number.isFinite(value) ? Math.max(0, value) : 0;
}

export function floatingTabBarFrame(input: {
  windowWidth: number;
  safeAreaBottom: number;
  safeAreaLeft: number;
  safeAreaRight: number;
}): FloatingTabBarFrame {
  const sideSafeArea = Math.max(
    finiteOrZero(input.safeAreaLeft),
    finiteOrZero(input.safeAreaRight),
  );
  const gutterInset = SIDE_GUTTER + sideSafeArea;
  const centredInset = (finiteOrZero(input.windowWidth) - FLOATING_TAB_BAR_MAX_WIDTH) / 2;
  return {
    height: FLOATING_TAB_BAR_HEIGHT,
    // On the safe-area line above a home indicator, or a gap up without one.
    bottom: Math.max(finiteOrZero(input.safeAreaBottom), MIN_BOTTOM_GAP),
    sideInset: Math.max(gutterInset, centredInset),
    // A capsule: the bar token, capped at half the height so the ends are
    // true semicircles.
    cornerRadius: Math.min(radius.bar, FLOATING_TAB_BAR_HEIGHT / 2),
    paddingVertical: BAR_PADDING_VERTICAL,
    paddingHorizontal: BAR_PADDING_HORIZONTAL,
  };
}

export interface TabBarInset {
  /**
   * Height of the screen's bottom edge that the bar covers, from the window
   * bottom to the capsule's top edge (the gap beneath the capsule included,
   * since content showing through it would sit under the home indicator).
   * Add it to the bottom padding of scroll content, or pad a non-scrolling
   * screen by it.
   */
  readonly overlap: number;
  /**
   * Bottom inset for the scroll indicator so it ends at the bar's top edge.
   * iOS already insets the indicator by the safe area, so this is the
   * overlap without the home-indicator inset.
   */
  readonly scrollIndicatorBottom: number;
}

export const NO_TAB_BAR_INSET: TabBarInset = { overlap: 0, scrollIndicatorBottom: 0 };

export function tabBarInset(input: {
  platform: string;
  /** The navigator's measured bar height; undefined outside the tab navigator. */
  tabBarHeight: number | undefined;
  frame: FloatingTabBarFrame;
  safeAreaBottom: number;
}): TabBarInset {
  const measured = input.tabBarHeight;
  if (!tabBarFloats(input.platform)) return NO_TAB_BAR_INSET;
  if (measured === undefined || !Number.isFinite(measured) || measured <= 0) {
    return NO_TAB_BAR_INSET;
  }
  const overlap = input.frame.bottom + input.frame.height;
  return {
    overlap,
    scrollIndicatorBottom: Math.max(0, overlap - finiteOrZero(input.safeAreaBottom)),
  };
}

// -----------------------------------------------------------------------------
// Bar labels (locale keys). Short keys where the screen title is too long for
// a bar item; the long title stays the item's accessibility label.
// -----------------------------------------------------------------------------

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

// -----------------------------------------------------------------------------
// The lens
// -----------------------------------------------------------------------------

/** The talent bar, in bar order (route names under app/(tabs)). */
export const TALENT_TAB_ROUTES = ['hub', 'explore', 'messages', 'me'] as const;
/** The producer bar, in bar order. */
export const PRODUCER_TAB_ROUTES = ['projects', 'discover', 'messages', 'me'] as const;

/**
 * The tab the lens sits under: the focused route's place in the bar, or -1
 * when the focused route has no tab of its own (a redirect route such as
 * /(tabs)/applications); the lens then hides.
 */
export function lensIndex(barRoutes: readonly string[], focusedRoute: string | undefined): number {
  return focusedRoute === undefined ? -1 : barRoutes.indexOf(focusedRoute);
}

/**
 * The lens's horizontal offset from its start-side rest position. The bar's
 * items run from the start edge, so in a right-to-left layout the offset is
 * negative (a transform is physical, the layout is not).
 */
export function lensOffset(input: { index: number; itemWidth: number; rtl: boolean }): number {
  const steps = Math.max(0, input.index) * Math.max(0, finiteOrZero(input.itemWidth));
  return input.rtl ? -steps : steps;
}

// -----------------------------------------------------------------------------
// Screens one step in from a tab that keep the bar (DESIGN.md, Navigation)
// -----------------------------------------------------------------------------

/**
 * The pushed screens that keep the tab bar, by their route name in the root
 * stack, with the tab the lens sits on for each role. They stay plain stack
 * routes (their URLs, deep links and Back are unchanged); the root stack's
 * screen layout draws the bar over them (NavScreenTabBar).
 */
export const NAV_SCREEN_PARENT_TABS = {
  // My applications and Saved roles: one step in from Roles.
  'my-applications/index': { talent: 'explore', producer: null },
  saved: { talent: 'explore', producer: null },
  // Saved talent: one step in from Talent.
  'saved-talent': { talent: null, producer: 'discover' },
  // Notifications: from the bell on Today, or on Projects.
  'notifications/index': { talent: 'hub', producer: 'projects' },
} as const satisfies Record<
  string,
  {
    talent: (typeof TALENT_TAB_ROUTES)[number] | null;
    producer: (typeof PRODUCER_TAB_ROUTES)[number] | null;
  }
>;

/**
 * The tab whose lens a pushed screen shows, or null when the screen keeps
 * no bar (any other route, or a screen the role does not reach from a tab).
 */
export function navScreenParentTab(
  routeName: string,
  role: 'talent' | 'producer',
): (typeof TALENT_TAB_ROUTES)[number] | (typeof PRODUCER_TAB_ROUTES)[number] | null {
  if (!Object.prototype.hasOwnProperty.call(NAV_SCREEN_PARENT_TABS, routeName)) return null;
  return NAV_SCREEN_PARENT_TABS[routeName as keyof typeof NAV_SCREEN_PARENT_TABS][role];
}
