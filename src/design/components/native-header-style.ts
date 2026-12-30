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
//     semibold), the system Back chevron, an opaque bar in the canvas colour
//     with no hairline, so the page starts below it everywhere. On iOS 26+
//     the chevron and the items are the system's Liquid Glass; on Android it
//     is the solid Material header.
//   - Tab roots: on iOS the large title, collapsing into the bar on scroll
//     (the list uses contentInsetAdjustmentBehavior="automatic" and runs
//     beneath the bar). On iOS 26+ the bar's background is the system's own
//     (clear at rest, its scroll-edge effect once content passes beneath);
//     before 26 the canvas colour. Android: the solid header, compact title.
//
// Back reads "Back" («رجوع») for screen readers and in every language, never
// the previous screen's title (the e2e flows tap it by that name), and has
// no long-press menu, whose rows would all read the same.
// =============================================================================

export type NativeHeaderLook = 'pushed' | 'tabRoot';

export function useNativeHeaderStyle(look: NativeHeaderLook): NativeStackNavigationOptions {
  const theme = useTheme();
  const { t, i18n } = useTranslation();
  const uiLocale = i18n.language === 'en' ? 'en' : 'ar';
  const backTitle = t('common.back');
  return useMemo(() => {
    const largeTitle = look === 'tabRoot' && Platform.OS === 'ios';
    // A background colour hides the large title on iOS 26: the system's own there.
    const systemBackground = largeTitle && systemBarsAreGlass();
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
