import { MIN_TOUCH_TARGET, size, space, typography } from '../design/tokens';

// =============================================================================
// Floating chrome geometry — the controls that float over content: the
// floating dock and the round glass buttons (in the page, over photos, in
// the media viewers). Pure: no React, no native modules. Their material (glass or
// its solid twin) is src/lib/material.ts, the same rule as every glass
// surface.
// =============================================================================

// -----------------------------------------------------------------------------
// Floating action bar geometry: the dock. DESIGN.md (Navigation) keeps it to
// the talent profile and the applicant screen; everywhere else the
// committing action sits in the page (src/design/dock-usage.test.ts).
// -----------------------------------------------------------------------------

/** Widest the dock grows (iPad, landscape). */
export const FLOATING_CHROME_MAX_WIDTH = 480;

/** The buttons: the round secondaries' diameter and the primary's height (the dock's 54). */
export const FLOATING_ACTION_ITEM_SIZE = 54;
/**
 * The dock is its row of buttons and nothing more: no bar behind them, so
 * no padding around them either. As tall as a button.
 */
export const FLOATING_ACTION_BAR_HEIGHT = FLOATING_ACTION_ITEM_SIZE;
/** Between two buttons of the dock. */
const ACTION_BAR_GAP = 10;
/** Most round secondaries the bar holds next to its primary. */
export const FLOATING_ACTION_BAR_MAX_SECONDARY = 2;
/** Distance from each side of the screen: the page's own side margin, so the buttons line up with it. */
const SIDE_GUTTER = space[4];
/** Lift above the bottom edge on devices with no home indicator. */
const MIN_BOTTOM_GAP = space[3];
/**
 * Room between the last line of content and the buttons' top edge. The
 * soft fade (where it is drawn) rises as far above the buttons, so at rest
 * the page ends just where the fade begins.
 */
const CONTENT_CLEARANCE = space[4];

export interface FloatingActionBarFrame {
  /** The row's height: one button. */
  readonly height: number;
  /** Distance from the window's bottom edge to the buttons' bottom edge. */
  readonly bottom: number;
  /** Equal inset from each side (the same in LTR and RTL). */
  readonly sideInset: number;
  /** Between two buttons. */
  readonly gap: number;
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
}): FloatingActionBarFrame {
  const sideSafeArea = Math.max(
    finiteOrZero(input.safeAreaLeft),
    finiteOrZero(input.safeAreaRight),
  );
  const centredInset = (finiteOrZero(input.windowWidth) - FLOATING_CHROME_MAX_WIDTH) / 2;
  return {
    height: FLOATING_ACTION_BAR_HEIGHT,
    bottom: Math.max(finiteOrZero(input.safeAreaBottom), MIN_BOTTOM_GAP),
    sideInset: Math.max(SIDE_GUTTER + sideSafeArea, centredInset),
    gap: ACTION_BAR_GAP,
    itemSize: FLOATING_ACTION_ITEM_SIZE,
  };
}

