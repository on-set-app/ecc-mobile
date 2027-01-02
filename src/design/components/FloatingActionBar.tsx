import { LinearGradient } from 'expo-linear-gradient';
import { useIsFocused } from 'expo-router';
import { useEffect, useMemo, type ReactNode } from 'react';
import { ActivityIndicator, Platform, Pressable, View, useWindowDimensions, type ViewStyle } from 'react-native';
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  AccentSurface,
  GlassGroup,
  MaterialSurface,
  useMaterialSettings,
  useSystemPressResponse,
} from '@/components/ui/chrome-material';
import { NativeScrollEdgeElementsView } from '../../../modules/scroll-edge';
import {
  FLOATING_ACTION_BAR_MAX_SECONDARY,
  floatingActionBarFade,
  floatingActionBarFrame,
  floatingActionBarInset,
  floatingActionPrimaryLayout,
  floatingActionSecondaryOnlyWidth,
  floatingEdgeTreatment,
  FloatingEdgeTreatments,
  floatingFadeColors,
  PRIMARY_PADDING_HORIZONTAL,
  type FloatingActionBarFrame,
  type FloatingActionPrimaryLayout,
} from '../../lib/floating-chrome';
import { space } from '../tokens';
import { useTheme } from '../theme';
import { ConfirmAnchor } from './ConfirmSheetProvider';
import type { ChromeIconState } from './RoundButton';
import { useKeyboardVisible } from './KeyboardAvoider';
import { usePressFeedback } from './Ripple';
import { Text } from './Text';
import { useToastBottomBar } from './ToastProvider';

// =============================================================================
// FloatingActionBar — the floating dock at the bottom of the talent profile,
// the applicant screen and the project board in select mode (DESIGN.md,
// Navigation): up to two round secondaries (Save, Share; Message, Reject;
// Compare, Not this time) and the amber primary (Invite to project,
// Shortlist). With no primary it is a compact row of the
// secondaries only, against the trailing edge.
//
// Geometry (src/lib/floating-chrome.ts): the row lines up with the page,
// 16 from each side; the buttons are 54 high (the round ones 54 across),
// 10 apart, with nothing around them.
//
// Material (DESIGN.md, Materials): no bar behind the buttons. Each is its
// own piece of glass, set in one glass group so they part and join as the
// primary changes: the round secondaries in the `roundButton` tone and the
// primary in gold-tinted glass (AccentSurface), each with the system's touch
// response. Where glass is not drawn each piece is its solid twin with its
// own shadow, pressing to the pressed fill with a ripple when motion is
// allowed.
//
// What lifts the buttons off the page is never a fill beneath them (Apple's
// layout guide): on iOS 26+ the row sits in the native scroll edge view
// (modules/scroll-edge), so the page's scroll view draws its own bottom
// edge effect behind it; on Android, older iOS, with Reduce Transparency
// and in a binary without the view, a soft fade from clear to the canvas
// colour rises behind the buttons instead (floatingEdgeTreatment). Neither
// moves. Touches between the buttons and on the fade reach the page.
//
// Place it as the last child of the screen's root view (it positions itself,
// absolutely, above the home indicator; the native view finds the page's
// scroll view among the views drawn before it), and pad the scroll content
// with useFloatingActionBarInset() so nothing ends under it at rest. It reports its height to the toast host while its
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
  /**
   * The id of a ConfirmAnchor around the button, for an action that asks
   * first (the board's Not this time): its question grows from the button.
   */
  anchor?: string;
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
  /**
   * The committing action. Without one the bar is a compact row of its
   * secondaries only, set against the trailing edge.
   */
  primary?: FloatingActionPrimary;
  /**
   * At most two (FLOATING_ACTION_BAR_MAX_SECONDARY), in reading order before
   * the primary. Filter freely (e.g. drop Share with no link); extras are
   * dropped with a warning in development.
   */
  secondary?: readonly FloatingActionSecondary[];
}

