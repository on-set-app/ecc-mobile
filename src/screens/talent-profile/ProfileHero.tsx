import { Image } from 'expo-image';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import { Tag, Text, VerifiedMark } from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { MIN_TOUCH_TARGET, radius, space } from '@/src/design/tokens';
import type { TalentPublicView } from '@/src/shared/dto/talent';

import { HEADSHOT_ASPECT_RATIO } from './constants';
import { leadLine, trustLine } from './profile-lines';

// =============================================================================
// ProfileHero — the comp card's top: headshot, name, one lead line.
// -----------------------------------------------------------------------------
// ON-SET 2 (P-01 / P-08): faces lead. The headshot sits at 4:5 on the paper
// canvas (media corners 12), the name follows in title 1 with the green
// check beside it when ON-SET verified the ID, then ONE lead line ("Actor ·
// Cairo · 32") and ONE honest trust sentence ("3 of 4 checks done · rated
// 4.8 by 3"). No dark gradient, no giant initials, no stat pills.
//
// With no photo the frame is a neutral placeholder (chip ground, a quiet
// person glyph), never a decorative gradient.
// =============================================================================

interface Props {
  readonly profile: TalentPublicView;
  /** The trust sentence opens the Trust checks sheet (P-12). */
  readonly onTrustPress?: () => void;
  /** Tap the headshot (opens the media viewer). */
  readonly onOpenPhoto?: () => void;
}

export function ProfileHero({ profile, onTrustPress, onOpenPhoto }: Props) {
  const { t, i18n } = useTranslation();
  const lang: 'en' | 'ar' = i18n.language === 'en' ? 'en' : 'ar';
  const theme = useTheme(lang);

  const heroSource = profile.primaryPhotoUrl ?? profile.media.find((m) => m.kind === 'IMAGE')?.url ?? null;
  const lead = leadLine(profile, t, lang);
  const trust = trustLine(profile, t);

  const frame = (
    <View
      style={{
        width: '100%',
        aspectRatio: HEADSHOT_ASPECT_RATIO,
        borderRadius: radius.md,
        overflow: 'hidden',
        backgroundColor: theme.chip,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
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
        <PersonGlyph color={theme.text.tertiary} />
      )}
    </View>
  );

  const photoLabel = heroSource
    ? t('profile.headshotA11y', { name: profile.displayName })
    : t('profile.noHeadshot');

  return (
    <View style={{ gap: space[4] }}>
      {heroSource && onOpenPhoto ? (
        <Pressable
          onPress={onOpenPhoto}
          accessibilityRole="imagebutton"
          accessibilityLabel={photoLabel}
          style={({ pressed }) => ({ opacity: pressed ? 0.9 : 1 })}
        >
          {frame}
        </Pressable>
      ) : (
        <View accessible accessibilityRole="image" accessibilityLabel={photoLabel}>
          {frame}
        </View>
      )}

      <View style={{ gap: space[1] }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[2] }}>
          <Text variant="title1" accessibilityRole="header" style={{ flexShrink: 1 }}>
            {profile.displayName}
          </Text>
          {/* ON-SET Phase 6: only an ID check earns the mark. `verified` is
              a weaker claim and does not. */}
          {profile.idVerifiedAt ? <VerifiedMark /> : null}
        </View>
        {/* Talent referral program (contract §6): three verified invitees. */}
        {profile.foundingTalent ? <Tag label={t('referral.foundingTalent')} alignSelf="flex-start" /> : null}
        {lead.length > 0 ? (
          <Text variant="callout" tone="secondary">
            {lead}
          </Text>
        ) : null}
        {onTrustPress ? (
          <Pressable
            onPress={onTrustPress}
            accessibilityRole="button"
            accessibilityLabel={t('profile.trustChecks.openA11y', { summary: trust })}
            style={({ pressed }) => ({
              minHeight: MIN_TOUCH_TARGET,
              justifyContent: 'center',
              alignSelf: 'flex-start',
              opacity: pressed ? 0.6 : 1,
            })}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[1] }}>
              <Text variant="footnote" tone="secondary">
                {trust}
              </Text>
              <DisclosureGlyph color={theme.text.tertiary} rtl={lang !== 'en'} />
            </View>
          </Pressable>
        ) : (
          <Text variant="footnote" tone="secondary">
            {trust}
          </Text>
        )}
      </View>
    </View>
  );
}

/** Small chevron telling the trust line opens something. */
function DisclosureGlyph({ color, rtl }: { color: string; rtl: boolean }) {
  return (
    <View style={rtl ? { transform: [{ scaleX: -1 }] } : undefined}>
      <Svg width={6} height={10} viewBox="0 0 8 14">
        <Path d="M1 1l6 6-6 6" stroke={color} strokeWidth={2} fill="none" strokeLinecap="round" strokeLinejoin="round" />
      </Svg>
    </View>
  );
}

/** Quiet head-and-shoulders mark for the empty headshot frame. */
function PersonGlyph({ color }: { color: string }) {
  return (
    <Svg width={72} height={72} viewBox="0 0 24 24" fill="none">
      <Circle cx={12} cy={8.5} r={3.6} stroke={color} strokeWidth={1.4} />
      <Path
        d="M4.8 19.5c1.1-3.4 3.9-5.3 7.2-5.3s6.1 1.9 7.2 5.3"
        stroke={color}
        strokeWidth={1.4}
        strokeLinecap="round"
      />
    </Svg>
  );
}
