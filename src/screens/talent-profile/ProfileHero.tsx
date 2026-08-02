import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useTranslation } from 'react-i18next';
import { View, useWindowDimensions } from 'react-native';
import Animated, {
  interpolate,
  useAnimatedStyle,
  type SharedValue,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { RatingStars, Tag, Text } from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { color, space } from '@/src/design/tokens';
import type { TalentPublicView } from '@/src/shared/dto/talent';

import {
  HERO_ASPECT_RATIO,
  HERO_MAX_HEIGHT_RATIO,
  HERO_TITLE_FADE_END_RATIO,
  HERO_TITLE_FADE_START_RATIO,
} from './constants';

// =============================================================================
// ProfileHero — cinematic full-bleed portrait with identity overlay.
// -----------------------------------------------------------------------------
// - Full-width 3:4 portrait (clamped to 62% of screen height), parallax
//   translate on scroll + scale-stretch on overscroll.
// - Dark gradient over the bottom third carries the identity block: name,
//   verified tag, category · city · age meta line.
// - Identity fades out as the user scrolls; TalentProfileView crossfades
//   a compact flat title bar in its place. The fixed back/action controls
//   also live in TalentProfileView so they survive the hero scrolling away.
// - Video hero (muted looping self-tape) is a planned follow-up: it slots
//   in behind the same gradient + overlay without layout changes.
// =============================================================================

export function heroHeightFor(screenWidth: number, screenHeight: number): number {
  return Math.min(screenWidth / HERO_ASPECT_RATIO, screenHeight * HERO_MAX_HEIGHT_RATIO);
}

interface Props {
  readonly profile: TalentPublicView;
  readonly scrollY: SharedValue<number>;
}

export function ProfileHero({ profile, scrollY }: Props) {
  const { t } = useTranslation();
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const heroHeight = heroHeightFor(width, height);

  // Parallax: content scrolls at full speed, the image at ~40% — plus a
  // scale-stretch anchored to the top on pull-down (iOS rubber-band).
  const imageStyle = useAnimatedStyle(() => ({
    transform: [
      {
        translateY: interpolate(
          scrollY.value,
          [-heroHeight, 0, heroHeight],
          [-heroHeight / 2, 0, heroHeight * 0.4],
          'clamp',
        ),
      },
      {
        scale: interpolate(scrollY.value, [-heroHeight, 0], [1.6, 1], 'clamp'),
      },
    ],
  }));

  // Identity block fades out over the mid-scroll band (the compact bar
  // fades in over the same band — see TalentProfileView).
  const identityStyle = useAnimatedStyle(() => ({
    opacity: interpolate(
      scrollY.value,
      [heroHeight * HERO_TITLE_FADE_START_RATIO, heroHeight * HERO_TITLE_FADE_END_RATIO],
      [1, 0],
      'clamp',
    ),
  }));

  const heroSource = profile.primaryPhotoUrl ?? profile.media[0]?.url ?? null;

  const metaLine = [
    profile.categories[0]
      ? t(`projects.role.categoryOptions.${profile.categories[0]}`, {
          defaultValue: profile.categories[0],
        })
      : null,
    profile.city ?? profile.governorate,
    profile.age !== null ? String(profile.age) : profile.ageBucket,
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <View style={{ height: heroHeight, overflow: 'hidden' }}>
      <Animated.View style={[{ position: 'absolute', top: 0, left: 0, right: 0, height: heroHeight }, imageStyle]}>
        {heroSource ? (
          <Image
            source={{ uri: heroSource }}
            style={{ width: '100%', height: '100%' }}
            contentFit="cover"
            cachePolicy="memory-disk"
            transition={200}
            accessibilityIgnoresInvertColors
          />
        ) : (
          <InitialsFallback name={profile.displayName} />
        )}
      </Animated.View>

      {/* Bottom-third gradient carrying the identity block. */}
      <LinearGradient
        colors={['transparent', 'rgba(0,0,0,0.35)', 'rgba(0,0,0,0.78)']}
        locations={[0, 0.55, 1]}
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          bottom: 0,
          height: heroHeight * 0.55,
        }}
        pointerEvents="none"
      />

      {/* Soft top scrim so the back chevron / action stay legible over
          bright photos. */}
      <LinearGradient
        colors={['rgba(0,0,0,0.45)', 'transparent']}
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          top: 0,
          height: insets.top + 56,
        }}
        pointerEvents="none"
      />

      <Animated.View
        style={[
          {
            position: 'absolute',
            left: 0,
            right: 0,
            bottom: 0,
            paddingHorizontal: space[5],
            paddingBottom: space[4],
            gap: 4,
          },
          identityStyle,
        ]}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[2], flexWrap: 'wrap' }}>
          <Text variant="h1" weight="700" style={{ color: '#FFFFFF', flexShrink: 1 }} numberOfLines={2}>
            {profile.displayName}
          </Text>
          {profile.verified ? (
            <Tag
              label={t('explore.verified', { defaultValue: 'Verified' })}
              tone="success"
              size="sm"
            />
          ) : null}
        </View>
        {metaLine.length > 0 ? (
          <Text
            variant="label"
            weight="600"
            numberOfLines={1}
            style={{ color: 'rgba(255,255,255,0.85)', letterSpacing: 0.8 }}
          >
            {metaLine.toUpperCase()}
          </Text>
        ) : null}
        {/* Reputation — sits with the identity block (name / verified /
            meta) because a rating is a trust signal, not a comp-card stat.
            Hidden until the first rating lands (avg is null at count 0). */}
        {profile.ratingCount > 0 && profile.ratingAvg !== null ? (
          <RatingStars
            value={profile.ratingAvg}
            count={profile.ratingCount}
            size="sm"
            onMedia
          />
        ) : null}
      </Animated.View>

      {/* Hairline separating hero from the stats bar in light theme. */}
      <View
        pointerEvents="none"
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          bottom: 0,
          height: 1,
          backgroundColor: theme.border,
          opacity: 0.4,
        }}
      />
    </View>
  );
}

/** Letterform fallback when the talent has no photo yet. */
function InitialsFallback({ name }: { name: string }) {
  const theme = useTheme();
  const initials = name
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part.charAt(0))
    .join('')
    .toUpperCase();
  return (
    <View
      style={{
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
        // On-media slab behind white identity text — stays dark in both
        // schemes; cool ink from the ON-SET neutrals (was warm gold-era).
        backgroundColor: theme.scheme === 'dark' ? color.surface.dark : color.chip.dark,
      }}
    >
      <Text variant="displayLg" weight="700" style={{ color: theme.accent, opacity: 0.5 }}>
        {initials}
      </Text>
    </View>
  );
}
