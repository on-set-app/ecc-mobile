import type { ReactNode } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';

import { space } from '../tokens';
import { Text } from './Text';

// =============================================================================
// Section — a titled group on a screen (DESIGN.md, Shared parts): the
// section head (title2) leading, an optional text button trailing ("See
// all"), then the content 12 below. Sections sit 12 apart on the page.
// =============================================================================

export interface SectionProps {
  title: string;
  /** A trailing text action (a ghost Button). */
  action?: ReactNode;
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
}

export function Section({ title, action, style, children }: SectionProps) {
  return (
    <View style={[{ gap: space[3], marginTop: space[2] }, style]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space[3] }}>
        <Text variant="title2" accessibilityRole="header" style={{ flexShrink: 1 }}>
          {title}
        </Text>
        {action}
      </View>
      {children}
    </View>
  );
}
