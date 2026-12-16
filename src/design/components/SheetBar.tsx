import { useState, type ReactNode } from 'react';
import { View, type LayoutChangeEvent } from 'react-native';

import { SHEET_BAR_GAP, SHEET_BAR_PADDING, sheetBarLayout } from '../sheet-action';
import { MIN_TOUCH_TARGET, space } from '../tokens';

// =============================================================================
// SheetBar — the row a sheet draws for its bar: the leading action (Cancel),
// the title centred, the trailing verb (round 4, E4).
// -----------------------------------------------------------------------------
// Both sides take the width of the wider one, so the title stays centred.
// The title always keeps about a third of the bar (sheetBarLayout); past
// that the sides are capped and their labels shrink or truncate first.
// Used by FormSheet and SheetHeader.
// =============================================================================

interface Props {
  leading?: ReactNode;
  title: ReactNode;
  trailing?: ReactNode;
}

export function SheetBar({ leading, title, trailing }: Props) {
  const [barWidth, setBarWidth] = useState(0);
  const [leadingWidth, setLeadingWidth] = useState(0);
  const [trailingWidth, setTrailingWidth] = useState(0);
  const { side, cap } = sheetBarLayout(barWidth, leadingWidth, trailingWidth);
  const measure = (set: (w: number) => void) => (e: LayoutChangeEvent) => set(e.nativeEvent.layout.width);
  // The inner views are bounded only by the cap, never by `side`, so they
  // report their content's own width and the measure cannot feed back.
  const sideStyle = { minWidth: side, maxWidth: cap, flexShrink: 0 } as const;
  return (
    <View
      onLayout={measure(setBarWidth)}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        minHeight: MIN_TOUCH_TARGET + space[1],
        paddingHorizontal: SHEET_BAR_PADDING,
        gap: SHEET_BAR_GAP,
      }}
    >
      <View style={[sideStyle, { alignItems: 'flex-start' }]}>
        <View onLayout={measure(setLeadingWidth)} style={{ maxWidth: '100%' }}>
          {leading}
        </View>
      </View>
      <View style={{ flex: 1, alignItems: 'center' }}>{title}</View>
      <View style={[sideStyle, { alignItems: 'flex-end' }]}>
        <View onLayout={measure(setTrailingWidth)} style={{ maxWidth: '100%' }}>
          {trailing}
        </View>
      </View>
    </View>
  );
}