/** The frame the bar is drawn in on this screen (safe area included). */
function useFloatingActionBarFrame(): FloatingActionBarFrame {
  const { bottom: safeAreaBottom, left: safeAreaLeft, right: safeAreaRight } = useSafeAreaInsets();
  const { width: windowWidth } = useWindowDimensions();
  return useMemo(
    () =>
      floatingActionBarFrame({
        windowWidth,
        safeAreaBottom,
        safeAreaLeft,
        safeAreaRight,
      }),
    [windowWidth, safeAreaBottom, safeAreaLeft, safeAreaRight],
  );
}

export interface FloatingActionBarInsetProps {
  /**
   * The scroll content's bottom padding while the bar is shown (replaces the
   * usual end padding); 0 when it is not (keep your own then).
   */
  readonly contentPadding: number;
  /** Pass straight to the ScrollView / FlatList. */
  readonly scrollIndicatorInsets: { bottom: number };
}

/**
 * Room a screen leaves for its FloatingActionBar:
 *
 *   const barInset = useFloatingActionBarInset({ shown: hasBarActions });
 *   <ScrollView
 *     contentContainerStyle={{ paddingBottom: barInset.contentPadding || space[8] }}
 *     scrollIndicatorInsets={barInset.scrollIndicatorInsets}
 *   />
 *
 * `shown` (default true) is whether the screen renders its bar with a
 * primary or at least one secondary. The row is as tall with or without
 * a primary, so the inset is the same for both. The content ends where
 * the fade (or the edge effect) begins.
 */
export function useFloatingActionBarInset(
  options: { shown?: boolean } = {},
): FloatingActionBarInsetProps {
  const frame = useFloatingActionBarFrame();
  const { bottom: safeAreaBottom } = useSafeAreaInsets();
  const shown = options.shown ?? true;
  return useMemo(() => {
    const inset = floatingActionBarInset({ frame, safeAreaBottom, shown });
    return {
      contentPadding: inset.contentPadding,
      scrollIndicatorInsets: { bottom: inset.scrollIndicatorBottom },
    };
  }, [frame, safeAreaBottom, shown]);
}

const NO_SECONDARY: readonly FloatingActionSecondary[] = [];

export function FloatingActionBar({ primary, secondary = NO_SECONDARY }: FloatingActionBarProps) {
  const frame = useFloatingActionBarFrame();
  const { width: windowWidth } = useWindowDimensions();
  const theme = useTheme();
  const settings = useMaterialSettings();
  const reportHeight = useToastBottomBar();
  const focused = useIsFocused();
  // The bar does not ride the keyboard: it steps aside while the keyboard is
  // up (and stops holding the toast above it), then comes back.
  const keyboardUp = useKeyboardVisible();
  const barTop = frame.bottom + frame.height;

  if (__DEV__ && secondary.length > FLOATING_ACTION_BAR_MAX_SECONDARY) {
    console.warn(
      `FloatingActionBar holds at most ${FLOATING_ACTION_BAR_MAX_SECONDARY} secondary buttons; got ${secondary.length}.`,
    );
  }
  const items = secondary.slice(0, FLOATING_ACTION_BAR_MAX_SECONDARY);
  const shown = !keyboardUp && (primary !== undefined || items.length > 0);
  const layout = floatingActionPrimaryLayout({
    frame,
    windowWidth,
    secondaryCount: items.length,
    hasIcon: Boolean(primary?.icon),
  });

  useEffect(() => {
    reportHeight(focused && shown ? barTop : null);
    return () => reportHeight(null);
  }, [focused, shown, barTop, reportHeight]);

  if (!shown) return null;

  const treatment = floatingEdgeTreatment({
    platform: Platform.OS,
    glassAvailable: settings.glassAvailable,
    reduceTransparency: settings.reduceTransparency,
    hasNativeView: NativeScrollEdgeElementsView !== null,
  });
  // The system's edge effect needs the native holder; the fade a plain view.
  const Holder =
    treatment === FloatingEdgeTreatments.System && NativeScrollEdgeElementsView !== null
      ? NativeScrollEdgeElementsView
      : View;
  const fade = treatment === FloatingEdgeTreatments.Fade ? floatingActionBarFade(frame) : null;

  return (
    <>
      {fade ? (
        <LinearGradient
          // Only looks: a touch on it reaches the page.
          pointerEvents="none"
          colors={floatingFadeColors(theme.bg)}
          locations={fade.locations}
          style={{ position: 'absolute', start: 0, end: 0, bottom: 0, height: fade.height }}
        />
      ) : null}
      <Holder
        // No bar behind the buttons: a touch between them reaches the page.
        pointerEvents="box-none"
        style={{
          position: 'absolute',
          // Full width with a primary; otherwise a compact row at the end.
          ...(primary
            ? { start: frame.sideInset }
            : { width: floatingActionSecondaryOnlyWidth({ frame, secondaryCount: items.length }) }),
          end: frame.sideInset,
          bottom: frame.bottom,
          height: frame.height,
        }}
      >
        <GlassGroup
          // The pieces sit `gap` apart; within half of that their glass
          // bridges, so they part and join as the primary comes and goes.
          spacing={frame.gap / 2}
          pointerEvents="box-none"
          style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: frame.gap }}
        >
          {items.map((item) =>
            item.anchor ? (
              <ConfirmAnchor key={item.key} id={item.anchor}>
                <SecondaryButton item={item} size={frame.itemSize} />
              </ConfirmAnchor>
            ) : (
              <SecondaryButton key={item.key} item={item} size={frame.itemSize} />
            ),
          )}
          {primary ? <PrimaryButton primary={primary} size={frame.itemSize} layout={layout} /> : null}
        </GlassGroup>
      </Holder>
    </>
  );
}

