import type { ReactNode } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { Surface, Text } from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { space } from '@/src/design/tokens';
import { factsRowStacks, type FactCell } from '@/src/lib/detail-layout';

// =============================================================================
// The solid pieces of a detail screen (RoleDetail board): the white section
// card that leads the page, its facts row, and the titled sections below.
// Everything here is content, so it is solid: `surface` on the `bg` canvas,
// the card radius, hairlines. Glass stays on the floating chrome.
// =============================================================================

/** The page's white section card (Surface, padded, children stacked). */
export function SectionCard({ children, gap = 3 }: { children: ReactNode; gap?: keyof typeof space }) {
  return (
    <Surface padding={4} style={{ gap: space[gap] }}>
      {children}
    </Surface>
  );
}

/** A titled section under the lead card: "About the role", "Who they want". */
export function DetailSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={{ gap: space[2] }}>
      <Text variant="title3" accessibilityRole="header" style={{ paddingHorizontal: space[1] }}>
        {title}
      </Text>
      {children}
    </View>
  );
}

/**
 * Up to three facts side by side, value over caption, under a hairline.
 * They wrap rather than truncate, and from the accessibility text sizes
 * (factsRowStacks) they stack one under another at full width.
 */
export function FactsRow({ cells }: { cells: readonly FactCell[] }) {
  const theme = useTheme();
  const { fontScale } = useWindowDimensions();
  const stacked = factsRowStacks(fontScale);
  if (cells.length === 0) return null;
  return (
    <View
      style={{
        flexDirection: stacked ? 'column' : 'row',
        flexWrap: stacked ? 'nowrap' : 'wrap',
        rowGap: space[3],
        columnGap: space[3],
        paddingTop: space[3],
        borderTopWidth: StyleSheet.hairlineWidth,
        borderTopColor: theme.border,
      }}
    >
      {cells.map((cell) => {
        const caption = cell.caption ?? cell.label;
        return (
          <View
            key={cell.key}
            accessible
            accessibilityLabel={[cell.label, cell.value, caption === cell.label ? null : caption]
              .filter(Boolean)
              .join(', ')}
            style={stacked ? { gap: 2 } : { flexGrow: 1, flexBasis: 0, minWidth: space[16] + space[6], gap: 2 }}
          >
            <Text variant="headline" tabular uiDirection>
              {cell.value}
            </Text>
            <Text variant="footnote" tone="secondary" uiDirection>
              {caption}
            </Text>
          </View>
        );
      })}
    </View>
  );
}
