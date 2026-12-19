import { MIN_TOUCH_TARGET, size, space, typography } from '../design/tokens';

// =============================================================================
// Floating chrome — the controls that float over content: the tab bar, the
// round buttons at the top of a screen, the floating action bar and the
// controls laid over photos (DESIGN.md, Materials). Pure: no React, no
// native modules.
// -----------------------------------------------------------------------------
// One material decision for all of them. Liquid Glass where the system can
// draw it and the user allows transparency; otherwise the same shape, solid
// (`surface`, the `borderControl` outline and the `shadowFloat` lift; amber
// for the primary). Layout, colour and type do not change with the material,
// so a screen reads the same with glass clear, tinted or off (iOS 27).
// =============================================================================

export const FloatingChromeKinds = {
  /** iOS 26+ Liquid Glass (expo-glass-effect GlassView). */
  Glass: 'glass',
  /** Everywhere else: the opaque design-system surface with a float shadow. */
  Solid: 'solid',
} as const;

export type FloatingChromeKind = (typeof FloatingChromeKinds)[keyof typeof FloatingChromeKinds];

export interface FloatingChromeSettings {
  platform: string;
  /** Liquid Glass can be rendered by this binary on this OS. */
  glassAvailable: boolean;
  /** The user's Reduce Transparency accessibility setting. */
  reduceTransparency: boolean;
  /**
   * The user's Increase Contrast setting (iOS darker system colors): glass
   * and blur lower the contrast of the labels over them, so chrome goes solid.
   */
  increaseContrast: boolean;
}

/** The only platform where the system draws glass or blur behind chrome. */
const TRANSLUCENT_PLATFORM = 'ios';

/**
 * True where chrome may be see-through at all: iOS, with neither Reduce
 * Transparency nor Increase Contrast on. Android and web are always opaque.
 */
export function translucentChromeAllowed(
  input: Pick<FloatingChromeSettings, 'platform' | 'reduceTransparency' | 'increaseContrast'>,
): boolean {
  return (
    input.platform === TRANSLUCENT_PLATFORM && !input.reduceTransparency && !input.increaseContrast
  );
}

/**
 * Glass or solid for the floating controls. Unlike the tab bar there is no
 * blur middle step on older iOS: a small control on a blur reads as a smudge,
 * so it takes the solid twin there (the build brief: "Android, older iOS and
 * Reduce Transparency: same shapes, solid fill + shadow-float").
 */
export function floatingChromeKind(input: FloatingChromeSettings): FloatingChromeKind {
  return translucentChromeAllowed(input) && input.glassAvailable
    ? FloatingChromeKinds.Glass
    : FloatingChromeKinds.Solid;
}

// -----------------------------------------------------------------------------
// Floating action bar geometry (ProducerHero and RoleDetail boards)
// -----------------------------------------------------------------------------

/** Widest a floating capsule grows (iPad, landscape); shared with the tab bar. */
export const FLOATING_CHROME_MAX_WIDTH = 480;

/** Inner buttons: the round secondaries and the primary's height. */
export const FLOATING_ACTION_ITEM_SIZE = space[14] + space[1];
/** Padding inside the capsule, all round, and the gap between its buttons. */
const ACTION_BAR_PADDING = space[2];
/** The capsule: an item plus its padding above and below (76 on the board). */
export const FLOATING_ACTION_BAR_HEIGHT = FLOATING_ACTION_ITEM_SIZE + 2 * ACTION_BAR_PADDING;
/** Most round secondaries the bar holds next to its primary. */
export const FLOATING_ACTION_BAR_MAX_SECONDARY = 2;
/** Distance from each side of the screen. */
const SIDE_GUTTER = space[4];
/** Lift above the bottom edge on devices with no home indicator. */
const MIN_BOTTOM_GAP = space[3];
/** Gap above the tab bar when the bar is drawn on a tab screen. */
const GAP_ABOVE_TAB_BAR = space[3];
/** Breathing room between the last line of content and the bar's top edge. */
const CONTENT_CLEARANCE = space[4];

export interface FloatingActionBarFrame {
  readonly height: number;
  /** Distance from the window's bottom edge to the capsule's bottom edge. */
  readonly bottom: number;
  /** Equal inset from each side (the same in LTR and RTL). */
  readonly sideInset: number;
  readonly cornerRadius: number;
  /** Padding inside the capsule and gap between its buttons. */
  readonly padding: number;
  /** Diameter of a round secondary and height of the primary. */
  readonly itemSize: number;
}

function finiteOrZero(value: number): number {
  return Number.isFinite(value) ? Math.max(0, value) : 0;
}

