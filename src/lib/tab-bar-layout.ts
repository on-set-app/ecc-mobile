import { radius, size, space } from '../design/tokens';

// =============================================================================
// Tab bar layout — the decisions behind the tab bar's shape, its background
// and the space screens leave for it. Pure: no React, no native modules.
// -----------------------------------------------------------------------------
// iOS and Android: the bar is a floating capsule, inset from the screen's
// sides and lifted above the home indicator / gesture bar, drawn over the tab
// screens (position absolute) so content scrolls beneath it. That is what
// makes Liquid Glass / blur mean anything on iOS; Android draws it solid.
// Web keeps the docked bar in the layout flow, so every inset below is 0.
// =============================================================================

export const TabBarBackgroundKinds = {
  /** iOS 26+ Liquid Glass (expo-glass-effect GlassView). */
  Glass: 'glass',
  /** Older iOS: system chrome material (expo-blur BlurView). */
  Blur: 'blur',
  /** Android, web, and iOS with Reduce Transparency or Increase Contrast: opaque surface. */
  Solid: 'solid',
} as const;

export type TabBarBackgroundKind =
  (typeof TabBarBackgroundKinds)[keyof typeof TabBarBackgroundKinds];

const FLOATING_PLATFORMS: readonly string[] = ['ios', 'android'];
/** The only platform where the system draws glass or blur behind the bar. */
const TRANSLUCENT_PLATFORM = 'ios';

/** True where the bar floats over the screens instead of sitting beside them. */
export function tabBarFloats(platform: string): boolean {
  return FLOATING_PLATFORMS.includes(platform);
}

export function tabBarBackgroundKind(input: {
  platform: string;
  /** Liquid Glass can be rendered by this binary on this OS. */
  glassAvailable: boolean;
  /** The user's Reduce Transparency accessibility setting. */
  reduceTransparency: boolean;
  /**
   * The user's Increase Contrast setting (iOS darker system colors): glass
   * and blur lower the contrast of the labels over them, so the bar goes solid.
   */
  increaseContrast: boolean;
}): TabBarBackgroundKind {
  if (input.platform !== TRANSLUCENT_PLATFORM) return TabBarBackgroundKinds.Solid;
  if (input.reduceTransparency || input.increaseContrast) return TabBarBackgroundKinds.Solid;
  return input.glassAvailable ? TabBarBackgroundKinds.Glass : TabBarBackgroundKinds.Blur;
}

export const TabBarOutlines = {
  /** Glass draws its own edge highlight; a line on top reads as a seam. */
  None: 'none',
  /** Blur: the decorative `border` hairline. */
  Hairline: 'hairline',
  /**
   * Solid: `borderControl` (3:1 on every ground, contrast-checked). A solid
   * `surface` capsule over white cards would otherwise vanish into them.
   */
  Control: 'control',
} as const;

export type TabBarOutline = (typeof TabBarOutlines)[keyof typeof TabBarOutlines];

export interface TabBarChrome {
  readonly outline: TabBarOutline;
  /** A soft `shadow.md` lift (floating chrome), for the solid capsule only. */
  readonly shadow: boolean;
  /**
   * Clip the bar itself to the capsule. Never for glass: GlassView carries its
   * own capsule shape and clipping cuts its edge highlight. Only on Android,
   * where elevation survives clipping and an unclipped press ripple would
   * spill past the rounded ends. On iOS a clipped bar would mask its shadow,
   * so the blur and solid fills clip themselves (TabBarBackground).
   */
  readonly clipBar: boolean;
}

export function tabBarChrome(input: {
  platform: string;
  kind: TabBarBackgroundKind;
}): TabBarChrome {
  switch (input.kind) {
    case TabBarBackgroundKinds.Glass:
      return { outline: TabBarOutlines.None, shadow: false, clipBar: false };
    case TabBarBackgroundKinds.Blur:
      return { outline: TabBarOutlines.Hairline, shadow: false, clipBar: input.platform !== 'ios' };
    default:
      return { outline: TabBarOutlines.Control, shadow: true, clipBar: input.platform !== 'ios' };
  }
}

// -----------------------------------------------------------------------------
// Floating capsule geometry
// -----------------------------------------------------------------------------

/** Bar height: a 24 pt symbol over a 12/16 caption, plus the item padding. */
export const FLOATING_TAB_BAR_HEIGHT = 60;
/** Top and bottom padding inside the capsule; items stay 52 pt tall. */
const BAR_PADDING_VERTICAL = space[1];
/**
 * Keeps the end items off the capsule's rounded ends. Small on purpose: at
 * 360 pt every width point goes to the labels (see tabItemSize).
 */
const BAR_PADDING_HORIZONTAL = space[1];
/** Distance from each side of the screen. */
const SIDE_GUTTER = space[3];
/** Lift above the bottom edge on devices with no home indicator. */
const MIN_BOTTOM_GAP = space[3];
/**
 * Widest the capsule grows (iPad, landscape): about 94 pt per tab for five
 * tabs. Past this the tabs drift too far apart to read as one control.
 */
export const FLOATING_TAB_BAR_MAX_WIDTH = 480;
/**
 * The navigator's own padding on every side of a tab item (BottomTabItem
 * `tabVerticalUiKit`, react-navigation bottom-tabs as vendored by expo-router).
 */
export const LIBRARY_TAB_ITEM_PADDING = 5;
/** Widest outline the capsule draws (a device hairline is at most 1 pt). */
const MAX_OUTLINE_WIDTH = size.hairline;

/** The web bar: docked full width in the layout flow, as before. */
export const DOCKED_TAB_BAR_HEIGHT = 60;
export const DOCKED_TAB_BAR_PADDING_VERTICAL = space[1];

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
    // A capsule: the pill token, capped at half the height so the ends are
    // true semicircles rather than a clamped 999.
    cornerRadius: Math.min(radius.pill, FLOATING_TAB_BAR_HEIGHT / 2),
    paddingVertical: BAR_PADDING_VERTICAL,
    paddingHorizontal: BAR_PADDING_HORIZONTAL,
  };
}

export interface TabItemSize {
  /** One item's box: the hit area. */
  readonly width: number;
  readonly height: number;
  /** Room for the label inside the item, after the navigator's padding. */
  readonly labelWidth: number;
}

/**
 * The navigator lays the visible items out with flex: 1 across the capsule's
 * content box (inside the outline and padding), then pads each item by
 * LIBRARY_TAB_ITEM_PADDING. Outline is taken at its widest (1 pt).
 */
export function tabItemSize(input: {
  frame: FloatingTabBarFrame;
  windowWidth: number;
  visibleTabs: number;
}): TabItemSize {
  const { frame } = input;
  const tabs = Math.max(1, Math.floor(input.visibleTabs));
  const content =
    finiteOrZero(input.windowWidth) -
    2 * frame.sideInset -
    2 * MAX_OUTLINE_WIDTH -
    2 * frame.paddingHorizontal;
  const width = Math.max(0, content) / tabs;
  return {
    width,
    height: frame.height - 2 * MAX_OUTLINE_WIDTH - 2 * frame.paddingVertical,
    labelWidth: Math.max(0, width - 2 * LIBRARY_TAB_ITEM_PADDING),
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
  applications: 'tabs.applications',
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
    TabBarLabelKeys.applications,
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
