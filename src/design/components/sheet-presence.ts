import { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, useWindowDimensions } from 'react-native';

import { useMotionAllowed } from '@/hooks/use-motion-allowed';

import { sheetMotion } from '../sheet-motion';

// =============================================================================
// useSheetPresence — a sheet's coming and going (DESIGN.md, Sheets;
// src/design/sheet-motion.ts). The scrim fades while only the panel slides;
// under Reduce Motion both fade.
// -----------------------------------------------------------------------------
//   const presence = useSheetPresence(visible);
//   <Modal visible={presence.mounted} animationType="none" transparent …>
//     <Animated.View style={[StyleSheet.absoluteFill, { opacity: presence.scrimOpacity }]}>…scrim…</Animated.View>
//     <SheetPanel presence={presence.panel}>…</SheetPanel>
//   </Modal>
//
// `mounted` stays true until the panel has left, so the Modal is taken down
// (and iOS calls its onDismiss) only after the exit. `generation` is the
// Modal's key when the caller replaces a stuck Modal with a fresh one
// (ConfirmSheet): a fresh Modal never inherits the old one's exit.
// =============================================================================

export interface SheetPresence {
  /** The Modal's `visible`: true from the moment it shows until the panel has left. */
  readonly mounted: boolean;
  /** The scrim's opacity, 0 → 1. */
  readonly scrimOpacity: Animated.Value;
  /** SheetPanel's `presence`: its slide (or, under Reduce Motion, its fade). */
  readonly panel: SheetPanelPresence;
}

export interface SheetPanelPresence {
  readonly translateY: Animated.AnimatedInterpolation<number> | number;
  readonly opacity: Animated.Value | number;
}

export function useSheetPresence(visible: boolean, generation = 0): SheetPresence {
  const motionAllowed = useMotionAllowed();
  const { height } = useWindowDimensions();
  const spec = sheetMotion({ motionAllowed, windowHeight: height });
  const [progress] = useState(() => new Animated.Value(0));
  // The generation the Modal is shown for; null once the panel has left.
  // Set as soon as the sheet is asked for (during render), cleared when the
  // exit finishes.
  const [shownFor, setShownFor] = useState<number | null>(null);
  if (visible && shownFor !== generation) setShownFor(generation);
  // The generation the animation last presented, to start a fresh one from below.
  const presentedRef = useRef<number | null>(null);
  const specRef = useRef(spec);
  useEffect(() => {
    specRef.current = spec;
  });

  useEffect(() => {
    const { enter, exit } = specRef.current;
    if (visible) {
      // A fresh presentation starts from below (or from clear).
      if (presentedRef.current !== generation) progress.setValue(0);
      presentedRef.current = generation;
      const animation = Animated.timing(progress, {
        toValue: 1,
        duration: enter.duration,
        easing: Easing.bezier(...enter.easing),
        useNativeDriver: true,
      });
      animation.start();
      return () => animation.stop();
    }
    if (presentedRef.current === null) return undefined;
    const animation = Animated.timing(progress, {
      toValue: 0,
      duration: exit.duration,
      easing: Easing.bezier(...exit.easing),
      useNativeDriver: true,
    });
    animation.start(({ finished }) => {
      // Interrupted (shown again mid-exit): the Modal stays.
      if (!finished) return;
      presentedRef.current = null;
      setShownFor(null);
    });
    return () => animation.stop();
  }, [visible, generation, progress]);

  const { slides, offscreen } = spec;
  const panel = useMemo<SheetPanelPresence>(
    () =>
      slides
        ? { translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [offscreen, 0] }), opacity: 1 }
        : { translateY: 0, opacity: progress },
    [slides, offscreen, progress],
  );

  return {
    // A replaced Modal (a new generation) is never shown by the old one's exit.
    mounted: shownFor !== null && shownFor === generation,
    scrimOpacity: progress,
    panel,
  };
}
