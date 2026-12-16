import { useState, type ReactNode } from 'react';
import { View, type LayoutChangeEvent } from 'react-native';

import { SHEET_BAR_SIDE_MAX, sheetBarSideWidth } from '../sheet-action';
import { MIN_TOUCH_TARGET, space } from '../tokens';

// =============================================================================
// SheetBar — the row a sheet draws for its bar: the leading action (Cancel),
// the title centred, the trailing verb (round 4, E4).
// -----------------------------------------------------------------------------
// Both sides take the width of the wider one, so the title stays centred,
// and the title is what shrinks when space runs out (iOS bars do the same):
// the verb's pill is never truncated to fit a long title. Used by FormSheet
// and SheetHeader.
// =============================================================================

interface Props {
  leading?: ReactNode;
  title: ReactNode;
  trailing?: ReactNode;
}

export function SheetBar({ leading, title, trailing }: Props) {
  const [leadingWidth, setLeadingWidth] = useState(0);
  const [trailingWidth, setTrailingWidth] = useState(0);
  const side = sheetBarSideWidth(leadingWidth, trailingWidth);
  const measure = (set: (w: number) => void) => (e: LayoutChangeEvent) => set(e.nativeEvent.layout.width);
  const sideStyle = { minWidth: side, maxWidth: SHEET_BAR_SIDE_MAX, flexShrink: 0 } as const;
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        minHeight: MIN_TOUCH_TARGET + space[1],
        paddingHorizontal: space[4],
        gap: space[2],
      }}
    >
      <View style={[sideStyle, { alignItems: 'flex-start' }]}>
        <View onLayout={measure(setLeadingWidth)}>{leading}</View>
      </View>
      <View style={{ flex: 1, alignItems: 'center' }}>{title}</View>
      <View style={[sideStyle, { alignItems: 'flex-end' }]}>
        <View onLayout={measure(setTrailingWidth)}>{trailing}</View>
      </View>
    </View>
  );
}
