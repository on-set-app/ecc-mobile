import { StyleSheet, View, type ViewProps } from 'react-native';

import { radius, space } from '../tokens';
import { useTheme } from '../theme';
import { GlassSurface } from './Glass';

interface Props extends ViewProps {
  padding?: keyof typeof space;
  radiusKey?: keyof typeof radius;
  bordered?: boolean;
  variant?: 'glass' | 'solid';
}

export function Surface({
  padding = 4,
  radiusKey = 'md',
  bordered = true,
  variant = 'glass',
  style,
  children,
  ...rest
}: Props) {
  const theme = useTheme();

  if (variant === 'solid') {
    return (
      <View
        {...rest}
        style={[
          {
            backgroundColor: theme.surface,
            borderRadius: radius[radiusKey],
            padding: space[padding],
            borderWidth: bordered ? StyleSheet.hairlineWidth : 0,
            borderColor: theme.border,
          },
          style,
        ]}
      >
        {children}
      </View>
    );
  }

  return (
    <GlassSurface
      radiusKey={radiusKey}
      intensity="md"
      tintStrength="medium"
      bordered={bordered}
      sheen
      padding={padding}
      style={style}
      {...rest}
    >
      {children}
    </GlassSurface>
  );
}
