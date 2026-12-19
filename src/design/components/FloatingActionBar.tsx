import { useIsFocused } from 'expo-router';
import { useEffect, useMemo, type ReactNode } from 'react';
import { ActivityIndicator, Pressable, View, useWindowDimensions } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ChromeSurface, ChromeTones, useFloatingChromeKind } from '@/components/ui/chrome-material';
import {
  FLOATING_ACTION_BAR_MAX_SECONDARY,
  floatingActionBarFrame,
  floatingActionBarInset,
  floatingActionPrimaryLayout,
  PRIMARY_PADDING_HORIZONTAL,
  type FloatingActionBarFrame,
  type FloatingActionPrimaryLayout,
} from '../../lib/floating-chrome';
import { motion, space } from '../tokens';
import { useTheme } from '../theme';
import { useTabBarInset } from '../use-tab-bar-inset';
import type { ChromeIconState } from './RoundButton';
import { useKeyboardVisible } from './KeyboardAvoider';
import { Text } from './Text';
import { useToastBottomBar } from './ToastProvider';

// =============================================================================
// FloatingActionBar — the pill that floats at the bottom of a detail screen
// with its one committing action (ProducerHero, RoleDetail boards): up to two
// round secondaries (Save, Share) and the amber primary (Invite to project,
// Apply for this role).
//
// Material (DESIGN.md, Materials): the capsule is floating chrome, so Liquid
// Glass on iOS 26+ and the solid `surface` twin with the float shadow
// elsewhere. The primary is amber-tinted glass on glass-capable iOS, solid
// amber otherwise; the capsule groups it with its own glass in one
// GlassContainer (`groupsGlass`) so the two compose rather than stack. The
// round secondaries are NOT glass (no glass on glass): a solid `chip` fill
// in both materials, `pressedFill` while pressed.
//
// Place it as the last child of the screen's root view (it positions itself,
// absolutely, above the home indicator, or above the tab bar on a tab
// screen), and pad the scroll content with useFloatingActionBarInset() so
// nothing ends under it. It reports its height to the toast host while its
// screen is focused, like BottomBar, so a toast never covers the primary.
// While the keyboard is up it steps aside instead of riding on it.
// =============================================================================

export interface FloatingActionIconState extends ChromeIconState {
  /** The toggle's state, for a filled versus outline glyph (bookmark). */
  readonly selected: boolean;
}

export interface FloatingActionSecondary {
  /** Stable React key. */
  key: string;
  /** What the button does, spoken by screen readers. Required: it has no text. */
  accessibilityLabel: string;
  icon: (state: FloatingActionIconState) => ReactNode;
  onPress: () => void;
  /**
   * Set for a toggle (Save): announced as selected / not selected. Ink does
   * the selecting, so pass a filled glyph for `selected`; the fill stays.
   */
  selected?: boolean;
  disabled?: boolean;
}

export interface FloatingActionPrimary {
  label: string;
  onPress: () => void;
  loading?: boolean;
  disabled?: boolean;
  /**
   * The action is already taken ("Applied", "Invited"): a neutral, inert
   * label in place of the amber button.
   */
  done?: boolean;
  /** Trailing glyph after the label (Invite to project's send arrow). */
  icon?: (state: ChromeIconState) => ReactNode;
  accessibilityHint?: string;
  /**
   * What a screen reader says instead of the visible label, e.g. a done
   * state that explains why ("Applied. This talent already applied to…").
   */
  accessibilityLabel?: string;
}

export interface FloatingActionBarProps {
  primary: FloatingActionPrimary;
  /**
   * At most two (FLOATING_ACTION_BAR_MAX_SECONDARY), in reading order before
   * the primary. Filter freely (e.g. drop Share with no link); extras are
   * dropped with a warning in development.
   */
  secondary?: readonly FloatingActionSecondary[];
}

const PRESSED_SCALE = 0.97;

