import FontAwesome6 from '@expo/vector-icons/FontAwesome6';
import { Image } from 'expo-image';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { Avatar, Surface, Text } from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { color, radius, space } from '@/src/design/tokens';
import {
  cardRating,
  LINE_SEPARATOR,
  placeLine,
  reelBadge,
  showsPhoto,
  TALENT_GRID_COLUMNS,
  talentCardA11yLabel,
  typeLine,
  typeParts,
  type FailedPhoto,
  type CardRating,
  type ReelBadge,
  type TalentCardReel,
  type TypeParts,
} from '@/src/lib/talent-card';
import { showsGuardianMark } from '@/src/lib/guardian-minors';
import { VerifiedCheck } from '@/src/screens/casting/CastingBits';
import type { TalentSearchRow } from '@/src/shared/dto/talent';
import type { TalentCategory } from '@/src/shared/enums';
import { useGuardianMinors } from '@/src/store/public-features';

// =============================================================================
// TalentCard — "Talent card — A" (round 4 E2): a white card holding a tall
// 4:5 headshot, a reel badge on the photo when the talent has a reel, then
// the name with the verified mark, "Actor · 25–34" and "Cairo · Active
// today · ★ 4.8 (3)" (the rating once the talent has one). No reel: the photo alone, nothing greyed out. No photo: the
// initials avatar on the chip fill. The card is one button with one spoken
// label (src/lib/talent-card.ts builds every line). B7: a guardian-managed
// child's profile adds the "Guardian-managed" line while the guardian
// switch is on; never the guardian's name.
// =============================================================================

/** Headshot frame, width : height (4:5 portrait). */
const HEADSHOT_RATIO = 4 / 5;
/** Initials disc when the talent has no photo. */
const PLACEHOLDER_AVATAR_SIZE = 72;
/** Card padding around the photo: concentric with radius lg (16) − md (12). */
const CARD_PADDING = 1 as const;
/** Gap above the name (mockup 10pt): between space[2] and space[3]. */
const NAME_TOP_GAP = 10;
/** Gap between the name and the two meta lines. */
const LINE_GAP = 2;
const VERIFIED_SIZE = 16;
const PLAY_GLYPH_SIZE = 12;
const PHOTO_FADE_MS = 150;
const PRESSED_OPACITY = 0.85;
/** The rating star, at footnote size (RatingStars' small star). */
const RATING_STAR_SIZE = 12;
const RATING_STAR_GAP = 2;
/** In the two-column grid a long name may take two lines, never more. */
const GRID_NAME_LINES = 2;

interface Props {
  readonly row: TalentSearchRow;
  /** The talent's reel, or null when there is none (or none was sent). */
  readonly reel: TalentCardReel | null;
  /** The applied category filter, so the card names the matching type. */
  readonly filterCategory?: TalentCategory;
  readonly width: number;
  /** One column (accessibility text sizes): the lines wrap instead of cutting. */
  readonly singleColumn: boolean;
  readonly onPress: () => void;
}

export function TalentCard({ row, reel, filterCategory, width, singleColumn, onPress }: Props) {
  const { t, i18n } = useTranslation();
  const lang: 'en' | 'ar' = i18n.language === 'en' ? 'en' : 'ar';
  const theme = useTheme(lang);
  const input = { row, reel, filterCategory };
  const type = typeLine(input, t);
  const place = placeLine(input, t, lang);
  const badge = reelBadge(reel);
  const rating = cardRating(row, singleColumn ? 1 : TALENT_GRID_COLUMNS);
  // A photo URL that fails (404, expired) falls back to the initials, the
  // same as no photo. Tied to row id + URL, so a recycled cell retries.
  const [failedPhoto, setFailedPhoto] = useState<FailedPhoto | null>(null);
  const photoUrl = row.primaryPhotoUrl;
  const guardianLine = showsGuardianMark(row, useGuardianMinors()) ? t('guardian.mark') : null;
  const a11yLabel = talentCardA11yLabel(input, t, lang);

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={guardianLine ? `${a11yLabel}, ${guardianLine}` : a11yLabel}
      style={({ pressed }) => ({ width, opacity: pressed ? PRESSED_OPACITY : 1 })}
    >
      <Surface padding={CARD_PADDING} style={{ flex: 1 }}>
        <View
          style={{
            aspectRatio: HEADSHOT_RATIO,
            borderRadius: radius.md,
            overflow: 'hidden',
            backgroundColor: theme.chip,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          {showsPhoto(row.id, photoUrl, failedPhoto) ? (
            <Image
              source={{ uri: photoUrl }}
              style={{ width: '100%', height: '100%' }}
              contentFit="cover"
              cachePolicy="memory-disk"
              recyclingKey={row.id}
              transition={PHOTO_FADE_MS}
              onError={() => {
                if (photoUrl) setFailedPhoto({ rowId: row.id, url: photoUrl });
              }}
            />
          ) : (
            <Avatar name={row.displayName} size={PLACEHOLDER_AVATAR_SIZE} />
          )}
          {badge ? <ReelBadgeView badge={badge} /> : null}
        </View>
        <View
          style={{
            paddingTop: NAME_TOP_GAP,
            paddingHorizontal: space[2],
            paddingBottom: space[3],
            gap: LINE_GAP,
          }}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[1] }}>
            <Text
              variant="headline"
              uiDirection
              numberOfLines={singleColumn ? undefined : GRID_NAME_LINES}
              style={{ flexShrink: 1 }}
            >
              {row.displayName}
            </Text>
            {row.verified ? <VerifiedCheck size={VERIFIED_SIZE} /> : null}
          </View>
          {singleColumn ? (
            type ? (
              <Text variant="footnote" tone="secondary">
                {type}
              </Text>
            ) : null
          ) : (
            <GridTypeLine parts={typeParts(input, t)} />
          )}
          <PlaceLine place={place} rating={rating} />
          {guardianLine ? (
            <Text variant="footnote" tone="secondary" numberOfLines={singleColumn ? undefined : 1}>
              {guardianLine}
            </Text>
          ) : null}
        </View>
      </Surface>
    </Pressable>
  );
}

