import { Image, type ImageSource } from 'expo-image';
import type { ReactNode } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { RoundButtonSizes } from '../../lib/floating-chrome';
import { color, radius, space } from '../tokens';
import { useTheme } from '../theme';
import { OverlayChip } from './OverlayChip';
import { RoundButton } from './RoundButton';
import { BackGlyph } from '../icons/glyphs';

// =============================================================================
// Hero — the big photo at the top of a role, a project or a profile
// (DESIGN.md, Shared parts): radius 25, 282 high by default, with glass
// controls laid over it — a label chip at the top-start corner, a counter
// at the top-end, previous / next round arrows at the sides, page dots at
// the bottom, and an optional action (Edit photos) at the bottom-end.
// Everything over the photo is glass with its own veil, so it reads on any
// photo; the dots sit on a dark scrim pill.
// =============================================================================

const DEFAULT_HEIGHT = 282;
const DOT = 5;

export interface HeroProps {
  source: ImageSource | number;
  /** What the photo shows, spoken (the photo itself is one image). */
  accessibilityLabel: string;
  height?: number;
  /** The label chip (top-start). */
  label?: string;
  /** The counter chip (top-end), e.g. "1/4", and what it says aloud. */
  counter?: { text: string; accessibilityLabel: string };
  /** Previous / next arrows; omit for a single photo. */
  paging?: {
    index: number;
    total: number;
    onPrevious: () => void;
    onNext: () => void;
    previousLabel: string;
    nextLabel: string;
  };
  /** An action at the bottom-end (an OverlayPill). */
  action?: ReactNode;
  style?: StyleProp<ViewStyle>;
}

function NextGlyph({ color: ink }: { color: string }) {
  return (
    <Svg width={20} height={20} viewBox="0 0 24 24" fill="none">
      <Path d="M9 5l7 7-7 7" stroke={ink} strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

export function Hero({ source, accessibilityLabel, height = DEFAULT_HEIGHT, label, counter, paging, action, style }: HeroProps) {
  const theme = useTheme();
  return (
    <View style={[{ height, borderRadius: radius.hero, overflow: 'hidden', backgroundColor: theme.chip }, style]}>
      <Image
        source={source}
        contentFit="cover"
        contentPosition={{ top: '44%' }}
        accessible
        accessibilityLabel={accessibilityLabel}
        style={{ position: 'absolute', top: 0, bottom: 0, start: 0, end: 0 }}
      />
      {label ? <OverlayChip label={label} style={{ position: 'absolute', top: space[3], start: space[3] }} /> : null}
      {counter ? (
        <OverlayChip
          label={counter.text}
          accessibilityLabel={counter.accessibilityLabel}
          style={{ position: 'absolute', top: space[3], end: space[3] }}
        />
      ) : null}
      {paging && paging.total > 1 ? (
        <>
          <RoundButton
            size={RoundButtonSizes.Compact}
            mirrored
            accessibilityLabel={paging.previousLabel}
            onPress={paging.onPrevious}
            style={{ position: 'absolute', top: '45%', start: space[1] }}
          >
            {({ color: ink }) => <BackGlyph color={ink} />}
          </RoundButton>
          <RoundButton
            size={RoundButtonSizes.Compact}
            mirrored
            accessibilityLabel={paging.nextLabel}
            onPress={paging.onNext}
            style={{ position: 'absolute', top: '45%', end: space[1] }}
          >
            {({ color: ink }) => <NextGlyph color={ink} />}
          </RoundButton>
          <View
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
            pointerEvents="none"
            style={{ position: 'absolute', bottom: space[3], start: 0, end: 0, alignItems: 'center' }}
          >
          <View
            style={{
              flexDirection: 'row',
              gap: DOT,
              paddingVertical: 6,
              paddingHorizontal: space[2],
              borderRadius: radius.pill,
              backgroundColor: color.scrim.overlay,
            }}
          >
            {Array.from({ length: paging.total }, (_, i) => (
              <View
                key={i}
                style={{
                  width: DOT,
                  height: DOT,
                  borderRadius: DOT / 2,
                  backgroundColor: i === paging.index ? color.onMedia.primary : color.onMedia.faint,
                }}
              />
            ))}
          </View>
          </View>
        </>
      ) : null}
      {action ? <View style={{ position: 'absolute', bottom: space[3], end: space[3] }}>{action}</View> : null}
    </View>
  );
}
