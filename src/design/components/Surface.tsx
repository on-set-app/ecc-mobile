import { View, type ViewProps } from 'react-native';

import { radius, space } from '../tokens';
import { useTheme } from '../theme';

// =============================================================================
// Surface — the two ON-SET card families.
// -----------------------------------------------------------------------------
//   elevated — theme.surface fill, radius 20–22, soft shadow, NO border.
//   outlined — theme.surface fill, 1px theme.border, radius 12–18, NO shadow.
//
// Legacy variant names are kept as aliases so screens keep compiling:
//   'glass' → elevated (the old Liquid Glass card look, now flat)
//   'solid' → outlined
// =============================================================================

type SurfaceVariant = 'elevated' | 'outlined' | 'glass' | 'solid';

interface Props extends ViewProps {
  padding?: keyof typeof space;
  /** Defaults per family: elevated → 'lg' (20), outlined → 'md' (16). */
  radiusKey?: keyof typeof radius;
  /** Outlined family only — elevated cards never carry a border. */
  bordered?: boolean;
  variant?: SurfaceVariant;
}

export function Surface({
  padding = 4,
  radiusKey,
  bordered = true,
  variant = 'glass',
  style,
  children,
  ...rest
}: Props) {
  const theme = useTheme();
  const family: 'elevated' | 'outlined' =
    variant === 'solid' || variant === 'outlined' ? 'outlined' : 'elevated';
  const r = radius[radiusKey ?? (family === 'elevated' ? 'lg' : 'md')];

  if (family === 'outlined') {
    return (
      <View
        {...rest}
        style={[
          {
            backgroundColor: theme.surface,
            borderRadius: r,
            padding: space[padding],
            borderWidth: bordered ? 1 : 0,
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
    <View
      {...rest}
      style={[
        {
          backgroundColor: theme.surface,
          borderRadius: r,
          padding: space[padding],
          shadowColor: theme.shadow.md,
          shadowOpacity: 1,
          shadowRadius: 12,
          shadowOffset: { width: 0, height: 4 },
          elevation: 3,
        },
        style,
      ]}
    >
      {children}
    </View>
  );
}
