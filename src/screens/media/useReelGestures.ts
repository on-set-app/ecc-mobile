import { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, type GestureResponderEvent, type ViewProps } from 'react-native';

import { motion } from '@/src/design/tokens';
import {
  REEL_DRAG_MODES,
  REEL_GESTURE,
  REEL_RELEASE,
  beginDrag,
  claimsDrag,
  dismissBackdropOpacity,
  dismissDragOffset,
  dragModeFor,
  pageDragOffset,
  releaseOutcome,
  trackDrag,
  type DragSample,
  type DragTrack,
  type ReelDragMode,
} from '@/src/lib/reel-gestures';

// =============================================================================
// useReelGestures — the one vertical drag behind the full-screen viewers.
// -----------------------------------------------------------------------------
// Paging (when count > 1) and swipe-down-to-dismiss share a single responder
// on the viewer root (see src/lib/reel-gestures.ts for the rules). It only
// claims clearly vertical moves, in the bubble phase, so:
//   - taps still reach the tap surface, the mute and close buttons,
//   - sideways swipes still reach a horizontal pager (MediaViewerModal),
//   - the timeline keeps its own drag (it refuses to hand its touch over).
//
// Plain responder props rather than PanResponder, so the handlers stay event
// handlers in the React Compiler's eyes; velocity comes from the touch
// events' own timestamps.
//
// Reduce Motion: the dismiss becomes a short fade instead of a slide off
// screen. Content still follows the finger while it is down (direct
// manipulation is not decorative motion).
// =============================================================================

const SETTLE_EASING = Easing.bezier(...motion.easing.standard);

interface Options {
  readonly count: number;
  readonly index: number;
  readonly pageHeight: number;
  readonly reduceMotion: boolean;
  /**
   * Only claim the pull down to dismiss: for a viewer whose pages do not
   * move vertically (the horizontal gallery pager).
   */
  readonly dismissOnly?: boolean;
  readonly onIndexChange: (index: number) => void;
  readonly onDismiss: () => void;
}

type ResponderProps = Pick<
  ViewProps,
  | 'onStartShouldSetResponderCapture'
  | 'onMoveShouldSetResponder'
  | 'onResponderGrant'
  | 'onResponderMove'
  | 'onResponderRelease'
  | 'onResponderTerminate'
  | 'onResponderTerminationRequest'
>;

export interface ReelGestures {
  /** Spread on the viewer root. */
  readonly responderProps: ResponderProps;
  /** translateY for the stack of pages (page i sits at i × pageHeight). */
  readonly pagesTranslateY: Animated.Value;
  /** translateY of the whole stage while pulling down to dismiss. */
  readonly dismissTranslateY: Animated.Value;
  /** Backdrop opacity, thinning as the stage is pulled down. */
  readonly backdropOpacity: Animated.AnimatedInterpolation<number>;
  /** Whole-stage opacity (the Reduce Motion dismiss fades it out). */
  readonly stageOpacity: Animated.Value;
  /** Animate to a page (screen-reader next / previous). */
  readonly goTo: (target: number) => void;
}

function sampleOf(event: GestureResponderEvent): DragSample {
  const { pageX, pageY, timestamp } = event.nativeEvent;
  return { x: pageX, y: pageY, t: timestamp };
}

