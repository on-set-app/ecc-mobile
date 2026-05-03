import { LinearGradient } from 'expo-linear-gradient';
import { SafeAreaView, View, type ViewProps } from 'react-native';

import { useTheme } from '../theme';

interface Props extends ViewProps {
  intensity?: 'subtle' | 'warm' | 'none';
}

export function GlassBackdrop({ intensity = 'subtle', style, children, ...rest }: Props) {
  const theme = useTheme();

  const top =
    intensity === 'none'
      ? 'rgba(0,0,0,0)'
      : theme.scheme === 'dark'
      ? intensity === 'warm'
        ? 'rgba(236,72,153,0.18)'
        : 'rgba(29,78,216,0.22)'
      : intensity === 'warm'
      ? 'rgba(236,72,153,0.08)'
      : 'rgba(29,78,216,0.09)';
  const bottom = theme.scheme === 'dark' ? 'rgba(10,10,12,0)' : 'rgba(255,255,255,0)';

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