/** The frame the bar is drawn in on this screen (tab bar and safe area included). */
function useFloatingActionBarFrame(): FloatingActionBarFrame {
  const { overlap: tabBarOverlap } = useTabBarInset();
  const { bottom: safeAreaBottom, left: safeAreaLeft, right: safeAreaRight } = useSafeAreaInsets();
  const { width: windowWidth } = useWindowDimensions();
  return useMemo(
    () =>
      floatingActionBarFrame({
        windowWidth,
        safeAreaBottom,
        safeAreaLeft,
        safeAreaRight,
        tabBarOverlap,
      }),
    [windowWidth, safeAreaBottom, safeAreaLeft, safeAreaRight, tabBarOverlap],
  );
}

export interface FloatingActionBarInsetProps {
  /** Add to the scroll content's bottom padding (replaces the usual end padding). */
  readonly contentPadding: number;
  /** Pass straight to the ScrollView / FlatList. */
  readonly scrollIndicatorInsets: { bottom: number };
}

/**
 * Room a screen leaves for its FloatingActionBar:
 *
 *   const barInset = useFloatingActionBarInset();
 *   <ScrollView
 *     contentContainerStyle={{ paddingBottom: barInset.contentPadding }}
 *     scrollIndicatorInsets={barInset.scrollIndicatorInsets}
 *   />
 */
export function useFloatingActionBarInset(): FloatingActionBarInsetProps {
  const frame = useFloatingActionBarFrame();
  const { bottom: safeAreaBottom } = useSafeAreaInsets();
  return useMemo(() => {
    const inset = floatingActionBarInset({ frame, safeAreaBottom });
    return {
      contentPadding: inset.contentPadding,
      scrollIndicatorInsets: { bottom: inset.scrollIndicatorBottom },
    };
  }, [frame, safeAreaBottom]);
}

const NO_SECONDARY: readonly FloatingActionSecondary[] = [];

export function FloatingActionBar({ primary, secondary = NO_SECONDARY }: FloatingActionBarProps) {
  const kind = useFloatingChromeKind();
  const frame = useFloatingActionBarFrame();
  const { width: windowWidth } = useWindowDimensions();
  const reportHeight = useToastBottomBar();
  const focused = useIsFocused();
  // The bar does not ride the keyboard: it steps aside while the keyboard is
  // up (and stops holding the toast above it), then comes back.
  const keyboardUp = useKeyboardVisible();
  const shown = !keyboardUp;
  const barTop = frame.bottom + frame.height;

  if (__DEV__ && secondary.length > FLOATING_ACTION_BAR_MAX_SECONDARY) {
    console.warn(
      `FloatingActionBar holds at most ${FLOATING_ACTION_BAR_MAX_SECONDARY} secondary buttons; got ${secondary.length}.`,
    );
  }
  const items = secondary.slice(0, FLOATING_ACTION_BAR_MAX_SECONDARY);
  const layout = floatingActionPrimaryLayout({
    frame,
    windowWidth,
    secondaryCount: items.length,
    hasIcon: Boolean(primary.icon),
  });

  useEffect(() => {
    reportHeight(focused && shown ? barTop : null);
    return () => reportHeight(null);
  }, [focused, shown, barTop, reportHeight]);

  if (!shown) return null;

  return (
    <ChromeSurface
      kind={kind}
      groupsGlass
      cornerRadius={frame.cornerRadius}
      style={{
        position: 'absolute',
        start: frame.sideInset,
        end: frame.sideInset,
        bottom: frame.bottom,
        height: frame.height,
        paddingHorizontal: frame.padding,
        flexDirection: 'row',
        alignItems: 'center',
        gap: frame.padding,
      }}
    >
      {items.map((item) => (
        <SecondaryButton key={item.key} item={item} size={frame.itemSize} />
      ))}
      <PrimaryButton primary={primary} size={frame.itemSize} layout={layout} />
    </ChromeSurface>
  );
}

function usePressScale() {
  const reduceMotion = useReducedMotion();
  const pressed = useSharedValue(0);
  const style = useAnimatedStyle(() => ({
    transform: [{ scale: reduceMotion ? 1 : 1 - pressed.value * (1 - PRESSED_SCALE) }],
  }));
  return {
    style,
    onPressIn: () => {
      pressed.value = withTiming(1, { duration: motion.duration.instant });
    },
    onPressOut: () => {
      pressed.value = withTiming(0, { duration: motion.duration.fast });
    },
  };
}

