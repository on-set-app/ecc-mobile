// =============================================================================
// Tab bar layout — the decisions behind the tab bar's background and the
// space screens leave for it. Pure: no React, no native modules.
// -----------------------------------------------------------------------------
// iOS: the bar floats over the tab screens (position absolute) so content
// scrolls beneath it, which is what makes Liquid Glass / blur mean anything.
// Android (and web): the bar stays in the layout flow with a solid canvas
// background — nothing overlaps, so every inset below is 0.
// =============================================================================

export const TabBarBackgroundKinds = {
  /** iOS 26+ Liquid Glass (expo-glass-effect GlassView). */
  Glass: 'glass',
  /** Older iOS: system chrome material (expo-blur BlurView). */
  Blur: 'blur',
  /** Android, web, and iOS with Reduce Transparency: opaque canvas. */
  Solid: 'solid',
} as const;

export type TabBarBackgroundKind =
  (typeof TabBarBackgroundKinds)[keyof typeof TabBarBackgroundKinds];

const FLOATING_PLATFORM = 'ios';

/** True where the bar is drawn over the screens instead of beside them. */
export function tabBarFloats(platform: string): boolean {
  return platform === FLOATING_PLATFORM;
}

export function tabBarBackgroundKind(input: {
  platform: string;
  /** Liquid Glass can be rendered by this binary on this OS. */
  glassAvailable: boolean;
  /** The user's Reduce Transparency accessibility setting. */
  reduceTransparency: boolean;
}): TabBarBackgroundKind {
  if (!tabBarFloats(input.platform)) return TabBarBackgroundKinds.Solid;
  if (input.reduceTransparency) return TabBarBackgroundKinds.Solid;
  return input.glassAvailable ? TabBarBackgroundKinds.Glass : TabBarBackgroundKinds.Blur;
}

/**
 * The system hairline above the bar. Glass draws its own edge highlight, and
 * a hairline on top of it reads as a seam; blur and solid keep the hairline.
 */
export function tabBarHasHairline(kind: TabBarBackgroundKind): boolean {
  return kind !== TabBarBackgroundKinds.Glass;
}

export interface TabBarInset {
  /**
   * Height of the screen's bottom edge that the bar covers. Add it to the
   * bottom padding of scroll content, or pad a non-scrolling screen by it.
   */
  readonly overlap: number;
  /**
   * Bottom inset for the scroll indicator so it ends at the bar's top edge.
   * iOS already insets the indicator by the safe area, so this is the bar
   * without the home-indicator inset.
   */
  readonly scrollIndicatorBottom: number;
}

export const NO_TAB_BAR_INSET: TabBarInset = { overlap: 0, scrollIndicatorBottom: 0 };

export function tabBarInset(input: {
  platform: string;
  /** Measured bar height (safe-area inset included); undefined outside the tabs. */
  tabBarHeight: number | undefined;
  safeAreaBottom: number;
}): TabBarInset {
  const height = input.tabBarHeight;
  if (!tabBarFloats(input.platform)) return NO_TAB_BAR_INSET;
  if (height === undefined || !Number.isFinite(height) || height <= 0) return NO_TAB_BAR_INSET;
  return {
    overlap: height,
    scrollIndicatorBottom: Math.max(0, height - Math.max(0, input.safeAreaBottom)),
  };
}
