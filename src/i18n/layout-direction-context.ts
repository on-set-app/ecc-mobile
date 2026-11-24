import { createContext, use } from 'react';
import { useTranslation } from 'react-i18next';

import {
  DEFAULT_LAYOUT_DIRECTION,
  directionForLocale,
  isRtlDirection,
  toLocaleChoice,
  type LayoutDirection,
} from './direction';

// =============================================================================
// The layout direction as React state (production round 2, decision 10).
// -----------------------------------------------------------------------------
// Replaces every read of `I18nManager.isRTL` / the old `isLayoutRtl()` in
// components. Those were module-level reads: they never changed without a
// reload, and the React Compiler may cache a zero-argument call made during
// render. Context is reactive, so a language switch re-renders consumers.
//
// LayoutDirectionProvider (the .tsx next to this file) supplies the value at
// the root; this file has no React Native imports so it can be tested in node.
// =============================================================================

export const LayoutDirectionContext = createContext<LayoutDirection>(DEFAULT_LAYOUT_DIRECTION);

/** The current layout direction: 'rtl' for Arabic, 'ltr' for English. */
export function useLayoutDirection(): LayoutDirection {
  return use(LayoutDirectionContext);
}

/** Shorthand for `useLayoutDirection() === 'rtl'`. */
export function useIsRtl(): boolean {
  return isRtlDirection(useLayoutDirection());
}

/**
 * The direction the current language implies. Used once, by the provider at
 * the root; components read `useLayoutDirection()` instead.
 */
export function useLocaleLayoutDirection(): LayoutDirection {
  const { i18n } = useTranslation();
  return directionForLocale(toLocaleChoice(i18n.language));
}