export function floatingActionBarFrame(input: {
  windowWidth: number;
  safeAreaBottom: number;
  safeAreaLeft: number;
  safeAreaRight: number;
  /**
   * What the tab bar covers on this screen (useTabBarInset().overlap); 0
   * outside the tab navigator. Above 0 the bar sits on top of the tab bar
   * instead of the home indicator.
   */
  tabBarOverlap: number;
}): FloatingActionBarFrame {
  const sideSafeArea = Math.max(
    finiteOrZero(input.safeAreaLeft),
    finiteOrZero(input.safeAreaRight),
  );
  const centredInset = (finiteOrZero(input.windowWidth) - FLOATING_CHROME_MAX_WIDTH) / 2;
  const tabBarOverlap = finiteOrZero(input.tabBarOverlap);
  return {
    height: FLOATING_ACTION_BAR_HEIGHT,
    bottom:
      tabBarOverlap > 0
        ? tabBarOverlap + GAP_ABOVE_TAB_BAR
        : Math.max(finiteOrZero(input.safeAreaBottom), MIN_BOTTOM_GAP),
    sideInset: Math.max(SIDE_GUTTER + sideSafeArea, centredInset),
    cornerRadius: FLOATING_ACTION_BAR_HEIGHT / 2,
    padding: ACTION_BAR_PADDING,
    itemSize: FLOATING_ACTION_ITEM_SIZE,
  };
}

export interface FloatingActionBarInset {
  /**
   * Bottom padding for the screen's scroll content so its last line ends
   * above the bar: from the window bottom to the capsule's top edge, plus
   * a little clearance. 0 when the bar is not shown (keep your own end
   * padding then).
   */
  readonly contentPadding: number;
  /**
   * Bottom inset for the scroll indicator so it ends at the bar's top edge.
   * iOS already insets the indicator by the safe area, so that is taken off.
   */
  readonly scrollIndicatorBottom: number;
}

export const NO_FLOATING_ACTION_BAR_INSET: FloatingActionBarInset = {
  contentPadding: 0,
  scrollIndicatorBottom: 0,
};

export function floatingActionBarInset(input: {
  frame: FloatingActionBarFrame;
  safeAreaBottom: number;
  /** Whether the screen shows its bar (it has a primary or a secondary). Default true. */
  shown?: boolean;
}): FloatingActionBarInset {
  if (input.shown === false) return NO_FLOATING_ACTION_BAR_INSET;
  // The same with or without a primary: the capsule keeps its height.
  const top = input.frame.bottom + input.frame.height;
  return {
    contentPadding: top + CONTENT_CLEARANCE,
    scrollIndicatorBottom: Math.max(0, top - finiteOrZero(input.safeAreaBottom)),
  };
}

/** Round secondaries the bar draws: never more than the maximum, never negative. */
export function floatingActionSecondaryCount(count: number): number {
  return Math.min(
    FLOATING_ACTION_BAR_MAX_SECONDARY,
    Math.max(0, Math.floor(finiteOrZero(count))),
  );
}

/**
 * Width of the compact capsule a bar draws with no primary: just its round
 * secondaries, padded like the full bar, set against the trailing edge.
 * 0 with no secondary (nothing is drawn).
 */
export function floatingActionSecondaryOnlyWidth(input: {
  frame: FloatingActionBarFrame;
  secondaryCount: number;
}): number {
  const count = floatingActionSecondaryCount(input.secondaryCount);
  if (count === 0) return 0;
  const { padding, itemSize } = input.frame;
  return 2 * padding + count * itemSize + (count - 1) * padding;
}

// -----------------------------------------------------------------------------
// The primary's label: room and Dynamic Type limit
// -----------------------------------------------------------------------------

/** Inside the primary pill: horizontal padding, and the vertical floor above and below the label. */
export const PRIMARY_PADDING_HORIZONTAL = space[4];
const PRIMARY_PADDING_VERTICAL = space[1];
/** A trailing glyph and its gap. */
const PRIMARY_ICON_SLOT = size.iconLg + space[2];
/** The narrowest label that still gets the trailing glyph; below it the glyph goes. */
const MIN_LABEL_WIDTH_WITH_ICON = space[16] * 2 + space[4];
/** The label wraps to two lines before it shrinks. */
export const PRIMARY_LABEL_MAX_LINES = 2;
/**
 * The label's tallest line box at scale 1: headline, compact, in either
 * script (Text gives compact Arabic 1.4 × size).
 */
const PRIMARY_LINE_HEIGHT = Math.max(
  typography.scale.headline.lineHeight,
  Math.round(typography.scale.headline.size * 1.4),
);

export interface FloatingActionPrimaryLayout {
  /** Width left for the label text. */
  readonly labelWidth: number;
  /** Whether the trailing glyph fits beside a readable label. */
  readonly showIcon: boolean;
  readonly maxLines: number;
  /**
   * Largest Dynamic Type multiplier at which two lines still fit the pill
   * (the bar keeps its height); past it the label stays this size.
   */
  readonly maxFontScale: number;
}

