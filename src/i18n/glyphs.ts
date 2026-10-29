// =============================================================================
// Direction-aware Unicode glyph helpers
// -----------------------------------------------------------------------------
// Arrow glyphs are NOT auto-mirrored by the layout engine. Even though
// `flexDirection: 'row'` flips children in RTL, the actual *characters*
// `→` / `←` keep pointing the way they were typed. Visually that breaks the
// user's expected reading direction.
//
// Decorative navigation arrows were removed app-wide (production round 1,
// decision 1); the only remaining directional glyph is the date range
// separator below.
//
// Helpers take `lang: 'ar' | 'en'` for explicit caller intent. They do NOT
// read I18nManager directly — the JSX context already knows the current
// language via i18n.language; passing it explicitly keeps the rendering pure.
// =============================================================================

export type SupportedLocale = 'ar' | 'en';

/**
 * Date / range separator. In LTR a → reads "from … to"; in RTL the
 * equivalent reading order needs a left-pointing arrow.
 */
export function rangeSeparator(lang: SupportedLocale): string {
  return lang === 'ar' ? '←' : '→';
}
