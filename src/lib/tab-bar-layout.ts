import { MIN_TOUCH_TARGET, radius, space } from '../design/tokens';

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
  /** Android, web, and iOS with Reduce Transparency: opaque surface. */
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
}): TabBarBackgroundKind {
  if (input.platform !== TRANSLUCENT_PLATFORM) return TabBarBackgroundKinds.Solid;
  if (input.reduceTransparency) return TabBarBackgroundKinds.Solid;
  return input.glassAvailable ? TabBarBackgroundKinds.Glass : TabBarBackgroundKinds.Blur;
}

/**
 * A hairline outline around the capsule. Glass draws its own edge highlight,
 * and a hairline on top of it reads as a seam; blur and solid need the
 * outline to separate the capsule from content of the same tone beneath it.
 */
export function tabBarHasOutline(kind: TabBarBackgroundKind): boolean {
  return kind !== TabBarBackgroundKinds.Glass;
}

// -----------------------------------------------------------------------------
// Floating capsule geometry
// -----------------------------------------------------------------------------

/** Bar height: a 24 pt symbol over a 12/16 caption, plus the item padding. */
export const FLOATING_TAB_BAR_HEIGHT = 60;
/** Top and bottom padding inside the capsule; items stay 52 pt tall. */
const BAR_PADDING_VERTICAL = space[1];
/** Keeps the end items clear of the capsule's rounded ends. */
const BAR_PADDING_HORIZONTAL = space[2];
/** Distance from each side of the screen: the screen gutter. */
const SIDE_GUTTER = space[4];
/** Lift above the bottom edge on devices with no home indicator. */
const MIN_BOTTOM_GAP = space[3];
/**
 * Widest the capsule grows (iPad, landscape). Five 96 pt items: past this the
 * tabs drift too far apart to read as one control.
 */
export const FLOATING_TAB_BAR_MAX_WIDTH = 480;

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

/** Where the capsule's bottom edge sits: on the safe-area line, or a gap up. */
export function floatingTabBarBottom(safeAreaBottom: number): number {
  return Math.max(finiteOrZero(safeAreaBottom), MIN_BOTTOM_GAP);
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
    bottom: floatingTabBarBottom(input.safeAreaBottom),
    sideInset: Math.max(gutterInset, centredInset),
    // A capsule: the pill token, capped at half the height so the ends are
    // true semicircles rather than a clamped 999.
    cornerRadius: Math.min(radius.pill, FLOATING_TAB_BAR_HEIGHT / 2),
    paddingVertical: BAR_PADDING_VERTICAL,
    paddingHorizontal: BAR_PADDING_HORIZONTAL,
  };
}

/** Height of one tab item inside the capsule (the hit area). */
export function floatingTabItemHeight(frame: FloatingTabBarFrame): number {
  return frame.height - 2 * frame.paddingVertical;
}

/** True when every item keeps the minimum touch target in both axes. */
export function tabItemsMeetTouchTarget(input: {
  frame: FloatingTabBarFrame;
  windowWidth: number;
  visibleTabs: number;
}): boolean {
  if (input.visibleTabs <= 0) return true;
  const inner =
    finiteOrZero(input.windowWidth) - 2 * input.frame.sideInset - 2 * input.frame.paddingHorizontal;
  const itemWidth = inner / input.visibleTabs;
  return (
    itemWidth >= MIN_TOUCH_TARGET && floatingTabItemHeight(input.frame) >= MIN_TOUCH_TARGET
  );
}

export interface TabBarInset {
  /**
   * Height of the screen's bottom edge that the bar covers, from the window
   * bottom to the capsule's top edge (the gap beneath the capsule included,
   * since content showing through it would sit under the home indicator).
   * Add it to the
   * bottom padding of scroll content, or pad a non-scrolling screen by it.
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
  /** Measured capsule height; undefined outside the tab navigator. */
  tabBarHeight: number | undefined;
  safeAreaBottom: number;
}): TabBarInset {
  const height = input.tabBarHeight;
  if (!tabBarFloats(input.platform)) return NO_TAB_BAR_INSET;
  if (height === undefined || !Number.isFinite(height) || height <= 0) return NO_TAB_BAR_INSET;
  const overlap = height + floatingTabBarBottom(input.safeAreaBottom);
  return {
    overlap,
    scrollIndicatorBottom: Math.max(0, overlap - finiteOrZero(input.safeAreaBottom)),
  };
}