export interface FloatingActionBarInset {
  /**
   * Bottom padding for the screen's scroll content so its last line ends
   * above the bar: from the window bottom to the buttons' top edge, plus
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
  // The same with or without a primary: the row keeps its height.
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
 * Width of the compact row a bar draws with no primary: just its round
 * secondaries and the gaps between them, set against the trailing edge.
 * 0 with no secondary (nothing is drawn).
 */
export function floatingActionSecondaryOnlyWidth(input: {
  frame: FloatingActionBarFrame;
  secondaryCount: number;
}): number {
  const count = floatingActionSecondaryCount(input.secondaryCount);
  if (count === 0) return 0;
  const { gap, itemSize } = input.frame;
  return count * itemSize + (count - 1) * gap;
}

// -----------------------------------------------------------------------------
// What lifts the dock off the page (DESIGN.md, Materials): never a bar or a
// fill beneath the buttons. On iOS 26+ the page's own scroll edge effect
// behind them (modules/scroll-edge); elsewhere a soft fade into the canvas.
// -----------------------------------------------------------------------------

export const FloatingEdgeTreatments = {
  /** The system's scroll edge effect, drawn by the page's scroll view. */
  System: 'system',
  /** A gradient from clear to the canvas colour, behind the buttons. */
  Fade: 'fade',
} as const;

export type FloatingEdgeTreatment = (typeof FloatingEdgeTreatments)[keyof typeof FloatingEdgeTreatments];

/**
 * The system's edge effect on iOS 26+ (where the app draws Liquid Glass)
 * in a binary that ships the native view, unless Reduce Transparency is on;
 * the soft fade on Android, older iOS, the web, with Reduce Transparency and
 * in a binary without the view.
 */
export function floatingEdgeTreatment(input: {
  platform: string;
  /** Liquid Glass can be rendered (iOS 26+, the Liquid Glass design). */
  glassAvailable: boolean;
  reduceTransparency: boolean;
  /** This binary ships the native view (modules/scroll-edge). */
  hasNativeView: boolean;
}): FloatingEdgeTreatment {
  return input.platform === 'ios' && input.glassAvailable && input.hasNativeView && !input.reduceTransparency
    ? FloatingEdgeTreatments.System
    : FloatingEdgeTreatments.Fade;
}

export interface FloatingActionBarFade {
  /** From the window's bottom edge to the fade's top, which is clear. */
  readonly height: number;
  /** Gradient stops, top to bottom: clear, then the canvas from the buttons' middle down. */
  readonly locations: readonly [number, number, number];
}

/**
 * The soft fade behind the dock: it rises CONTENT_CLEARANCE above the
 * buttons (where the resting page ends), is the full canvas colour from the
 * buttons' middle down to the window's bottom edge, so no line of text
 * shows sharp behind a button or between two.
 */
export function floatingActionBarFade(frame: FloatingActionBarFrame): FloatingActionBarFade {
  const height = frame.bottom + frame.height + CONTENT_CLEARANCE;
  const solidFrom = (CONTENT_CLEARANCE + frame.height / 2) / height;
  return { height, locations: [0, solidFrom, 1] };
}

/**
 * The fade's colours from the canvas colour: the same colour at no alpha
 * (never `transparent`, which is clear black and greys the middle of the
 * gradient), then the canvas twice.
 */
export function floatingFadeColors(bg: string): readonly [string, string, string] {
  const clear = /^#[0-9a-f]{6}$/i.test(bg) ? `${bg}00` : 'transparent';
  return [clear, bg, bg];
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
/** The label's tallest line box at scale 1: the button label, in either script. */
const PRIMARY_LINE_HEIGHT = Math.max(
  typography.scale.label.lineHeight,
  typography.scale.label.arLineHeight,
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
  const row = Math.max(0, finiteOrZero(input.windowWidth) - 2 * frame.sideInset);
  const pill = row - secondaries * (frame.itemSize + frame.gap);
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
// Round buttons
// -----------------------------------------------------------------------------

export const RoundButtonSizes = {
  /**
   * Every round glass button: in the page, the photo arrows and the media
   * viewers' controls, the size of the navigation bar's glass buttons.
   */
  Regular: 'regular',
} as const;

export type RoundButtonSize = (typeof RoundButtonSizes)[keyof typeof RoundButtonSizes];

export interface RoundButtonMetrics {
  /** The visible circle. */
  readonly diameter: number;
  /** The tappable box around it: never below MIN_TOUCH_TARGET. */
  readonly hitBox: number;
}

const ROUND_BUTTON_DIAMETER: Record<RoundButtonSize, number> = {
  regular: 44,
};

/**
 * The circle keeps the full hit area through its own padded box, not
 * `hitSlop` (react-native-web ignores it; tokens, MIN_TOUCH_TARGET).
 */
export function roundButtonMetrics(sizeName: RoundButtonSize): RoundButtonMetrics {
  const diameter = ROUND_BUTTON_DIAMETER[sizeName];
  return { diameter, hitBox: Math.max(diameter, MIN_TOUCH_TARGET) };
}
