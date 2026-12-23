import type { ReactNode } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';

import { MaterialSurface } from '@/components/ui/chrome-material';

import { radius, space } from '../tokens';
import { useTheme } from '../theme';

// =============================================================================
// SheetPanel — the sheet's own surface (DESIGN.md, Shared parts): the `sheet`
// glass tone rising from the bottom edge (the system's regular Liquid Glass
// on iOS 26+ under a near-opaque veil, since sheets carry forms and
// secondary text), top corners 30, the grabber, and the sheet shadow on its
// solid twin. FormSheet and the confirm sheet draw on it. Cards, chips and
// fields inside it stay plain and opaque; a glass-tone part inside it (a
// round button) draws only its veil (never glass on glass).
// =============================================================================

const GRABBER = { width: 38, height: 4 } as const;

export function SheetPanel({ style, children }: { style?: StyleProp<ViewStyle>; children: ReactNode }) {
  const theme = useTheme();
  return (
    <MaterialSurface tone="sheet" corners="top" shadow="sheet" cornerRadius={radius.xl} style={style}>
      <View style={{ alignItems: 'center', paddingTop: space[3] }}>
        <View
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={{ ...GRABBER, borderRadius: radius.pill, backgroundColor: theme.borderControl }}
        />
      </View>
      {children}
    </MaterialSurface>
  );
}