function SecondaryButton({ item, size }: { item: FloatingActionSecondary; size: number }) {
  const theme = useTheme();
  const press = usePressFeedback(size / 2);
  const inactive = Boolean(item.disabled);
  // On its own glass the system answers the touch: no ripple, no scale.
  const systemPress = useSystemPressResponse(inactive ? undefined : 'roundButton');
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
        onPressIn={(e) => {
          if (!systemPress) press.onPressIn(e);
        }}
        onPressOut={press.onPressOut}
      >
        {({ pressed }) => (
          <MaterialSurface
            tone="roundButton"
            interactive={!inactive}
            pressed={pressed}
            shadow="float"
            cornerRadius={size / 2}
            style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}
          >
            {item.icon(iconState)}
            {systemPress ? null : press.layer}
          </MaterialSurface>
        )}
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
  const press = usePressFeedback(size / 2);
  const { label, disabled = false, done = false } = primary;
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
  return <PrimaryPill primary={primary} size={size} layout={layout} ink={ink} pill={pill} press={press} />;
}

function PrimaryPill({
  primary,
  size,
  layout,
  ink,
  pill,
  press,
}: {
  primary: FloatingActionPrimary;
  size: number;
  layout: FloatingActionPrimaryLayout;
  ink: string;
  pill: ViewStyle;
  press: ReturnType<typeof usePressFeedback>;
}) {
  const { label, onPress, loading = false, icon } = primary;
  const a11yLabel = primary.accessibilityLabel ?? label;
  // On its own glass the system answers the touch: no ripple, no scale.
  const systemPress = useSystemPressResponse('goldButton');
  return (
    <Animated.View style={[press.style, { flex: 1 }]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={a11yLabel}
        accessibilityHint={primary.accessibilityHint}
        accessibilityState={{ disabled: loading, busy: loading }}
        disabled={loading}
        onPress={onPress}
        onPressIn={(e) => {
          if (!systemPress) press.onPressIn(e);
        }}
        onPressOut={press.onPressOut}
      >
        {({ pressed }) => (
          <AccentSurface pressed={pressed} interactive shadow="float" cornerRadius={size / 2} style={pill}>
            {loading ? (
              <ActivityIndicator size="small" color={ink} />
            ) : (
              <>
                <PrimaryLabel label={label} layout={layout} color={ink} />
                {icon && layout.showIcon ? icon({ color: ink }) : null}
              </>
            )}
            {systemPress ? null : press.layer}
          </AccentSurface>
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
      variant="label"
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
