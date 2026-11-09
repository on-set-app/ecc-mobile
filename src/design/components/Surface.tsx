import { StyleSheet, View, type ViewProps } from 'react-native';

import { radius, space } from '../tokens';
import { useTheme } from '../theme';

// =============================================================================
// Surface — the ON-SET 2 card.
// -----------------------------------------------------------------------------
// Cards are flat: a white surface on the paper canvas (charcoal on booth black
// in dark mode), radius 16, no shadow and no border. Hierarchy comes from the
// type ramp and grouping, not from boxes (DESIGN.md). Use a card only for
// something tapped as a whole (a role, a project, a person) or a group of
// rows; never to frame helper text.
//
//   elevated — the card. (v1 name; it no longer casts a shadow.)
//   outlined — same card. Pass `bordered` for the transparent, hairline-
//              outlined variant (an empty slot, a placeholder).
// =============================================================================

type SurfaceVariant = 'elevated' | 'outlined';

interface Props extends ViewProps {
  padding?: keyof typeof space;
  /** Defaults to `lg` (16). Media inside a card uses `md` (12). */
  radiusKey?: keyof typeof radius;
  /** Transparent fill with a hairline outline instead of the white card. */
  bordered?: boolean;
  variant?: SurfaceVariant;
}

export function Surface({
  padding = 4,
  radiusKey,
  bordered = false,
  variant: _variant = 'elevated',
  style,
  children,
  ...rest
}: Props) {
  const theme = useTheme();
  return (
    <View
      {...rest}
      style={[
        {
          backgroundColor: bordered ? 'transparent' : theme.surface,
          borderRadius: radius[radiusKey ?? 'lg'],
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
