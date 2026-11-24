import FontAwesome6 from '@expo/vector-icons/FontAwesome6';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { RATING_MAX_SCORE } from '@/src/shared/dto/rating';

import { color } from '../tokens';
import { useTheme } from '../theme';
import { Text } from './Text';
import { useIsRtl } from '../../i18n/layout-direction-context';

// =============================================================================
// RatingStars — read-only star row for reputation display.
// -----------------------------------------------------------------------------
// Fractional values render a half star (4.3 → 4.5 visual, standard
// round-to-half). `count` appends "(12)" so list rows and profile heros can
// show sample size next to the average. The row direction follows the
// layout direction automatically (flexDirection: 'row' flips under RTL);
// the half-star glyph is mirrored manually since fonts don't auto-flip.
// =============================================================================

const STAR_SIZE_PX = { sm: 12, md: 16 } as const;

// Fixed overlay palette for the onMedia variant — rendered over photo
// scrims where theme tones (dark ink in light scheme) would be illegible.
// Filled stars use the lifted dark-scheme accent, which is tuned for
// near-black surfaces.
const ON_MEDIA_FILLED = color.accent.dark;
const ON_MEDIA_EMPTY = color.onMedia.faint;
const ON_MEDIA_COUNT = color.onMedia.secondary;

type StarGlyph = 'full' | 'half' | 'empty';

interface Props {
  /** Average score, 0–5; fractional values allowed. */
  readonly value: number;
  /** Rating sample size — renders "(12)" after the stars when provided. */
  readonly count?: number | null;
  readonly size?: keyof typeof STAR_SIZE_PX;
  /** Render over a photo/scrim (hero overlays) with fixed light-on-dark colors. */
  readonly onMedia?: boolean;
}

function glyphFor(roundedValue: number, starIndex: number): StarGlyph {
  if (roundedValue >= starIndex) return 'full';
  if (roundedValue >= starIndex - 0.5) return 'half';
  return 'empty';
}

export function RatingStars({ value, count, size = 'md', onMedia = false }: Props) {
  const { t } = useTranslation();
  const theme = useTheme();
  const isRtl = useIsRtl();
  const px = STAR_SIZE_PX[size];
  // Amber as an icon on a ground is `accentText`; the raw fill fails contrast.
  const filledColor = onMedia ? ON_MEDIA_FILLED : theme.accentText;
  const emptyColor = onMedia ? ON_MEDIA_EMPTY : theme.text.tertiary;
  // Round to the nearest half so 4.3 renders 4.5 and 4.1 renders 4.0.
  const rounded = Math.round(value * 2) / 2;

  const a11yLabel =
    count !== undefined && count !== null
      ? t('rating.starsWithCountA11y', { value: rounded, count })
      : t('rating.starsA11y', { value: rounded });

  return (
    <View
      accessible
      accessibilityLabel={a11yLabel}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}
    >
      {Array.from({ length: RATING_MAX_SCORE }, (_, i) => {
        const glyph = glyphFor(rounded, i + 1);
        return (
          <FontAwesome6
            key={i}
            name={(glyph === 'half' ? 'star-half-stroke' : 'star') as never}
            solid={glyph !== 'empty'}
            size={px}
            color={glyph === 'empty' ? emptyColor : filledColor}
            // The half-star glyph fills its left half; mirror it in RTL so
            // the filled half stays on the reading-start side.
            style={
              glyph === 'half' && isRtl
                ? { transform: [{ scaleX: -1 }] }
                : undefined
            }
          />
        );
      })}
      {count !== undefined && count !== null ? (
        <Text
          variant={size === 'sm' ? 'footnote' : 'subhead'}
          tone="secondary"
          tabular
          compact
          style={onMedia ? { color: ON_MEDIA_COUNT } : undefined}
        >
          ({count})
        </Text>
      ) : null}
    </View>
  );
}