function SecondaryButton({ item, size }: { item: FloatingActionSecondary; size: number }) {
  const theme = useTheme();
  const press = usePressScale();
  const inactive = Boolean(item.disabled);
  const selected = Boolean(item.selected);
  const iconState: FloatingActionIconState = {
    color: inactive ? theme.text.tertiary : theme.text.primary,
    selected,
  };
  return (
    <Animated.View style={press.style}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={item.accessibilityLabel}
        accessibilityState={{
          disabled: inactive,
          ...(item.selected === undefined ? null : { selected }),
        }}
        disabled={inactive}
        onPress={item.onPress}
        onPressIn={press.onPressIn}
        onPressOut={press.onPressOut}
        // Solid fill, never glass: it sits on the bar's own glass.
        style={({ pressed }) => ({
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: pressed ? theme.pressedFill : theme.chip,
          alignItems: 'center',
          justifyContent: 'center',
        })}
      >
        {item.icon(iconState)}
      </Pressable>
    </Animated.View>
  );
}

function PrimaryButton({
  primary,
  size,
  layout,
}: {
  primary: FloatingActionPrimary;
  size: number;
  layout: FloatingActionPrimaryLayout;
}) {
  const theme = useTheme();
  const kind = useFloatingChromeKind();
  const press = usePressScale();
  const { label, onPress, loading = false, disabled = false, done = false, icon } = primary;
  const a11yLabel = primary.accessibilityLabel ?? label;
  const pill = {
    height: size,
    borderRadius: size / 2,
    paddingHorizontal: PRIMARY_PADDING_HORIZONTAL,
    gap: space[2],
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
  } as const;

  // Done and disabled are state swaps onto the solid chip fill (Button's
  // rule), never an opacity fade and never amber.
  if (done || disabled) {
    return (
      <View
        accessible
        accessibilityRole="button"
        accessibilityLabel={a11yLabel}
        accessibilityState={{ disabled: true }}
        style={[pill, { flex: 1, backgroundColor: theme.chip }]}
      >
        <PrimaryLabel
          label={label}
          layout={layout}
          color={done ? theme.text.secondary : theme.text.tertiary}
        />
      </View>
    );
  }

  const ink = theme.accentContrast;
  return (
    <Animated.View style={[press.style, { flex: 1 }]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={a11yLabel}
        accessibilityHint={primary.accessibilityHint}
        accessibilityState={{ disabled: loading, busy: loading }}
        disabled={loading}
        onPress={onPress}
        onPressIn={press.onPressIn}
        onPressOut={press.onPressOut}
      >
        {({ pressed }) => (
          <ChromeSurface
            kind={kind}
            tone={ChromeTones.Accent}
            pressed={pressed}
            cornerRadius={size / 2}
            style={pill}
          >
            {loading ? (
              <ActivityIndicator size="small" color={ink} />
            ) : (
              <>
                <PrimaryLabel label={label} layout={layout} color={ink} />
                {icon && layout.showIcon ? icon({ color: ink }) : null}
              </>
            )}
          </ChromeSurface>
        )}
      </Pressable>
    </Animated.View>
  );
}

function PrimaryLabel({
  label,
  layout,
  color,
}: {
  label: string;
  layout: FloatingActionPrimaryLayout;
  color: string;
}) {
  // Wraps to two lines before it shrinks; Dynamic Type grows it only as far
  // as two lines still fit the pill (floatingActionPrimaryLayout, tested).
  return (
    <Text
      variant="headline"
      compact
      numberOfLines={layout.maxLines}
      maxFontSizeMultiplier={layout.maxFontScale}
      adjustsFontSizeToFit
      minimumFontScale={0.85}
      style={{ flexShrink: 1, maxWidth: layout.labelWidth, textAlign: 'center', color }}
    >
      {label}
    </Text>
  );
}
