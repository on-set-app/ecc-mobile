import { useEvent } from 'expo';
import type { VideoPlayer } from 'expo-video';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  View,
  type AccessibilityActionEvent,
  type GestureResponderEvent,
  type LayoutChangeEvent,
} from 'react-native';

import { Text } from '@/src/design/components';
import { color, MIN_TOUCH_TARGET, radius, space } from '@/src/design/tokens';
import { useIsRtl } from '@/src/i18n/layout-direction-context';
import {
  REEL_PLAYBACK,
  formatElapsed,
  formatPlaybackTotal,
  progressFraction,
  resolveDurationSeconds,
  scrubFraction,
  seekByStep,
  shouldSeekDuringScrub,
  timeAtFraction,
} from '@/src/lib/reel-playback';

import { seekReel } from './reel-player';

// =============================================================================
// ReelTimeline — the thin scrubbable progress bar with elapsed and total time.
// -----------------------------------------------------------------------------
// Subscribes to the player's position itself, so the 10 Hz time updates
// re-render only this row, not the whole reel. The bar fills from the reading
// start (from the right in Arabic) and the elapsed time sits at the start,
// the total at the end. Dragging seeks live (throttled); the reel pauses
// while the finger is down and resumes on release if it was playing.
// The scrubber never gives its touch away, so a vertical wobble while
// scrubbing cannot turn into a page change or a dismiss.
// =============================================================================

const TRACK_HEIGHT = 3;
const TRACK_HEIGHT_ACTIVE = 5;
const THUMB_SIZE = 12;

const A11Y_ACTIONS = [{ name: 'increment' }, { name: 'decrement' }] as const;

const INITIAL_TIME = {
  currentTime: 0,
  currentLiveTimestamp: null,
  currentOffsetFromLive: null,
  bufferedPosition: 0,
};

interface Props {
  readonly player: VideoPlayer;
  /** Stored length, shown as the total until the player has loaded the file. */
  readonly fallbackDurationMs: number | null;
  readonly ended: boolean;
  readonly onScrubStart: () => void;
  readonly onScrubEnd: (seconds: number) => void;
}

export function ReelTimeline({ player, fallbackDurationMs, ended, onScrubStart, onScrubEnd }: Props) {
  const { t } = useTranslation();
  const isRtl = useIsRtl();
  const { currentTime } = useEvent(player, 'timeUpdate', INITIAL_TIME);
  const loaded = useEvent(player, 'sourceLoad', null);
  const duration = resolveDurationSeconds(loaded?.duration ?? player.duration, fallbackDurationMs);

  const [trackWidth, setTrackWidth] = useState(0);
  // Fraction under the finger while scrubbing; null otherwise.
  const [scrub, setScrub] = useState<number | null>(null);
  const lastSeekAt = useRef<number | null>(null);
  // Last position under the finger: a cancelled touch (system gesture, app
  // interruption) carries no usable locationX, so it ends here instead.
  const lastFraction = useRef<number | null>(null);

  // Raw responder props rather than PanResponder.create: the handlers stay
  // plain event handlers, which the React Compiler knows never run during
  // render. Throttling uses the touch event's own timestamp (ms).
  const fractionOf = (event: GestureResponderEvent) =>
    scrubFraction(event.nativeEvent.locationX, trackWidth, isRtl);
  const seekLive = (event: GestureResponderEvent, force: boolean) => {
    const fraction = fractionOf(event);
    lastFraction.current = fraction;
    setScrub(fraction);
    const now = event.nativeEvent.timestamp;
    if (force || shouldSeekDuringScrub(lastSeekAt.current, now)) {
      lastSeekAt.current = now;
      seekReel(player, timeAtFraction(fraction, duration));
    }
  };
  const endScrubAt = (fraction: number) => {
    lastSeekAt.current = null;
    lastFraction.current = null;
    setScrub(null);
    onScrubEnd(timeAtFraction(fraction, duration));
  };
  const onRelease = (event: GestureResponderEvent) => endScrubAt(fractionOf(event));
  const onTerminate = () =>
    endScrubAt(lastFraction.current ?? progressFraction(currentTime, duration));

  const fraction = scrub ?? (ended ? 1 : progressFraction(currentTime, duration));
  const shownTime = scrub !== null ? timeAtFraction(scrub, duration) : currentTime;
  const elapsedLabel = formatElapsed(shownTime, duration, ended && scrub === null);
  const totalLabel = formatPlaybackTotal(duration);
  const percent = `${fraction * 100}%` as const;
  const trackHeight = scrub !== null ? TRACK_HEIGHT_ACTIVE : TRACK_HEIGHT;

  const onAccessibilityAction = (event: AccessibilityActionEvent) => {
    const step =
      event.nativeEvent.actionName === 'increment'
        ? REEL_PLAYBACK.A11Y_SEEK_STEP_S
        : -REEL_PLAYBACK.A11Y_SEEK_STEP_S;
    onScrubStart();
    onScrubEnd(seekByStep(currentTime, duration, step));
  };

  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[3] }}>
      <TimeLabel text={elapsedLabel} />
      <View
        onStartShouldSetResponder={() => true}
        onMoveShouldSetResponder={() => true}
        onResponderTerminationRequest={() => false}
        onResponderGrant={(event) => {
          onScrubStart();
          seekLive(event, true);
          // Block native responders for the scrub: without this a horizontal
          // pager underneath (the gallery viewer) can take the drag.
          return true;
        }}
        onResponderMove={(event) => seekLive(event, false)}
        onResponderRelease={onRelease}
        onResponderTerminate={onTerminate}
        onLayout={(event: LayoutChangeEvent) => setTrackWidth(event.nativeEvent.layout.width)}
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={t('reel.timelineA11y')}
        accessibilityValue={{
          text: t('reel.timeValueA11y', { elapsed: elapsedLabel, total: totalLabel }),
        }}
        accessibilityActions={A11Y_ACTIONS}
        onAccessibilityAction={onAccessibilityAction}
        style={{ flex: 1, height: MIN_TOUCH_TARGET, justifyContent: 'center' }}
      >
        {/* Children never take the touch, so locationX is always relative
            to the full track. */}
        <View
          pointerEvents="none"
          style={{
            height: trackHeight,
            borderRadius: radius.pill,
            backgroundColor: color.onMedia.faint,
            overflow: 'hidden',
          }}
        >
          <View
            style={{
              position: 'absolute',
              top: 0,
              bottom: 0,
              start: 0,
              width: percent,
              backgroundColor: color.onMedia.primary,
            }}
          />
        </View>
        {scrub !== null ? (
          <View
            pointerEvents="none"
            style={{
              position: 'absolute',
              start: percent,
              marginStart: -THUMB_SIZE / 2,
              width: THUMB_SIZE,
              height: THUMB_SIZE,
              borderRadius: THUMB_SIZE / 2,
              backgroundColor: color.onMedia.primary,
            }}
          />
        ) : null}
      </View>
      <TimeLabel text={totalLabel} />
    </View>
  );
}

/** Timecode: slate data, set in the mono slate style, capped for Dynamic Type. */
function TimeLabel({ text }: { text: string }) {
  return (
    <Text
      variant="slate"
      compact
      tabular
      accessible={false}
      importantForAccessibility="no"
      style={{ color: color.onMedia.secondary }}
    >
      {text}
    </Text>
  );
}
