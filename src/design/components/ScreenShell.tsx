import { View, type ViewProps } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useTheme } from '../theme';

// =============================================================================
// ScreenShell — the flat ON-SET screen canvas: theme.bg + safe area.
// -----------------------------------------------------------------------------
// Replaces the glass-era GlassBackdrop, which carried an ambient gradient
// wash that ON-SET does not have. Six tab screens had grown byte-identical
// private copies of this; they now share this one.
//
// `react-native-safe-area-context`'s SafeAreaView is the cross-platform
// canonical — RN's built-in is iOS-only (a no-op on Android), which is what
// let the chat header overlap the Android status bar.
// =============================================================================

export function ScreenShell({ style, children, ...rest }: ViewProps) {
  const theme = useTheme();

  return (
    <View style={[{ flex: 1, backgroundColor: theme.bg }, style]} {...rest}>
      <SafeAreaView style={{ flex: 1 }}>{children}</SafeAreaView>
    </View>
  );
}
