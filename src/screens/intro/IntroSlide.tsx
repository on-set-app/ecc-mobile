import { Image, type ImageSource } from 'expo-image';
import { StyleSheet, View } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import { Text } from '@/src/design/components';
import { INTRO_SCRIM, introScrimColor } from '@/src/design/intro-scrim';
import { color, space } from '@/src/design/tokens';
import type { LayoutDirection } from '@/src/i18n/direction';

// =============================================================================
// IntroSlide — one full-bleed intro photo with its headline (round 4, E1).
// -----------------------------------------------------------------------------
// The photo is cover-fit, so its sides crop on tall phones. It is decorative:
// hidden from VoiceOver, which reads the headline and the line under it.
//
// The headline is live text in amber, never baked into the image. It sits on
// a panel of slate ink with a gradient fading in above it (intro-scrim.ts),
// so it holds contrast whatever the photo shows. The panel is padded at the
// bottom by `bottomReserve`: the height of the dots, the button and the home
// indicator, which the screen draws over every slide.
// =============================================================================

/** Dynamic Type cap for the 34 pt headline; the line under it scales freely. */
const HEADLINE_MAX_SCALE = 1.6;
const TEXT_MAX_WIDTH = 520;

interface Props {
  /** Unique per slide: names the gradient inside its SVG. */
  id: string;
  photo: ImageSource;
  title: string;
  body: string;
  width: number;
  height: number;
  /** The pager lays out left to right; each slide restores the app's direction. */
  direction: LayoutDirection;
  bottomReserve: number;
}

export function IntroSlide({
  id,
  photo,
  title,
  body,
  width,
  height,
  direction,
  bottomReserve,
}: Props) {
  return (
    <View style={{ width, height, direction, backgroundColor: color.slateInk }}>
      <Image
        source={photo}
        contentFit="cover"
        style={StyleSheet.absoluteFill}
        accessible={false}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      />
      <View style={{ position: 'absolute', start: 0, end: 0, bottom: 0 }}>
        <ScrimFade
          id={`introFade-${id}`}
          height={INTRO_SCRIM.fadeHeight}
          from={INTRO_SCRIM.fadeFromOpacity}
          to={INTRO_SCRIM.panelOpacity}
        />
        <View
          style={{
            backgroundColor: introScrimColor(INTRO_SCRIM.panelOpacity),
            paddingHorizontal: space[6],
            paddingBottom: bottomReserve + space[4],
          }}
        >
          <View style={{ maxWidth: TEXT_MAX_WIDTH, gap: space[2] }}>
            <Text
              variant="largeTitle"
              accessibilityRole="header"
              maxFontSizeMultiplier={HEADLINE_MAX_SCALE}
              style={{ color: color.accentText.dark }}
            >
              {title}
            </Text>
            <Text variant="callout" style={{ color: color.onMedia.primary }}>
              {body}
            </Text>
          </View>
        </View>
      </View>
    </View>
  );
}

/** A vertical slate-ink gradient, `from` at the top to `to` at the bottom. */
export function ScrimFade({
  id,
  height,
  from,
  to,
}: {
  id: string;
  height: number;
  from: number;
  to: number;
}) {
  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{ height }}
    >
      <Svg width="100%" height="100%">
        <Defs>
          <LinearGradient id={id} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={INTRO_SCRIM.ink} stopOpacity={from} />
            <Stop offset="1" stopColor={INTRO_SCRIM.ink} stopOpacity={to} />
          </LinearGradient>
        </Defs>
        <Rect x="0" y="0" width="100%" height="100%" fill={`url(#${id})`} />
      </Svg>
    </View>
  );
}
