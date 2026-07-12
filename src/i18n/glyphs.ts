// =============================================================================
// Direction-aware Unicode glyph helpers
// -----------------------------------------------------------------------------
// Arrow and chevron glyphs are NOT auto-mirrored by the layout engine. Even
// though `flexDirection: 'row'` flips children in RTL, the actual *characters*
// `→` and `›` remain right-pointing. Visually that breaks the user's expected
// reading direction.
//
// Use these helpers anywhere a directional glyph appears in user-visible text:
//   - Forward / next / "go to" arrows  → forwardArrow
//   - Back / previous chevrons        → backChevron / forwardChevron
//   - Date range separators          → rangeSeparator
//
// All helpers take `lang: 'ar' | 'en'` for explicit caller intent. They do
// NOT read I18nManager directly — the JSX context already knows the current
// language via i18n.language; passing it explicitly keeps the rendering pure.
// =============================================================================

export type SupportedLocale = 'ar' | 'en';

/** "Forward" / continue / next-action arrow. RTL-aware. */
export function forwardArrow(lang: SupportedLocale): string {
  return lang === 'ar' ? '←' : '→';
}

/** "Back" arrow. RTL-aware (back in LTR points left, in RTL points right). */
export function backArrow(lang: SupportedLocale): string {
  return lang === 'ar' ? '→' : '←';
}

/**
 * Forward chevron — used for "go to" affordances (row endings, list rows).
 * In LTR the chevron points right (›); in RTL it points left (‹).
 */
export function forwardChevron(lang: SupportedLocale): string {
  return lang === 'ar' ? '‹' : '›';
}

/**
 * Back chevron — used as the back affordance (top-left of a screen in LTR,
 * top-right in RTL). In LTR points left (‹); in RTL points right (›).
 */
export function backChevron(lang: SupportedLocale): string {
  return lang === 'ar' ? '›' : '‹';
}

/**
 * Date / range separator. In LTR a → reads "from … to"; in RTL the
 * equivalent reading order needs a left-pointing arrow.
 */
export function rangeSeparator(lang: SupportedLocale): string {
  return lang === 'ar' ? '←' : '→';
}
