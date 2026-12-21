import {
  GlassContainer,
  GlassView,
  isGlassEffectAPIAvailable,
  isLiquidGlassAvailable,
} from 'expo-glass-effect';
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
import { shadowFloat, size } from '@/src/design/tokens';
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
// radius). Labels on it never lean on the glass for contrast: ChromeSurface
// lays the `chromeVeil` floor between glass and label, so they read with
// glass clear, tinted or off (iOS 27; contrast-checked over black and white).
// Nested glass is grouped in a GlassContainer (`groupsGlass`).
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

type ChromeTone = (typeof ChromeTones)[keyof typeof ChromeTones];

/**
 * A floating chrome container in its material. Children sit on top.
 *
 * Glass: the GlassView (amber-tinted for the accent tone), then the
 * translucent `chromeVeil` / `chromeVeilAccent` floor, so the label holds AA
 * over any photo with glass set to clear (iOS 27). Pressed swaps the veil
 * for the opaque `pressedFill` / `accentPressed`: a cue that needs no motion,
 * so it survives Reduce Motion.
 *
 * `groupsGlass`: a container whose children draw glass of their own (the
 * floating action bar and its amber primary). On glass it is drawn as an
 * expo-glass-effect GlassContainer, so the inner glass composes with the
 * outer instead of stacking on it.
 *
 * Solid: `surface` (or `accent`), the `borderControl` outline (a full point
 * under Increase Contrast, a hairline otherwise) and the `shadowFloat` lift.
 */
export function ChromeSurface({
  kind,
  tone = ChromeTones.Neutral,
  pressed = false,
  groupsGlass = false,
  cornerRadius,
  style,
  onLayout,
  children,
}: {
  kind: FloatingChromeKind;
  tone?: ChromeTone;
  pressed?: boolean;
  groupsGlass?: boolean;
  cornerRadius: number;
  style?: StyleProp<ViewStyle>;
  /** For a capsule that sizes itself to its content (its radius follows its height). */
  onLayout?: (e: LayoutChangeEvent) => void;
  children?: ReactNode;
}) {
  const theme = useTheme();
  const increaseContrast = useIncreaseContrast();
  const shape: ViewStyle = { borderRadius: cornerRadius, borderCurve: 'continuous' };
  const accent = tone === ChromeTones.Accent;
  const neutralFill = pressed ? theme.pressedFill : theme.surface;
  const accentFill = pressed ? theme.accentPressed : theme.accent;

  if (kind === FloatingChromeKinds.Glass) {
    const veil = accent
      ? pressed
        ? theme.accentPressed
        : theme.chromeVeilAccent
      : pressed
        ? theme.pressedFill
        : theme.chromeVeil;
    const layers = (
      <>
        <ChromeGlass cornerRadius={cornerRadius} tintColor={accent ? theme.accent : undefined} />
        <View
          pointerEvents="none"
          style={[StyleSheet.absoluteFill, shape, { backgroundColor: veil }]}
        />
        {children}
      </>
    );
    return groupsGlass ? (
      <GlassContainer style={[shape, style]} onLayout={onLayout}>
        {layers}
      </GlassContainer>
    ) : (
      <View style={[shape, style]} onLayout={onLayout}>
        {layers}
      </View>
    );
  }

  // Solid twin. `surface`, not `bg`: the control floats on the canvas and has
  // to read as a separate object; the `borderControl` outline (3:1 on every
  // ground) keeps it from vanishing into white cards, as on the tab bar. The
  // amber fill needs no outline: its ink label identifies it.
  const outline = increaseContrast ? size.outlineStrong : StyleSheet.hairlineWidth;
  return (
    <View
      onLayout={onLayout}
      style={[
        shape,
        {
          backgroundColor: accent ? accentFill : neutralFill,
          borderWidth: accent ? 0 : outline,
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
