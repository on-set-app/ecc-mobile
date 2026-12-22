import { useEffect } from 'react';
import { useWindowDimensions } from 'react-native';
import Animated, {
  Easing,
  useAnimatedProps,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle, Defs, Path, RadialGradient, Stop } from 'react-native-svg';

import { useAccessibilitySettings } from '@/hooks/use-accessibility-settings';

import {
  SUCCESS_CHECK,
  SUCCESS_MARK_HALOS,
  successMarkEntrance,
  successMarkMetrics,
} from '../success-moment';
import { color, size as sizes } from '../tokens';
import { useTheme } from '../theme';

// =============================================================================
// SuccessMark — the ivory glass circle with a check (DESIGN.md, Shared
// parts; the rules are src/design/success-moment.ts). The circle pops in and
// the check draws itself, once, when it mounts; under the system Reduce
// Motion setting it is simply there. Under Reduce
// Transparency and Increase Contrast it is its solid twin: an opaque ivory
// disc without the halo rings, outlined under Increase Contrast.
//
// Decorative: the screen's title says what happened, so the mark is hidden
// from screen readers. Never mirrored: a check reads the same both ways.
// =============================================================================

const AnimatedPath = Animated.createAnimatedComponent(Path);

/** The CSS radial gradient's reach: from 30% / 20% to the farthest corner. */
const GRADIENT_CENTRE = { x: 0.3, y: 0.2 };
const GRADIENT_REACH = Math.hypot(1 - GRADIENT_CENTRE.x, 1 - GRADIENT_CENTRE.y);
const MIDDLE_STOP = 0.65;
/** The warm drop: 18 pt down, spread 20 pt past the circle (the design's 0 18 40 shadow). */
const DROP = { offset: 18, spread: 20 };
/** Room around the circle for the halos and the drop. */
const PAD = DROP.offset + DROP.spread;

export function SuccessMark() {
  const theme = useTheme();
  const { height } = useWindowDimensions();
  const { reduceMotion, reduceTransparency, increaseContrast } = useAccessibilitySettings();
  const entrance = successMarkEntrance({ reduceMotion });
  const { size, checkSize, gapBelow } = successMarkMetrics(height);
  const solid = reduceTransparency || increaseContrast;
  const tones = color.successMoment;
  const outer = SUCCESS_MARK_HALOS[1];
  const box = size + PAD * 2;

  // Set once, at mount: a mark already shown never replays.
  const pop = useSharedValue(entrance ? 0 : 1);
  const draw = useSharedValue(entrance ? 0 : 1);
  useEffect(() => {
    if (!entrance) return;
    pop.value = withTiming(1, {
      duration: entrance.pop.duration,
      easing: Easing.bezier(...entrance.pop.easing),
    });
    draw.value = withDelay(
      entrance.draw.delay,
      withTiming(1, { duration: entrance.draw.duration, easing: Easing.bezier(...entrance.draw.easing) }),
    );
    // Mount only: the entrance is decided by the settings at that moment.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const fromScale = entrance?.pop.fromScale ?? 1;
  const fromOpacity = entrance?.pop.fromOpacity ?? 1;
  const popStyle = useAnimatedStyle(() => ({
    opacity: fromOpacity + (1 - fromOpacity) * pop.value,
    transform: [{ scale: fromScale + (1 - fromScale) * pop.value }],
  }));
  const checkProps = useAnimatedProps(() => ({
    strokeDashoffset: SUCCESS_CHECK.length * (1 - draw.value),
  }));

  const r = size / 2;
  const centre = box / 2;
  return (
    <Animated.View
      accessible={false}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      pointerEvents="none"
      style={[
        {
          width: box,
          height: box,
          // The halos and the drop reach past the circle; only the circle
          // takes space.
          marginHorizontal: -PAD,
          marginTop: -PAD,
          marginBottom: gapBelow - PAD,
          alignItems: 'center',
          justifyContent: 'center',
        },
        popStyle,
      ]}
    >
      <Svg width={box} height={box} style={{ position: 'absolute' }}>
        <Defs>
          <RadialGradient
            id="successCircle"
            gradientUnits="userSpaceOnUse"
            cx={PAD + size * GRADIENT_CENTRE.x}
            cy={PAD + size * GRADIENT_CENTRE.y}
            r={size * GRADIENT_REACH}
          >
            <Stop offset={0} stopColor={tones.circle.light} />
            <Stop offset={MIDDLE_STOP} stopColor={tones.circle.middle} />
            <Stop offset={1} stopColor={tones.circle.rim} />
          </RadialGradient>
          <RadialGradient id="successDrop" gradientUnits="userSpaceOnUse" cx={centre} cy={centre + DROP.offset} r={r + DROP.spread}>
            <Stop offset={0} stopColor={tones.shadow} />
            <Stop offset={r / (r + DROP.spread)} stopColor={tones.shadow} />
            <Stop offset={1} stopColor={tones.shadow} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        {solid ? null : (
          <>
            <Circle cx={centre} cy={centre + DROP.offset} r={r + DROP.spread} fill="url(#successDrop)" />
            {/* Two rings drawn outside the circle, as the design's spread shadows. */}
            <Circle cx={centre} cy={centre} r={r + outer / 2} stroke={tones.halo[1]} strokeWidth={outer} fill="none" />
            <Circle
              cx={centre}
              cy={centre}
              r={r + SUCCESS_MARK_HALOS[0] / 2}
              stroke={tones.halo[0]}
              strokeWidth={SUCCESS_MARK_HALOS[0]}
              fill="none"
            />
          </>
        )}
        <Circle
          cx={centre}
          cy={centre}
          r={r - 0.5}
          fill={solid ? tones.circleSolid[theme.scheme] : 'url(#successCircle)'}
          stroke={increaseContrast ? theme.borderControl : tones.circleEdge}
          strokeWidth={increaseContrast ? sizes.outlineStrong : 1}
        />
      </Svg>
      {/* Positioned too, so it paints above the circle on the web as well. */}
      <Svg width={checkSize} height={checkSize} viewBox="0 0 24 24" fill="none" style={{ position: 'absolute' }}>
        <AnimatedPath
          d={SUCCESS_CHECK.path}
          stroke={tones.check[theme.scheme]}
          strokeWidth={SUCCESS_CHECK.stroke}
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeDasharray={SUCCESS_CHECK.length}
          animatedProps={checkProps}
        />
      </Svg>
    </Animated.View>
  );
}
