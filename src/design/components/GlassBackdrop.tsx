import { View, type ViewProps } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useTheme } from '../theme';

// `react-native-safe-area-context`'s SafeAreaView is the cross-platform
// canonical — RN's built-in is iOS-only (Android no-op), which was
// causing the chat header to overlap the status bar on Android.

interface Props extends ViewProps {
  /** @deprecated Ambient gradients are gone in ON-SET — accepted, ignored. */
  intensity?: 'subtle' | 'warm' | 'none';
}

/**
 * @deprecated ON-SET is flat — this now renders a plain `theme.bg` screen
 * container (SafeArea included), with no ambient gradient wash. Kept so
 * existing screen call sites keep compiling.
 */
export function GlassBackdrop({ intensity: _intensity = 'subtle', style, children, ...rest }: Props) {
  const theme = useTheme();

  return (
    <View style={[{ flex: 1, backgroundColor: theme.bg }, style]} {...rest}>
      <SafeAreaView style={{ flex: 1 }}>{children}</SafeAreaView>
    </View>
  );
}
