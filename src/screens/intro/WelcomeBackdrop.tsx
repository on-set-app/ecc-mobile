import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { StyleSheet, View, type ImageSourcePropType } from 'react-native';
import Svg, { Defs, Image as SvgImage, LinearGradient as SvgGradient, Mask, Rect, Stop } from 'react-native-svg';

import { useAccessibilitySettings } from '@/hooks/use-accessibility-settings';
import { DriftView } from '@/src/design/components';
import { WELCOME_MEDIA } from '@/src/design/intro-scrim';

// =============================================================================
// Welcome's backdrop (src/design/intro-scrim.ts has the layers): the glow
// ground, one drifting photo per slide, the glow again over the photos, and
// the scrim. All decorative and hidden from screen readers: VoiceOver reads
// the panel. Motion — the photo's drift and the glow's slow play — stops
// under the system Reduce Motion setting.
// =============================================================================

const GLOW = require('@/assets/images/welcome-glow.webp');
const GLOW_STILL = require('@/assets/images/welcome-glow-still.webp');

const SCRIM_COLORS = WELCOME_MEDIA.scrim.map((stop) => stop.color) as unknown as readonly [
  string,
  string,
  ...string[],
];
const SCRIM_LOCATIONS = WELCOME_MEDIA.scrim.map((stop) => stop.offset) as unknown as readonly [
  number,
  number,
  ...number[],
];

/**
 * The amber glow texture over the whole screen: as the ground under the
 * photos, or screen-blended over them (`over`).
 */
export function WelcomeGlow({ over = false }: { over?: boolean }) {
  const allowed = !useAccessibilitySettings().reduceMotion;
  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[
        StyleSheet.absoluteFill,
        over ? { opacity: WELCOME_MEDIA.glowOpacity, mixBlendMode: 'screen' } : null,
      ]}
    >
      <Image
        source={allowed ? GLOW : GLOW_STILL}
        autoplay={allowed}
        contentFit="cover"
        style={StyleSheet.absoluteFill}
        accessible={false}
      />
    </View>
  );
}

/** The dark warm gradient between the photos and the top row and panel. */
export function WelcomeScrim() {
  return (
    <LinearGradient
      pointerEvents="none"
      colors={SCRIM_COLORS}
      locations={SCRIM_LOCATIONS}
      style={StyleSheet.absoluteFill}
    />
  );
}

interface PhotoProps {
  /** Unique per slide: names the mask inside its SVG. */
  id: string;
  photo: ImageSourcePropType;
  /** The page: the screen's size. */
  width: number;
  height: number;
}

/**
 * One slide's photo: the top of the page, cover-fit, fading out toward its
 * foot so the ground shows through, drifting slowly. The page is otherwise
 * clear: the glow ground behind the pager shows below it.
 */
export function WelcomePhoto({ id, photo, width, height }: PhotoProps) {
  const { heightRatio, opacity, fadeFrom, fadeTo } = WELCOME_MEDIA.photo;
  const boxHeight = Math.round(height * heightRatio);
  return (
    <View style={{ width, height, overflow: 'hidden' }}>
      <DriftView style={{ width, height: boxHeight, opacity }}>
        <Svg width={width} height={boxHeight}>
          <Defs>
            <SvgGradient id={`${id}Fade`} x1="0" y1="0" x2="0" y2="1">
              <Stop offset={fadeFrom} stopColor="#FFFFFF" stopOpacity={1} />
              <Stop offset={fadeTo} stopColor="#FFFFFF" stopOpacity={0} />
            </SvgGradient>
            <Mask id={`${id}Mask`} x="0" y="0" width={width} height={boxHeight} maskUnits="userSpaceOnUse">
              <Rect x="0" y="0" width={width} height={boxHeight} fill={`url(#${id}Fade)`} />
            </Mask>
          </Defs>
          <SvgImage
            href={photo}
            x="0"
            y="0"
            width={width}
            height={boxHeight}
            preserveAspectRatio="xMidYMid slice"
            mask={`url(#${id}Mask)`}
          />
        </Svg>
      </DriftView>
    </View>
  );
}
