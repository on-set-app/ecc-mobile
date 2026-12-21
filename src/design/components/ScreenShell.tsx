import { View, type ViewProps } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useTheme } from '../theme';
import { useTabBarInset } from '../use-tab-bar-inset';
import { EnterView } from './EnterView';

// =============================================================================
// ScreenShell — the ON-SET screen canvas: theme.bg + safe area + enter.
// -----------------------------------------------------------------------------
// Replaces the glass-era GlassBackdrop, which carried an ambient gradient
// wash that ON-SET does not have. Six tab screens had grown byte-identical
// private copies of this; they now share this one.
//
// `react-native-safe-area-context`'s SafeAreaView is the cross-platform
// canonical — RN's built-in is iOS-only (a no-op on Android), which is what
// let the chat header overlap the Android status bar.
//
// Every screen enters with the screen enter animation (EnterView), once, on
// mount; with Reduce Motion or Motion effects off it simply appears.
//
// Tab bar (iOS, Android): the bar floats over the tab screens. By default the shell
// keeps its children ABOVE the bar, exactly where they sat when the bar was
// part of the layout — right for spinners, empty and error states. A screen
// whose child is a scroll view passes `underTabBar` and insets the scroll
// content itself (useTabBarInset), so rows pass beneath the glass. Where the
// bar does not float (web) both modes are the layout they always were.
// =============================================================================

// Bottom is left out where the bar floats: the shell reaches the screen's
// bottom edge there, and the tab bar overlap already includes that inset.
const EDGES_ABOVE_FLOATING_BAR = ['top', 'left', 'right'] as const;

export interface ScreenShellProps extends ViewProps {
  /** Let the children run beneath a floating tab bar; they own the inset. */
  underTabBar?: boolean;
}

export function ScreenShell({ style, children, underTabBar = false, ...rest }: ScreenShellProps) {
  const theme = useTheme();
  const { overlap } = useTabBarInset();
  const floatingBar = overlap > 0;

  return (
    <View
      style={[
        { flex: 1, backgroundColor: theme.bg },
        floatingBar && !underTabBar ? { paddingBottom: overlap } : null,
        style,
      ]}
      {...rest}
    >
      <SafeAreaView style={{ flex: 1 }} edges={floatingBar ? EDGES_ABOVE_FLOATING_BAR : undefined}>
        <EnterView style={{ flex: 1 }}>{children}</EnterView>
      </SafeAreaView>
    </View>
  );
}
