import { LinearGradient } from 'expo-linear-gradient';
import { View, type ViewProps } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useTheme } from '../theme';

// `react-native-safe-area-context`'s SafeAreaView is the cross-platform
// canonical — RN's built-in is iOS-only (Android no-op), which was
// causing the chat header to overlap the status bar on Android.

interface Props extends ViewProps {
  intensity?: 'subtle' | 'warm' | 'none';
}

export function GlassBackdrop({ intensity = 'subtle', style, children, ...rest }: Props) {
  const theme = useTheme();

  // Top-of-screen ambient glow:
  // - "subtle"  → cinematic gold wash (the default — frames the hero content)
  // - "warm"    → deeper amber for emotionally-warmer surfaces (welcome, success)
  // - "none"    → no gradient (pure flat backdrop)
  const top =
    intensity === 'none'
      ? 'rgba(0,0,0,0)'
      : theme.scheme === 'dark'
      ? intensity === 'warm'
        ? 'rgba(229,184,85,0.20)'   // luminous gold @ 20% on near-black
        : 'rgba(184,134,44,0.18)'   // brass @ 18% — quieter ambient
      : intensity === 'warm'
      ? 'rgba(229,184,85,0.12)'     // luminous gold @ 12% on cream
      : 'rgba(184,134,44,0.08)';    // brass @ 8% — subtle ambient
  // Bottom of the gradient fades to the bg color so the wash dissolves cleanly.
  const bottom = theme.scheme === 'dark' ? 'rgba(11,9,7,0)' : 'rgba(250,247,240,0)';

  return (
    <View style={[{ flex: 1, backgroundColor: theme.bg }, style]} {...rest}>
      {intensity !== 'none' ? (
        <LinearGradient
          colors={[top, bottom]}
          style={{ position: 'absolute', left: 0, right: 0, top: 0, height: 480 }}
        />
      ) : null}
      <SafeAreaView style={{ flex: 1 }}>{children}</SafeAreaView>
    </View>
  );
}
