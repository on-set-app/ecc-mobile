import { BlurView } from 'expo-blur';
import { Platform, StyleSheet, View, type ViewProps } from 'react-native';

import { blur as blurTokens } from '../tokens';
import { useTheme } from '../theme';

interface Props extends ViewProps {
  intensity?: keyof typeof blurTokens;
  position?: 'top' | 'bottom';
}

export function GlassBar({
  intensity = 'md',
  position = 'bottom',
  style,
  children,
  ...rest
}: Props) {
  const theme = useTheme();
  const borderKey = position === 'bottom' ? 'borderTopWidth' : 'borderBottomWidth';
  const borderColorKey = position === 'bottom' ? 'borderTopColor' : 'borderBottomColor';
  const hairline = StyleSheet.hairlineWidth;

  // Android's BlurView is approximate — fall back to a flat translucent surface
  if (Platform.OS === 'android') {
    return (
      <View
        {...rest}
        style={[
          {
            backgroundColor: theme.scheme === 'dark' ? 'rgba(22,22,26,0.92)' : 'rgba(255,255,255,0.94)',
            [borderKey]: hairline,
            [borderColorKey]: theme.glassBorder,
          } as any,
          style,
        ]}
      >
        {children}
      </View>
    );
  }

  return (
    <BlurView
      intensity={blurTokens[intensity]}
      tint={theme.scheme === 'dark' ? 'dark' : 'light'}
      {...rest}
      style={[
        {
          backgroundColor: theme.glass,
          [borderKey]: hairline,
          [borderColorKey]: theme.glassBorder,
        } as any,
        style,
      ]}
    >
      {children}
    </BlurView>
  );
}