export function useReelGestures({
  count,
  index,
  pageHeight,
  reduceMotion,
  dismissOnly = false,
  onIndexChange,
  onDismiss,
}: Options): ReelGestures {
  const [pagesTranslateY] = useState(() => new Animated.Value(-index * pageHeight));
  const [dismissTranslateY] = useState(() => new Animated.Value(0));
  const [stageOpacity] = useState(() => new Animated.Value(1));
  const track = useRef<DragTrack | null>(null);
  const mode = useRef<ReelDragMode>(REEL_DRAG_MODES.PAGE);
  // True while this view owns a drag: a second finger must not re-seed it.
  const dragging = useRef(false);
  // True while a settle or dismiss animation runs; new drags wait for it.
  const settling = useRef(false);
  // The animation in flight, stopped if the viewer unmounts mid-way (Back,
  // the host closing it) so no callback runs against a dead viewer.
  const running = useRef<Animated.CompositeAnimation | null>(null);

  useEffect(() => {
    const inFlight = running;
    return () => inFlight.current?.stop();
  }, []);

  // Keep the stack on the current page when the page size is measured or
  // the index changes outside a drag.
  useEffect(() => {
    if (!settling.current) pagesTranslateY.setValue(-index * pageHeight);
  }, [index, pageHeight, pagesTranslateY]);

  const fadeEnd = pageHeight * REEL_GESTURE.DISMISS_FADE_FRACTION;
  const backdropOpacity = useMemo(
    () =>
      dismissTranslateY.interpolate({
        inputRange: [0, Math.max(1, fadeEnd)],
        outputRange: [
          dismissBackdropOpacity(0, pageHeight),
          dismissBackdropOpacity(fadeEnd, pageHeight),
        ],
        extrapolate: 'clamp',
      }),
    [dismissTranslateY, fadeEnd, pageHeight],
  );

  /** Start an animation; `onFinished` runs only if it completes (not when stopped). */
  const run = (animation: Animated.CompositeAnimation, onFinished: () => void) => {
    running.current?.stop();
    running.current = animation;
    settling.current = true;
    animation.start(({ finished }) => {
      if (running.current === animation) running.current = null;
      if (finished) onFinished();
    });
  };

  const settleTo = (target: number) => {
    run(
      Animated.timing(pagesTranslateY, {
        toValue: -target * pageHeight,
        duration: motion.duration.base,
        easing: SETTLE_EASING,
        useNativeDriver: true,
      }),
      () => {
        settling.current = false;
        if (target !== index) onIndexChange(target);
      },
    );
  };

  const dismiss = () => {
    const fade = Animated.timing(stageOpacity, {
      toValue: 0,
      duration: motion.duration.fast,
      useNativeDriver: true,
    });
    const animation = reduceMotion
      ? fade
      : Animated.parallel([
          Animated.timing(dismissTranslateY, {
            toValue: pageHeight,
            duration: motion.duration.base,
            easing: SETTLE_EASING,
            useNativeDriver: true,
          }),
          fade,
        ]);
    // The host hides the viewer in onClose, which unmounts this stage; it
    // stays settling (inert) until then.
    run(animation, onDismiss);
  };

  const springHome = () => {
    run(
      Animated.timing(dismissTranslateY, {
        toValue: 0,
        duration: reduceMotion ? motion.duration.fast : motion.duration.base,
        easing: SETTLE_EASING,
        useNativeDriver: true,
      }),
      () => {
        settling.current = false;
      },
    );
  };

  const finish = (event: GestureResponderEvent | null) => {
    const current = track.current;
    track.current = null;
    dragging.current = false;
    if (!current) return;
    const final = event ? trackDrag(current, sampleOf(event)) : current;
    const outcome = event
      ? releaseOutcome({
          mode: mode.current,
          dy: final.dy,
          vy: final.vy,
          index,
          count,
          pageHeight,
        })
      : REEL_RELEASE.STAY;

    if (outcome === REEL_RELEASE.DISMISS) dismiss();
    else if (outcome === REEL_RELEASE.NEXT) settleTo(index + 1);
    else if (outcome === REEL_RELEASE.PREVIOUS) settleTo(index - 1);
    else if (mode.current === REEL_DRAG_MODES.DISMISS) springHome();
    else settleTo(index);
  };

  const responderProps: ResponderProps = {
    onStartShouldSetResponderCapture: (event) => {
      // Note where the finger went down; never claim on touch start. A
      // second finger during a drag must not move the origin.
      if (!dragging.current) {
        track.current = settling.current ? null : beginDrag(sampleOf(event));
      }
      return false;
    },
    onMoveShouldSetResponder: (event) => {
      const start = track.current;
      if (!start || dragging.current || !(pageHeight > 0)) return false;
      const moved = trackDrag(start, sampleOf(event));
      return claimsDrag(moved.dx, moved.dy, index, dismissOnly);
    },
    onResponderGrant: (event) => {
      const start = track.current;
      if (start) {
        const moved = trackDrag(start, sampleOf(event));
        track.current = moved;
        mode.current = dragModeFor(moved.dy, index);
        dragging.current = true;
      }
      // Returning true blocks native responders (a scroll view under the
      // finger) for the rest of the drag, as PanResponder does by default.
      return true;
    },
    onResponderMove: (event) => {
      const current = track.current;
      if (!current) return;
      const moved = trackDrag(current, sampleOf(event));
      track.current = moved;
      if (mode.current === REEL_DRAG_MODES.DISMISS) {
        dismissTranslateY.setValue(dismissDragOffset(moved.dy));
      } else {
        pagesTranslateY.setValue(-index * pageHeight + pageDragOffset(moved.dy, index, count));
      }
    },
    onResponderRelease: (event) => finish(event),
    onResponderTerminate: () => finish(null),
    onResponderTerminationRequest: () => false,
  };

  const goTo = (target: number) => {
    if (settling.current || target < 0 || target >= count || target === index) return;
    settleTo(target);
  };

  return {
    responderProps,
    pagesTranslateY,
    dismissTranslateY,
    backdropOpacity,
    stageOpacity,
    goTo,
  };
}