export function floatingActionPrimaryLayout(input: {
  frame: FloatingActionBarFrame;
  windowWidth: number;
  secondaryCount: number;
  hasIcon: boolean;
}): FloatingActionPrimaryLayout {
  const { frame } = input;
  const secondaries = floatingActionSecondaryCount(input.secondaryCount);
  const capsule = Math.max(0, finiteOrZero(input.windowWidth) - 2 * frame.sideInset);
  const pill = capsule - 2 * frame.padding - secondaries * (frame.itemSize + frame.padding);
  const text = Math.max(0, pill - 2 * PRIMARY_PADDING_HORIZONTAL);
  const showIcon = input.hasIcon && text - PRIMARY_ICON_SLOT >= MIN_LABEL_WIDTH_WITH_ICON;
  return {
    labelWidth: showIcon ? text - PRIMARY_ICON_SLOT : text,
    showIcon,
    maxLines: PRIMARY_LABEL_MAX_LINES,
    maxFontScale: Math.max(
      1,
      (frame.itemSize - 2 * PRIMARY_PADDING_VERTICAL) /
        (PRIMARY_LABEL_MAX_LINES * PRIMARY_LINE_HEIGHT),
    ),
  };
}

// -----------------------------------------------------------------------------
// Layering
// -----------------------------------------------------------------------------

/**
 * zIndex (iOS, web) and elevation (Android, which orders siblings by
 * elevation before zIndex) for chrome floating above a screen's scroll
 * content: the floating top row and the StatusBarBackdrop.
 */
export const FLOATING_CHROME_LAYER = 10;

// -----------------------------------------------------------------------------
// Round buttons
// -----------------------------------------------------------------------------

export const RoundButtonSizes = {
  /** Top-of-screen buttons (back, settings, more, share). */
  Regular: 'regular',
  /** Previous / next arrows laid over a photo. */
  Compact: 'compact',
} as const;

export type RoundButtonSize = (typeof RoundButtonSizes)[keyof typeof RoundButtonSizes];

export interface RoundButtonMetrics {
  /** The visible circle. */
  readonly diameter: number;
  /** The tappable box around it: never below MIN_TOUCH_TARGET. */
  readonly hitBox: number;
}

const ROUND_BUTTON_DIAMETER: Record<RoundButtonSize, number> = {
  regular: space[12],
  compact: space[10] + space[1],
};

/**
 * A smaller circle keeps the full hit area through its own padded box, not
 * `hitSlop` (react-native-web ignores it; tokens, MIN_TOUCH_TARGET).
 */
export function roundButtonMetrics(sizeName: RoundButtonSize): RoundButtonMetrics {
  const diameter = ROUND_BUTTON_DIAMETER[sizeName];
  return { diameter, hitBox: Math.max(diameter, MIN_TOUCH_TARGET) };
}

// -----------------------------------------------------------------------------
// Round buttons at the top of a detail screen (RoleDetail board)
// -----------------------------------------------------------------------------

/** Gap between the status bar (safe area) and the round buttons' hit boxes. */
const TOP_BAR_GAP = space[2];
/** Room between the buttons' hit boxes and the first line of content. */
const TOP_BAR_CONTENT_CLEARANCE = space[2];

export interface FloatingTopBarFrame {
  /** Distance from the window's top edge to the buttons' hit boxes. */
  readonly top: number;
  /** Equal inset from each side (the same in LTR and RTL). */
  readonly sideInset: number;
  /** Height of the row: one regular round button's hit box. */
  readonly height: number;
  /** Top padding for the scroll content so its first line starts below the buttons. */
  readonly contentPaddingTop: number;
}

/**
 * Where the round back / share / more buttons float over a pushed detail
 * screen that hides the navigation bar, and how far its scroll content
 * starts below them. The content still scrolls up beneath them (they float).
 */
export function floatingTopBarFrame(input: {
  safeAreaTop: number;
  safeAreaLeft: number;
  safeAreaRight: number;
}): FloatingTopBarFrame {
  const { hitBox } = roundButtonMetrics(RoundButtonSizes.Regular);
  const top = finiteOrZero(input.safeAreaTop) + TOP_BAR_GAP;
  const sideSafeArea = Math.max(
    finiteOrZero(input.safeAreaLeft),
    finiteOrZero(input.safeAreaRight),
  );
  return {
    top,
    sideInset: SIDE_GUTTER + sideSafeArea,
    height: hitBox,
    contentPaddingTop: top + hitBox + TOP_BAR_CONTENT_CLEARANCE,
  };
}
