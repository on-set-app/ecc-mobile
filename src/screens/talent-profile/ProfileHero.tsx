import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { locationLabel } from '@/src/lib/location-labels';
import { Pressable, View, useWindowDimensions } from 'react-native';
import Animated, {
  interpolate,
  useAnimatedStyle,
  type SharedValue,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';

import { RatingStars, Tag, Text, pickInitials } from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { color, space } from '@/src/design/tokens';
import { TRUST_LADDER_MAX } from '@/src/shared/constants/trust';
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

const HERO_INITIALS_SIZE = 64;
const HERO_INITIALS_LINE = 90;

export function heroHeightFor(screenWidth: number, screenHeight: number): number {
  return Math.min(screenWidth / HERO_ASPECT_RATIO, screenHeight * HERO_MAX_HEIGHT_RATIO);
}

interface Props {
  readonly profile: TalentPublicView;
  readonly scrollY: SharedValue<number>;
  /**
   * Verified-credits total ("N projects") — the viewer screen passes its
   * credits.total; owner mode has no credits payload and passes null.
   */
  readonly creditsTotal?: number | null;
  /**
   * Owner mode makes the verification-ladder pill a link into
   * /verify-identity. A viewer looking at someone else's profile has
   * nothing to do there, so it stays plain text for them.
   */
  readonly mode?: 'owner' | 'viewer';
}

export function ProfileHero({
  profile,
  scrollY,
  creditsTotal = null,
  mode = 'viewer',
}: Props) {
  const { t, i18n } = useTranslation();
  const lang: 'en' | 'ar' = i18n.language === 'en' ? 'en' : 'ar';
  const theme = useTheme();
  const router = useRouter();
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
    locationLabel(profile.city, profile.governorate, lang),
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

      {/* Soft top scrim so the back pill / action stay legible over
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
          {profile.idVerifiedAt ? (
            // ON-SET Phase 6: an ID-verified talent gets the plain badge.
            // `profile.verified` is a different, weaker claim, so it does
            // not earn this one.
            <Tag
              label={t('explore.verified', { defaultValue: 'Verified' })}
              tone="success"
              size="sm"
            />
          ) : null}
          {/* The ladder is a progress reading, not an award: "2 of 4
              verified" tells a talent there are two steps left, which a
              "Verified 2/4" badge read as a green tick at a glance. In
              owner mode it is also the way into the verification screen —
              a progress signal you cannot act on is just noise. */}
          <TrustLadderPill
            count={profile.verifiedCount}
            onPress={
              mode === 'owner' ? () => router.push('/verify-identity') : undefined
            }
          />
        </View>
        {metaLine.length > 0 ? (
          // No uppercase/tracking: Arabic has no capitals, and letterSpacing
          // breaks its joining.
          <Text
            variant="label"
            weight="600"
            numberOfLines={1}
            style={{ color: 'rgba(255,255,255,0.85)' }}
          >
            {metaLine}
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
        {/* Phase 4 trust row: "N% recommended" (share of ≥4★ ratings, null
            below the min sample) + "N projects" (verified credits). Same
            identity block as the stars — social proof, not comp-card data. */}
        {profile.recommendPct !== null || (creditsTotal !== null && creditsTotal > 0) ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[2] }}>
            {profile.recommendPct !== null ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                {/* White, not green: green is reserved for verification. */}
                <ThumbsUpGlyph size={13} fill={color.onMedia.primary} />
                <Text
                  variant="caption"
                  weight="600"
                  compact
                  style={{ color: color.onMedia.primary }}
                >
                  {t('profile.header.recommended', {
                    defaultValue: '{{n}}% recommended',
                    n: profile.recommendPct,
                  })}
                </Text>
              </View>
            ) : null}
            {profile.recommendPct !== null && creditsTotal !== null && creditsTotal > 0 ? (
              <Text variant="caption" compact style={{ color: 'rgba(255,255,255,0.6)' }}>
                ·
              </Text>
            ) : null}
            {creditsTotal !== null && creditsTotal > 0 ? (
              <Text
                variant="caption"
                weight="600"
                compact
                style={{ color: 'rgba(255,255,255,0.85)' }}
              >
                {t('profile.header.projects', {
                  defaultValue: '{{count}} projects',
                  count: creditsTotal,
                })}
              </Text>
            ) : null}
          </View>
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

/**
 * Solid thumbs-up glyph for the recommendation stat. Symmetric shape —
 * no RTL mirroring needed (a thumbs-up reads the same in both directions).
 */
function ThumbsUpGlyph({ size, fill }: { size: number; fill: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M7 10.4 L10.8 3.2 C11 2.7 11.5 2.4 12 2.4 C13.3 2.4 14.3 3.4 14.3 4.7 L14.3 8.6 L19 8.6 C20.4 8.6 21.4 9.9 21.1 11.2 L19.6 18.6 C19.4 19.7 18.4 20.5 17.3 20.5 L7 20.5 Z M4.8 10.4 L2.6 10.4 L2.6 20.5 L4.8 20.5 Z"
        fill={fill}
      />
    </Svg>
  );
}

/**
 * Verification progress, and — for the profile's owner — the way into the
 * screen that moves it. Rendered as a Tag either way so the two modes look
 * identical; only the tap target differs.
 */
function TrustLadderPill({
  count,
  onPress,
}: {
  count: number;
  onPress?: () => void;
}) {
  const { t } = useTranslation();
  const label = t('trust.ladder', { n: count, max: TRUST_LADDER_MAX });

  if (!onPress) return <Tag label={label} tone="neutral" size="sm" />;

  return (
    <Pressable
      onPress={onPress}
      hitSlop={8}
      accessibilityRole="button"
      accessibilityLabel={t('trust.ladderA11y', {
        n: count,
        max: TRUST_LADDER_MAX,
      })}
    >
      <Tag label={label} tone="neutral" size="sm" />
    </Pressable>
  );
}

/** Letterform fallback when the talent has no photo yet. */
function InitialsFallback({ name }: { name: string }) {
  const theme = useTheme();
  // Shared with Avatar so the hero and every list row agree — including
  // skipping the Arabic definite article.
  const initials = pickInitials(name);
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
      {/* QA: violet at 50% on the dark slab was all but invisible. */}
      <Text
        variant="displayLg"
        weight="700"
        allowFontScaling={false}
        style={{ color: color.onMedia.primary, fontSize: HERO_INITIALS_SIZE, lineHeight: HERO_INITIALS_LINE }}
      >
        {initials}
      </Text>
    </View>
  );
}
