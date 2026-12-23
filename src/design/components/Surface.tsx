import { StyleSheet, View, type ViewProps } from 'react-native';

import { MaterialSurface } from '@/components/ui/chrome-material';

import { radius, space } from '../tokens';
import { useTheme } from '../theme';

// =============================================================================
// Surface — the card (DESIGN.md, Shared parts): the plain `card` tone,
// opaque in every material (cards are content, never glass), radius 23, a
// faint lift and its own white edge on the canvas. Use a card for something tapped
// as a whole (a role, a project, a person) or for a group of rows.
//
//   bordered — a transparent, hairline-outlined slot (an empty slot, a
//              placeholder).
// =============================================================================

interface Props extends ViewProps {
  padding?: keyof typeof space;
  /** Defaults to `lg` (23, the card). */
  radiusKey?: keyof typeof radius;
  /**
   * A corner radius of the screen's own (the chat's project bar, 17). Pass
   * it here, never as `borderRadius` in `style`: the card's fill and rim are
   * drawn from this radius, and a different one in `style` leaves the canvas
   * showing in the corners.
   */
  cornerRadius?: number;
  /** Transparent fill with a hairline outline instead of the card. */
  bordered?: boolean;
  /** Pressed: the pressed fill (a card tapped as a whole, inside a Pressable). */
  pressed?: boolean;
}

export function Surface({
  padding = 4,
  radiusKey,
  cornerRadius,
  bordered = false,
  pressed = false,
  style,
  children,
  ...rest
}: Props) {
  const theme = useTheme();
  const corner = cornerRadius ?? radius[radiusKey ?? 'lg'];
  if (bordered) {
    return (
      <View
        {...rest}
        style={[
          {
            borderRadius: corner,
            padding: space[padding],
            borderWidth: StyleSheet.hairlineWidth,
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
    <MaterialSurface
      {...rest}
      tone="card"
      shadow="card"
      pressed={pressed}
      cornerRadius={corner}
      style={[{ padding: space[padding] }, style]}
    >
      {children}
    </MaterialSurface>
  );
}
