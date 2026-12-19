import { GlassView, isGlassEffectAPIAvailable, isLiquidGlassAvailable } from 'expo-glass-effect';
import type { ReactNode } from 'react';
import {
  Platform,
  StyleSheet,
  View,
  type LayoutChangeEvent,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

import { useIncreaseContrast } from '@/hooks/use-increase-contrast';
import { useReduceTransparency } from '@/hooks/use-reduce-transparency';
import { useTheme } from '@/src/design/theme';
import { shadowFloat } from '@/src/design/tokens';
import {
  floatingChromeKind,
  FloatingChromeKinds,
  type FloatingChromeKind,
  type FloatingChromeSettings,
} from '@/src/lib/floating-chrome';

// =============================================================================
// Chrome material — the one place the app draws Liquid Glass.
//   iOS 26+, transparency allowed   Liquid Glass (expo-glass-effect)
//   everything else                 the solid twin: `surface` (or `accent`
//                                   for the amber primary), the
//                                   `borderControl` hairline and the
//                                   `shadowFloat` lift
// The decision is src/lib/floating-chrome.ts (tested); this reads the live
// settings and draws it. Used only by floating chrome: the tab bar
// background and the chrome kit (RoundButton, FloatingActionBar,
// OverlayChip / OverlayPill). src/design/glass-usage.test.ts holds the list.
//
// Glass is never clipped (it draws its edge highlight from its own corner
// radius) and gets no tint of ours for neutral chrome, the same as the tab
// bar: labels on it use the text tokens, so it reads with glass clear,
// tinted or off.
// =============================================================================

let glassAvailable: boolean | undefined;

/**
 * Both checks: the app is running the Liquid Glass design, and UIGlassEffect
 * exists (some iOS 26 betas lack it and crash). A binary without the native
 * module answers false instead of throwing.
 */
function canRenderGlass(): boolean {
  if (glassAvailable === undefined) {
    try {
      glassAvailable = isLiquidGlassAvailable() && isGlassEffectAPIAvailable();
    } catch {
      glassAvailable = false;
    }
  }
  return glassAvailable;
}

/** The live inputs of every floating-chrome material decision. */
export function useFloatingChromeSettings(): FloatingChromeSettings {
  const reduceTransparency = useReduceTransparency();
  const increaseContrast = useIncreaseContrast();
  return {
    platform: Platform.OS,
    glassAvailable: Platform.OS === 'ios' && canRenderGlass(),
    reduceTransparency,
    increaseContrast,
  };
}

/** Glass or solid for a floating control, live. */
export function useFloatingChromeKind(): FloatingChromeKind {
  return floatingChromeKind(useFloatingChromeSettings());
}

/** Liquid Glass filling its parent, in the parent's shape. Draws nothing else. */
export function ChromeGlass({
  cornerRadius,
  tintColor,
}: {
  cornerRadius: number;
  /** Only the amber primary is tinted (glassProminent-style). */
  tintColor?: string;
}) {
  const theme = useTheme();
  // colorScheme follows the app's own theme preference, not only the OS.
  return (
    <GlassView
      pointerEvents="none"
      style={[StyleSheet.absoluteFill, { borderRadius: cornerRadius, borderCurve: 'continuous' }]}
      glassEffectStyle="regular"
      colorScheme={theme.scheme}
      tintColor={tintColor}
    />
  );
}

export const ChromeTones = {
  /** Round buttons, the bar, overlay chips: `surface` when solid. */
  Neutral: 'neutral',
  /** The floating bar's primary: amber-tinted glass, or solid `accent`. */
  Accent: 'accent',
} as const;

export type ChromeTone = (typeof ChromeTones)[keyof typeof ChromeTones];

/**
 * A floating chrome container in its material. Children sit on top. Pass the
 * pressed state for the solid fill's pressed colour; glass presses by scale
 * only (the caller's), except the amber tint, which deepens like the fill.
 */
export function ChromeSurface({
  kind,
  tone = ChromeTones.Neutral,
  pressed = false,
  cornerRadius,
  style,
  onLayout,
  children,
}: {
  kind: FloatingChromeKind;
  tone?: ChromeTone;
  pressed?: boolean;
  cornerRadius: number;
  style?: StyleProp<ViewStyle>;
  /** For a capsule that sizes itself to its content (its radius follows its height). */
  onLayout?: (e: LayoutChangeEvent) => void;
  children?: ReactNode;
}) {
  const theme = useTheme();
  const shape: ViewStyle = { borderRadius: cornerRadius, borderCurve: 'continuous' };
  const accent = tone === ChromeTones.Accent;

  if (kind === FloatingChromeKinds.Glass) {
    return (
      <View style={[shape, style]} onLayout={onLayout}>
        <ChromeGlass
          cornerRadius={cornerRadius}
          tintColor={accent ? (pressed ? theme.accentPressed : theme.accent) : undefined}
        />
        {children}
      </View>
    );
  }

  // Solid twin. `surface`, not `bg`: the control floats on the canvas and has
  // to read as a separate object; the `borderControl` hairline (3:1 on every
  // ground) keeps it from vanishing into white cards, as on the tab bar. The
  // amber fill needs no outline: its ink label identifies it.
  const neutralFill = pressed ? theme.pressedFill : theme.surface;
  const accentFill = pressed ? theme.accentPressed : theme.accent;
  return (
    <View
      onLayout={onLayout}
      style={[
        shape,
        {
          backgroundColor: accent ? accentFill : neutralFill,
          borderWidth: accent ? 0 : StyleSheet.hairlineWidth,
          borderColor: theme.borderControl,
          shadowColor: theme.shadow.md,
          shadowOpacity: 1,
          shadowRadius: shadowFloat.radius,
          shadowOffset: shadowFloat.offset,
          elevation: shadowFloat.elevation,
        },
        style,
      ]}
    >
      {children}
    </View>
  );
}
