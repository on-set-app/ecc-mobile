import type { ReactNode } from 'react';
import { Pressable } from 'react-native';

import { useTheme } from '@/src/design/theme';
import { MIN_TOUCH_TARGET, radius } from '@/src/design/tokens';

// =============================================================================
// BarGlyphButton — a glyph-only bar item ("+" on the Projects title row, "…"
// in a project's navigation bar). DESIGN.md: bar actions are plain text or a
// glyph in ink, never a filled button. The hit box is the full 48 pt, padded
// on the Pressable itself (react-native-web ignores hitSlop).
// =============================================================================

interface Props {
  accessibilityLabel: string;
  /** Leave out inside an ActionMenu: the menu answers the tap. */
  onPress?: () => void;
  children: ReactNode;
  disabled?: boolean;
}

export function BarGlyphButton({ accessibilityLabel, onPress, children, disabled = false }: Props) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled }}
      style={({ pressed }) => ({
        width: MIN_TOUCH_TARGET,
        height: MIN_TOUCH_TARGET,
        borderRadius: radius.pill,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: pressed ? theme.pressedFill : 'transparent',
      })}
    >
      {children}
    </Pressable>
  );
}
