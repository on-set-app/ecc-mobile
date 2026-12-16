import type { AnimationSpec } from 'expo-symbols';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { Platform, type ColorValue, type StyleProp, type ViewStyle } from 'react-native';
import Animated, {
  Easing,
  ReduceMotion,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import { IconSymbol, type IconSymbolName } from '@/components/ui/icon-symbol';
import { useReduceMotion } from '@/hooks/use-reduce-motion';
import {
  ICON_APPEAR_MOTION,
  ICON_SELECT_MOTION,
  entrancePlaysOnMount,
  IconEffects,
  IconGlyphs,
  iconMountMotion,
  IconMotions,
  iconTriggerMotion,
  nextSelectTrigger,
  type IconEffect,
  type IconMotion,
  type IconTrigger,
} from '@/src/lib/icon-motion';

import { motion as motionTokens } from '../tokens';

// =============================================================================
// AnimatedIcon — the one code path for every animated icon
// (docs/design/motion-guideline.md): tab select, tile select, success
// moments and empty states.
// -----------------------------------------------------------------------------
// It watches `trigger` and asks src/lib/icon-motion.ts what to play: an SF
// Symbol bounce on iOS (expo-symbols `animationSpec`), a short Reanimated
// scale spring for any other glyph or on Android, a gentle fade-and-settle
// entrance for the `appear` effect, or nothing — always nothing under Reduce
// Motion (read live), on a re-render with the same trigger, and when the
// trigger turns off. `playOnMount` lets the entrance play on arrival (an
// empty state appearing); without it, mount is silent.
//
// Pass `symbol` to draw an SF Symbol (iOS can then play its native effect),
// or children for any other glyph (our SVGs, Material icons).
// =============================================================================

const SYMBOL_BOUNCE: AnimationSpec = { effect: { type: 'bounce' } };

interface SymbolGlyph {
  name: IconSymbolName;
  size: number;
  color: ColorValue;
}

type AnimatedIconProps = {
  /** Plays when this changes to an "on" value (not null / undefined / false). */
  trigger?: IconTrigger;
  /** `bounce` (select, success) by default; `appear` for an entrance. */
  effect?: IconEffect;
  /** Play on first mount too (empty states, success art). Off by default. */
  playOnMount?: boolean;
  /**
   * Called once mounted. A parent that can unmount and remount the icon
   * (art hidden at big text sizes, an error view) latches with it so the
   * entrance plays only the first time.
   */
  onShown?: () => void;
  style?: StyleProp<ViewStyle>;
} & ({ symbol: SymbolGlyph; children?: never } | { symbol?: never; children: ReactNode });

export function AnimatedIcon({
  trigger,
  effect = IconEffects.Bounce,
  playOnMount = false,
  onShown,
  style,
  symbol,
  children,
}: AnimatedIconProps) {
  const reduceMotion = useReduceMotion();
  const context = {
    platform: Platform.OS,
    reduceMotion,
    effect,
    glyph: symbol ? IconGlyphs.SfSymbol : IconGlyphs.Custom,
  };

  const [previous, setPrevious] = useState<IconTrigger>(trigger);
  // `plays` counts effects so the same effect twice in a row still re-runs.
  const [played, setPlayed] = useState<{ kind: IconMotion; plays: number }>(() => {
    const kind = iconMountMotion({ ...context, playOnMount });
    return { kind, plays: kind === IconMotions.None ? 0 : 1 };
  });

  // Derived during render (not in an effect) so a symbol effect is attached
  // in the same commit that shows the new state.
  if (!Object.is(previous, trigger)) {
    setPrevious(trigger);
    const kind = iconTriggerMotion({ ...context, previous, current: trigger });
    // A change that plays nothing (the trigger turning off) still detaches an
    // attached SF Symbol effect, keeping the count: otherwise a quick off →
    // on would hand expo-symbols the same spec, no prop change, no bounce.
    setPlayed((current) =>
      kind === IconMotions.None
        ? current.kind === IconMotions.None
          ? current
          : { ...current, kind: IconMotions.None }
        : { kind, plays: current.plays + 1 },
    );
  }

  // An entrance that plays on mount starts hidden in the very first frame, so
  // the art never flashes in at full size first.
  const appearsOnMount = played.plays === 1 && played.kind === IconMotions.AppearIn;
  const scale = useSharedValue<number>(appearsOnMount ? ICON_APPEAR_MOTION.fromScale : 1);
  const opacity = useSharedValue<number>(appearsOnMount ? ICON_APPEAR_MOTION.fromOpacity : 1);

  useEffect(() => {
    // Reduce Motion is already decided, live, by icon-motion; Reanimated's
    // own check is a start-time snapshot.
    if (played.kind === IconMotions.ScaleSpring) {
      scale.set(ICON_SELECT_MOTION.springFromScale);
      scale.set(
        withSpring(1, {
          duration: ICON_SELECT_MOTION.springDurationMs,
          dampingRatio: ICON_SELECT_MOTION.springDampingRatio,
          reduceMotion: ReduceMotion.Never,
        }),
      );
      return undefined;
    }
    if (played.kind === IconMotions.AppearIn) {
      const timing = {
        duration: motionTokens.duration.base,
        easing: Easing.bezier(...motionTokens.easing.standard),
        reduceMotion: ReduceMotion.Never,
      };
      opacity.set(ICON_APPEAR_MOTION.fromOpacity);
      scale.set(ICON_APPEAR_MOTION.fromScale);
      opacity.set(withTiming(1, timing));
      scale.set(withTiming(1, timing));
      return undefined;
    }
    if (played.kind === IconMotions.SymbolBounce) {
      // Detach the effect once it has played: expo-symbols replays an
      // attached effect on every later prop update (a theme change, say).
      const timer = setTimeout(() => {
        setPlayed((current) =>
          current.plays === played.plays ? { ...current, kind: IconMotions.None } : current,
        );
      }, ICON_SELECT_MOTION.symbolEffectWindowMs);
      return () => clearTimeout(timer);
    }
    return undefined;
  }, [played, scale, opacity]);

  useEffect(() => {
    onShown?.();
  }, [onShown]);

  const animatedStyle = useAnimatedStyle(() => ({
    opacity: opacity.get(),
    transform: [{ scale: scale.get() }],
  }));

  return (
    <Animated.View style={[style, animatedStyle]}>
      {symbol ? (
        <IconSymbol
          name={symbol.name}
          size={symbol.size}
          color={symbol.color}
          animationSpec={played.kind === IconMotions.SymbolBounce ? SYMBOL_BOUNCE : undefined}
        />
      ) : (
        children
      )}
    </Animated.View>
  );
}

/**
 * The trigger for a selectable tile's icon. Call `arm()` in the tile's press
 * handler, before the parent applies the selection in that same handler; the
 * icon plays once if the render after the press shows `selected` turned on.
 * The arm is one-shot, so a selection nobody pressed for (picks restored
 * after mount, a server refresh) and a press that selects nothing stay
 * silent (nextSelectTrigger).
 */
export function useSelectIconTrigger(selected: boolean): { trigger: number; arm: () => void } {
  const [state, setState] = useState({ trigger: 0, armed: false, wasSelected: selected });
  // Also on the render after a press that changed nothing: that disarms.
  if (state.wasSelected !== selected || state.armed) {
    setState({ ...nextSelectTrigger({ ...state, isSelected: selected }), wasSelected: selected });
  }
  const arm = useCallback(() => {
    setState((current) => (current.armed ? current : { ...current, armed: true }));
  }, []);
  return { trigger: state.trigger, arm };
}

/**
 * For art whose AnimatedIcon can unmount and remount while the host stays
 * mounted (StateIllustration, PageIllustration hide the art at big text
 * sizes and in short windows): the entrance plays only the first time the
 * art is shown. Spread the result onto AnimatedIcon. `onShown` is also
 * passed on, for a host that must latch higher up.
 */
export function useFirstEntrance(
  entrance: boolean,
  onShown?: () => void,
): { playOnMount: boolean; onShown: () => void } {
  const [shownBefore, setShownBefore] = useState(false);
  const markShown = useCallback(() => {
    setShownBefore(true);
    onShown?.();
  }, [onShown]);
  return { playOnMount: entrancePlaysOnMount({ entrance, shownBefore }), onShown: markShown };
}
