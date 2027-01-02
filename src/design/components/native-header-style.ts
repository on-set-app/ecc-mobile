import type { NativeStackNavigationOptions } from 'expo-router';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform } from 'react-native';

import { systemBarsAreGlass } from '@/components/ui/chrome-material';

import { useTheme } from '../theme';
import { fontFamilyFor } from '../tokens';

// =============================================================================
// useNativeHeaderStyle — how every native navigation bar looks (DESIGN.md,
// Navigation rules). The root stack uses the `pushed` look, each tab's own
// stack the `tabRoot` look (TabRootStack).
//
//   - Pushed screens: the compact title in the app's face (Plex or Inter, 17
//     semibold), the system Back chevron, no hairline. On iOS 26+ the bar is
//     the system's own, clear: the page is laid out from the top of the
//     window, starts below the bar at rest and scrolls beneath it, under the
//     system's scroll-edge effect; the chevron and the items are Liquid
//     Glass (nav-bar-inset.tsx: the main scroll view insets itself, a body
//     that does not scroll is laid out below the bar). Before iOS 26 the bar
//     is opaque in the canvas colour, and on Android the solid Material
//     header; the page starts below it.
//   - Tab roots: on iOS the large title, collapsing into the bar on scroll
//     (the list uses contentInsetAdjustmentBehavior="automatic", runs
//     beneath the bar, and is wrapped in TabRootScroll so the bar follows it). On iOS 26+ the bar's background is the system's own
//     (clear at rest, its scroll-edge effect once content passes beneath);
//     before 26 the canvas colour. Android: the solid header, compact title.
//   - Pinned (a tab root whose search field and filters stay pinned above
//     the list: Messages): the compact bar, opaque in the canvas colour on
//     every platform, so the pinned controls sit below it.
//
// Back reads "Back" («رجوع») for screen readers and in every language, never
// the previous screen's title (the e2e flows tap it by that name), and has
// no long-press menu, whose rows would all read the same.
// =============================================================================

export type NativeHeaderLook = 'pushed' | 'tabRoot' | 'pinned';

export function useNativeHeaderStyle(look: NativeHeaderLook): NativeStackNavigationOptions {
  const theme = useTheme();
  const { t, i18n } = useTranslation();
  const uiLocale = i18n.language === 'en' ? 'en' : 'ar';
  const backTitle = t('common.back');
  return useMemo(() => {
    const largeTitle = look === 'tabRoot' && Platform.OS === 'ios';
    // iOS 26+: the system's own bar, clear over the page (no background
    // colour; a colour would also hide the large title). expo-router then
    // makes the bar translucent and the screen runs beneath it.
    const systemBackground = look !== 'pinned' && Platform.OS === 'ios' && systemBarsAreGlass();
    return {
      // A route in the list shows nothing until its screen names itself.
      title: '',
      headerStyle: systemBackground ? undefined : { backgroundColor: theme.bg },
      headerShadowVisible: false,
      headerTintColor: theme.text.primary,
      headerTitleAlign: 'center',
      headerTitleStyle: {
        fontFamily: fontFamilyFor(uiLocale, '600'),
        fontSize: 17,
        color: theme.text.primary,
      },
      headerLargeTitleEnabled: largeTitle,
      headerLargeTitleStyle: {
        fontFamily: fontFamilyFor(uiLocale, '700'),
        color: theme.text.primary,
      },
      headerLargeStyle: systemBackground ? undefined : { backgroundColor: theme.bg },
      headerLargeTitleShadowVisible: false,
      headerBackTitle: backTitle,
      headerBackButtonDisplayMode: 'minimal',
      headerBackButtonMenuEnabled: false,
    } satisfies NativeStackNavigationOptions;
  }, [look, theme, uiLocale, backTitle]);
}
