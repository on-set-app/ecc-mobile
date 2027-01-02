import { useMemo, useState, type ReactNode } from 'react';
import { Animated, PanResponder, View, type StyleProp, type ViewStyle } from 'react-native';

import { MaterialSurface } from '@/components/ui/chrome-material';

import { SHEET_FLOAT_INSET } from '../../lib/keyboard-layout';
import { claimsSheetDrag, sheetDragDismisses, sheetDragOffset } from '../../lib/sheet-drag';
import type { SheetPanelPresence } from './sheet-presence';
import { radius, space } from '../tokens';
import { useTheme } from '../theme';

// =============================================================================
// SheetPanel — the sheet's own surface (DESIGN.md, Sheets): every sheet in the
// app is drawn on it, so they all look the same.
// -----------------------------------------------------------------------------
// It floats like the iOS 26 sheet: SHEET_FLOAT_INSET off the sides and the
// bottom edge (and off the top of the keyboard, which the sheet's
// KeyboardAvoider lifts it above), all four corners round (radius.sheet),
// the grabber on top. The surface is the `sheet` glass tone: the system's
// regular Liquid Glass on iOS 26+ under a near-opaque veil, since sheets
// carry forms and secondary text; the solid sheet fill with its shadow on
// Android, on web and with Reduce Transparency. Cards, chips and fields
// inside it stay plain and opaque; a glass-tone part inside it (a round
// button) draws only its veil (never glass on glass).
//
// Pull it down by its top strip (the grabber and the bar) and it follows the
// finger; let go far or fast enough and `onDragDismiss` runs (the sheet's
// Cancel), otherwise it settles back (src/lib/sheet-drag.ts). Leave
// `onDragDismiss` out while the sheet must not close (a request in flight).
//
// Its parent lays it at the bottom (justifyContent: 'flex-end'). Inner
// bottom padding comes from useSheetBottomPadding, which counts the float.
// =============================================================================

const GRABBER = { width: 36, height: 5 } as const;

interface SheetPanelProps {
  /** The sheet's size and place (height, maxHeight). */
  style?: StyleProp<ViewStyle>;
  /** Padding inside the surface (the bottom padding under the last row). */
  contentStyle?: StyleProp<ViewStyle>;
  /** Called when the sheet is pulled down and let go past the threshold. */
  onDragDismiss?: () => void;
  /** Its coming and going (useSheetPresence): the slide up, or the fade under Reduce Motion. */
  presence?: SheetPanelPresence;
  children: ReactNode;
}

export function SheetPanel({ style, contentStyle, onDragDismiss, presence, children }: SheetPanelProps) {
  const theme = useTheme();
  // The sheet's top edge in window coordinates, where touches are measured.
  const [top, setTop] = useState(0);
  const [offset] = useState(() => new Animated.Value(0));
  // The pull and the presentation's slide add up: a sheet let go mid-pull
  // leaves from where the finger left it.
  const presenceY = presence?.translateY ?? 0;
  const translateY = useMemo(
    () => (typeof presenceY === 'number' && presenceY === 0 ? offset : Animated.add(offset, presenceY)),
    [offset, presenceY],
  );

  const responder = useMemo(() => {
    const settle = () =>
      Animated.spring(offset, { toValue: 0, useNativeDriver: true, bounciness: 0, speed: 20 }).start();
    return PanResponder.create({
      onMoveShouldSetPanResponder: (_e, g) =>
        onDragDismiss !== undefined && claimsSheetDrag({ startY: g.y0 - top, dx: g.dx, dy: g.dy }),
      onPanResponderMove: (_e, g) => offset.setValue(sheetDragOffset(g.dy)),
      onPanResponderRelease: (_e, g) => {
        if (onDragDismiss && sheetDragDismisses(g.dy, g.vy)) onDragDismiss();
        // Back to rest either way: a dismissed sheet leaves with its Modal,
        // and one whose dismissal is refused stays where it belongs.
        settle();
      },
      onPanResponderTerminate: settle,
    });
  }, [offset, top, onDragDismiss]);

  return (
    <Animated.View
      onLayout={(e) => {
        const view = e.currentTarget;
        if (typeof view !== 'number') view.measureInWindow((_x: number, y: number) => setTop(y));
      }}
      {...responder.panHandlers}
      style={[
        {
          marginHorizontal: SHEET_FLOAT_INSET,
          marginBottom: SHEET_FLOAT_INSET,
          opacity: presence?.opacity ?? 1,
          transform: [{ translateY }],
        },
        style,
      ]}
    >
      <MaterialSurface
        tone="sheet"
        shadow="sheet"
        cornerRadius={radius.sheet}
        style={[{ flexGrow: 1, flexShrink: 1 }, contentStyle]}
      >
        <View style={{ alignItems: 'center', paddingTop: space[2] }}>
          <View
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
            style={{ ...GRABBER, borderRadius: radius.pill, backgroundColor: theme.borderControl }}
          />
        </View>
        {children}
      </MaterialSurface>
    </Animated.View>
  );
}
