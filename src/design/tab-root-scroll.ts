// =============================================================================
// Whether a tab root's list is named to its screen as the scroll view the
// navigation bar follows (TabRootScroll, modules/nav-bar-scroll).
//
// Only on iOS, only on a tab's root screen (the large title: TabRootStack),
// and only in a binary that ships the native view. Everywhere else the list
// renders as it is: Android's solid header has no large title, and a pushed
// screen's clear bar insets its page itself (nav-bar-inset.tsx).
// =============================================================================

export interface TabRootScrollContext {
  platform: string;
  inNativeTab: boolean;
  hasNativeView: boolean;
}

export function namesTabRootList({ platform, inNativeTab, hasNativeView }: TabRootScrollContext): boolean {
  return platform === 'ios' && inNativeTab && hasNativeView;
}
