import type { ReactNode } from 'react';
import { View } from 'react-native';

import { Text } from '@/src/design/components';
import { space } from '@/src/design/tokens';

/**
 * A titled block beside inset grouped lists (a producer's Productions): the
 * same header as ListGroup (footnote, secondary, 16 inset), so sibling
 * sections never mix header styles (HIG audit #7).
 */
export function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={{ gap: space[2] }}>
      <Text
        variant="footnote"
        tone="secondary"
        accessibilityRole="header"
        style={{ paddingHorizontal: space[4] }}
      >
        {title}
      </Text>
      {children}
    </View>
  );
}
