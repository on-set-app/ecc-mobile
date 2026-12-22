// =============================================================================
// Tab bar icons — the design's line icons, one per tab route.
// -----------------------------------------------------------------------------
// The bar draws its own stroke glyphs (TabIcon, react-native-svg) on a 24
// grid, so iOS, Android and web show the same outline icon. Selection never
// swaps to a filled symbol: the selected tab keeps its outline and only
// thickens the stroke, with the lens ink and a bold label beside it, so the
// selection never rests on colour alone.
//
//   Today: a house · Roles and Talent: a magnifying glass · Projects: a
//   folder · Messages: a speech bubble with three dots · Profile and
//   Account: a plain person outline.
// =============================================================================

/** Stroke of an unselected tab glyph (24 grid). */
export const TAB_ICON_STROKE = 1.8;
/** Stroke of the selected tab glyph: the same outline, drawn heavier. */
export const TAB_ICON_STROKE_SELECTED = 2.15;

/** One SVG path per glyph, on a 24 × 24 grid; stroke only, round caps and joins. */
export const TAB_ICONS = {
  hub: 'M3.5 10.2 12 3.5l8.5 6.7V20.5h-5.6v-6.2H9.1v6.2H3.5Z',
  projects: 'M3 6.5h6.8l2 2.1H21V20H3Z',
  explore: 'M15.6 15.6 21 21M17 10.5a6.5 6.5 0 1 1-13 0 6.5 6.5 0 0 1 13 0',
  discover: 'M15.6 15.6 21 21M17 10.5a6.5 6.5 0 1 1-13 0 6.5 6.5 0 0 1 13 0',
  messages:
    'M20.8 11.2c0 4.3-4 7.8-8.8 7.8-1.2 0-2.3-.2-3.3-.6L3.5 20.5l1.4-4.3A7.4 7.4 0 0 1 3.2 11.2c0-4.3 3.9-7.8 8.8-7.8s8.8 3.5 8.8 7.8ZM8.2 11.2h.1M12 11.2h.1M15.8 11.2h.1',
  me: 'M16 7.2a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM4.5 20.5v-1.3c0-3.2 3.4-5.7 7.5-5.7s7.5 2.5 7.5 5.7v1.3',
} as const satisfies Record<string, string>;

export type TabIconRoute = keyof typeof TAB_ICONS;

/** The stroke a tab glyph is drawn with. */
export function tabIconStroke(selected: boolean): number {
  return selected ? TAB_ICON_STROKE_SELECTED : TAB_ICON_STROKE;
}
