import type { IconSymbolName } from '@/components/ui/icon-symbol';

// =============================================================================
// Tab bar icons — one outline/filled pair per tab route.
// -----------------------------------------------------------------------------
// Ink selects: the selected tab shows the FILLED symbol in ink, the rest show
// the OUTLINE in secondary. Where SF Symbols has no filled twin
// (magnifyingglass, calendar) both halves are the same symbol and selection
// reads from ink + label alone.
//
// Names are SF Symbols; `IconSymbolName` keeps each one mapped to a Material
// glyph for Android and web (components/ui/icon-symbol.tsx).
// =============================================================================

export interface TabIconPair {
  readonly outline: IconSymbolName;
  readonly filled: IconSymbolName;
}

export const TAB_ICONS = {
  hub: { outline: 'house', filled: 'house.fill' },
  projects: { outline: 'film', filled: 'film.fill' },
  explore: { outline: 'magnifyingglass', filled: 'magnifyingglass' },
  discover: { outline: 'magnifyingglass', filled: 'magnifyingglass' },
  applications: { outline: 'folder', filled: 'folder.fill' },
  bookings: { outline: 'calendar', filled: 'calendar' },
  tapes: { outline: 'video', filled: 'video.fill' },
  messages: { outline: 'bubble.left', filled: 'bubble.left.fill' },
  me: { outline: 'person.crop.circle', filled: 'person.crop.circle.fill' },
} as const satisfies Record<string, TabIconPair>;

export type TabIconRoute = keyof typeof TAB_ICONS;

/** The symbol a tab shows: filled when selected, outline otherwise. */
export function tabIconName(route: TabIconRoute, selected: boolean): IconSymbolName {
  const pair: TabIconPair = TAB_ICONS[route];
  return selected ? pair.filled : pair.outline;
}
