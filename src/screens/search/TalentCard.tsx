import { Image } from 'expo-image';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';

import { Avatar, Surface, Text } from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { radius, space } from '@/src/design/tokens';
import { isolate } from '@/src/lib/bidi';
import { governorateLabel } from '@/src/lib/location-labels';
import {
  ageBucketText,
  LINE_SEPARATOR,
  showsPhoto,
  talentCardA11yLabel,
  typeParts,
  type FailedPhoto,
  type TalentCardReel,
} from '@/src/lib/talent-card';
import { showsGuardianMark } from '@/src/lib/guardian-minors';
import { VerifiedCheck } from '@/src/screens/casting/CastingBits';
import type { TalentSearchRow } from '@/src/shared/dto/talent';
import type { TalentCategory } from '@/src/shared/enums';
import { useGuardianMinors } from '@/src/store/public-features';

// =============================================================================
// TalentCard — the design's talent tile on Talent search: a card holding the
// headshot (170 pt high in the two-column grid; 4:5 in one column at
// accessibility text sizes), then "Name, 25–34" with the verified mark, and
// "Actor · Cairo". The search row carries an age bucket, never an exact age,
// so the bucket stands where the design writes the age. No photo: the
// initials avatar on the chip fill. The card is one button with one spoken
// label (src/lib/talent-card.ts builds it). B7: a guardian-managed child's
// profile adds the "Guardian-managed" line while the guardian switch is on;
// never the guardian's name.
// =============================================================================

/** The design's tile photo height in the two-column grid. */
const GRID_PHOTO_HEIGHT = 170;
/** One column: a 4:5 portrait, width : height. */
const HEADSHOT_RATIO = 4 / 5;
/** Initials disc when the talent has no photo. */
const PLACEHOLDER_AVATAR_SIZE = 72;
const CARD_PADDING = 2 as const;
const NAME_TOP_GAP = 10;
const LINE_GAP = 2;
const VERIFIED_SIZE = 16;
const PHOTO_FADE_MS = 150;
const PRESSED_OPACITY = 0.85;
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
  const { category } = typeParts(input, t);
  // Word joiners keep an age range (20–24) on one line when the name wraps.
  const age = ageBucketText(row.ageBucket)?.replace('–', '\u2060–\u2060') ?? null;
  const gov = row.governorate.trim();
  const meta = [category, gov ? isolate(governorateLabel(gov, lang)) : null].filter(Boolean).join(LINE_SEPARATOR);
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
      <Surface padding={CARD_PADDING} radiusKey="tile" style={{ flex: 1 }}>
        <View
          style={[
            singleColumn ? { aspectRatio: HEADSHOT_RATIO } : { height: GRID_PHOTO_HEIGHT },
            {
              borderRadius: radius.media,
              overflow: 'hidden',
              backgroundColor: theme.chip,
              alignItems: 'center',
              justifyContent: 'center',
            },
          ]}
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
        </View>
        <View
          style={{
            paddingTop: NAME_TOP_GAP,
            paddingHorizontal: space[1],
            paddingBottom: space[2],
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
              {age ? t('profile.nameAge', { name: isolate(row.displayName), age }) : row.displayName}
            </Text>
            {row.verified ? <VerifiedCheck size={VERIFIED_SIZE} /> : null}
          </View>
          {meta ? (
            <Text variant="footnote" tone="secondary" numberOfLines={singleColumn ? undefined : 1}>
              {meta}
            </Text>
          ) : null}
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