/**
 * "Content Creator / UGC · 25–34" on one line in the grid: the type takes
 * the ellipsis, the age never does. Three runs in a row rather than one
 * string, so the row's own direction orders them (type at the start in both
 * languages) and no bidi run can move the separator.
 */
function GridTypeLine({ parts }: { parts: TypeParts }) {
  const { category, age } = parts;
  if (!category && !age) return null;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: space[1] }}>
      {category ? (
        <Text variant="footnote" tone="secondary" numberOfLines={1} style={{ flexShrink: 1 }}>
          {category}
        </Text>
      ) : null}
      {category && age ? (
        <Text variant="footnote" tone="secondary" style={{ flexShrink: 0 }}>
          {LINE_SEPARATOR.trim()}
        </Text>
      ) : null}
      {age ? (
        <Text variant="footnote" tone="secondary" numberOfLines={1} style={{ flexShrink: 0 }}>
          {age}
        </Text>
      ) : null}
    </View>
  );
}

/**
 * "Cairo · Active today · ★ 4.8 (3)" on one line: the place takes the
 * ellipsis, the rating never does. The star is decoration (the card's
 * spoken label says "rated 4.8 by 3"); it is tertiary ink like the line,
 * not amber, which is kept for actions.
 */
function PlaceLine({ place, rating }: { place: string | null; rating: CardRating | null }) {
  const theme = useTheme();
  if (!place && !rating) return null;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[1] }}>
      {place ? (
        <Text variant="footnote" tone="tertiary" numberOfLines={1} style={{ flexShrink: 1 }}>
          {place}
        </Text>
      ) : null}
      {place && rating ? (
        <Text variant="footnote" tone="tertiary" style={{ flexShrink: 0 }}>
          {LINE_SEPARATOR.trim()}
        </Text>
      ) : null}
      {rating ? (
        <View
          style={{ flexDirection: 'row', alignItems: 'center', gap: RATING_STAR_GAP, flexShrink: 0 }}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          <FontAwesome6
            name={'star' as never}
            solid
            size={RATING_STAR_SIZE}
            color={theme.text.tertiary}
          />
          <Text variant="footnote" tone="tertiary" tabular numberOfLines={1}>
            {rating.text}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

/**
 * "▶ Reel 0:48" on a dark pill at the photo's bottom start. Part of the
 * card's button (its words are in the card's label), so not focusable.
 */
function ReelBadgeView({ badge }: { badge: ReelBadge }) {
  const { t } = useTranslation();
  return (
    <View
      pointerEvents="none"
      style={{
        position: 'absolute',
        bottom: space[2],
        start: space[2],
        flexDirection: 'row',
        alignItems: 'center',
        gap: space[1],
        paddingVertical: space[1],
        paddingHorizontal: space[2],
        borderRadius: radius.pill,
        backgroundColor: color.scrim.overlay,
      }}
    >
      {/* Media controls keep their direction in RTL: play points right. */}
      <Svg width={PLAY_GLYPH_SIZE} height={PLAY_GLYPH_SIZE} viewBox="0 0 24 24" fill="none">
        <Path d="M8 5.5v13l11-6.5z" fill={color.onMedia.primary} />
      </Svg>
      <Text variant="caption" compact numberOfLines={1} style={{ color: color.onMedia.primary }}>
        {t('discover.card.reel')}
      </Text>
      {badge.duration ? (
        // Timecode: slate data, set in the mono slate style.
        <Text variant="slate" compact style={{ color: color.onMedia.primary }}>
          {badge.duration}
        </Text>
      ) : null}
    </View>
  );
}
