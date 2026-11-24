// =============================================================================
// Layout direction, driven from JS (production round 2, decision 10).
// -----------------------------------------------------------------------------
// The app no longer flips React Native's native RTL flag (I18nManager) and
// reloads. Native stays left-to-right; the root view carries a `direction`
// style and every direction-dependent value derives from the language
// through this module and `useLayoutDirection()` (LayoutDirectionProvider).
//
// Why that works on the new architecture (RN 0.88, Fabric):
//   - Yoga honours `direction` on any node, and Fabric pushes each node's
//     resolved direction to its native view (iOS semanticContentAttribute in
//     UIView+ComponentViewProtocol.mm, Android View.layoutDirection in
//     SurfaceMountingManager.kt), so rows, start/end insets, horizontal
//     scroll views and text alignment flip in place, no reload.
//   - Fabric swaps physical left/right props (marginLeft…) only when the
//     native surface itself is RTL (YogaLayoutableShadowNode::layoutTree), so
//     app styles use start/end, never single-sided left/right.
//
// Everything here is pure so it can be unit-tested in node.
// =============================================================================

import type { LocaleChoice } from '../lib/locale-preference';

export const LAYOUT_DIRECTIONS = {
  RTL: 'rtl',
  LTR: 'ltr',
} as const satisfies Record<string, string>;

export type LayoutDirection = (typeof LAYOUT_DIRECTIONS)[keyof typeof LAYOUT_DIRECTIONS];

/** Arabic is the default language, so right-to-left is the default layout. */
export const DEFAULT_LAYOUT_DIRECTION: LayoutDirection = LAYOUT_DIRECTIONS.RTL;

const ENGLISH: LocaleChoice = 'en';

/** i18next's language string → the two app languages (anything not English is Arabic). */
export function toLocaleChoice(language: string | undefined | null): LocaleChoice {
  return language === ENGLISH ? 'en' : 'ar';
}

export function directionForLocale(locale: LocaleChoice): LayoutDirection {
  return locale === ENGLISH ? LAYOUT_DIRECTIONS.LTR : LAYOUT_DIRECTIONS.RTL;
}

export function isRtlDirection(direction: LayoutDirection): boolean {
  return direction === LAYOUT_DIRECTIONS.RTL;
}

export function isLayoutDirection(value: unknown): value is LayoutDirection {
  return value === LAYOUT_DIRECTIONS.RTL || value === LAYOUT_DIRECTIONS.LTR;
}

// -----------------------------------------------------------------------------
// Native stack push animation
// -----------------------------------------------------------------------------

export const STACK_SLIDE_ANIMATIONS = {
  FROM_RIGHT: 'slide_from_right',
  FROM_LEFT: 'slide_from_left',
} as const satisfies Record<string, string>;

export type StackSlideAnimation =
  (typeof STACK_SLIDE_ANIMATIONS)[keyof typeof STACK_SLIDE_ANIMATIONS];

/**
 * The forward (push) animation for a pushed screen.
 *
 * iOS: always `slide_from_right`. react-native-screens maps it to UIKit's own
 * push (RNSConvert.mm), which already mirrors when the stack's `direction`
 * is RTL — and its `slide_from_left` animator mirrors too
 * (RNSScreenStackAnimator.mm), so picking it for RTL would flip twice and
 * slide in from the wrong side.
 *
 * Android and web: the slide resources are physical, so RTL slides in from
 * the left.
 */
export function forwardAnimationFor(
  direction: LayoutDirection,
  platformOS: string,
): StackSlideAnimation {
  if (platformOS === 'ios') return STACK_SLIDE_ANIMATIONS.FROM_RIGHT;
  return isRtlDirection(direction)
    ? STACK_SLIDE_ANIMATIONS.FROM_LEFT
    : STACK_SLIDE_ANIMATIONS.FROM_RIGHT;
}

// -----------------------------------------------------------------------------
// Text inputs
// -----------------------------------------------------------------------------

/**
 * `textAlign` for a TextInput: the physical start side.
 *
 * Unlike <Text>, a TextInput's alignment is physical on both platforms: its
 * text attributes carry no layout direction on iOS (BaseTextInputProps), and
 * Android maps 'left'/'right' to Gravity.LEFT/RIGHT. Left unset, iOS falls
 * back to UIKit's natural alignment, which follows the device language
 * rather than the app's.
 */
export function inputTextAlign(direction: LayoutDirection): 'left' | 'right' {
  return isRtlDirection(direction) ? 'right' : 'left';
}

// -----------------------------------------------------------------------------
// Glyphs
// -----------------------------------------------------------------------------

/**
 * Mirror for a glyph drawn pointing "forward" in left-to-right (a chevron, a
 * paper plane): flipped in RTL so it still points toward the reading end.
 */
export function mirrorForDirection(
  direction: LayoutDirection,
): { transform: [{ scaleX: number }] } | undefined {
  return isRtlDirection(direction) ? { transform: [{ scaleX: -1 }] } : undefined;
}
