import { StyleSheet, View, type ViewProps } from 'react-native';

import { MaterialSurface } from '@/components/ui/chrome-material';

import { radius, space } from '../tokens';
import { useTheme } from '../theme';

// =============================================================================
// Surface — the card (DESIGN.md, Shared parts): the `card` glass tone,
// radius 23, a faint lift on its solid twin. Use a card for something tapped
// as a whole (a role, a project, a person) or for a group of rows.
//
//   bordered — a transparent, hairline-outlined slot (an empty slot, a
//              placeholder). Not glass.
// =============================================================================

interface Props extends ViewProps {
  padding?: keyof typeof space;
  /** Defaults to `lg` (23, the card). */
  radiusKey?: keyof typeof radius;
  /** Transparent fill with a hairline outline instead of the card. */
  bordered?: boolean;
}

export function Surface({ padding = 4, radiusKey, bordered = false, style, children, ...rest }: Props) {
  const theme = useTheme();
  const corner = radius[radiusKey ?? 'lg'];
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
    <MaterialSurface {...rest} tone="card" shadow="card" cornerRadius={corner} style={[{ padding: space[padding] }, style]}>
      {children}
    </MaterialSurface>
  );
}
