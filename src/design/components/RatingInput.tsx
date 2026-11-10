import FontAwesome6 from '@expo/vector-icons/FontAwesome6';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';

import { RATING_MAX_SCORE, RATING_MIN_SCORE } from '@/src/shared/dto/rating';

import { MIN_TOUCH_TARGET } from '../tokens';
import { useTheme } from '../theme';

// =============================================================================
// RatingInput — interactive 1–5 star picker (controlled).
// -----------------------------------------------------------------------------
// Tap a star to set the score; taps are whole-star only (no half scores on
// input — the backend accepts integers 1–5). Star order follows the layout
// direction automatically via flexDirection: 'row'.
// =============================================================================

const STAR_ICON_SIZE = 28;

interface Props {
  /** Current score; 0 (or anything < RATING_MIN_SCORE) renders all-empty. */
  readonly value: number;
  readonly onChange: (score: number) => void;
  readonly disabled?: boolean;
}

export function RatingInput({ value, onChange, disabled = false }: Props) {
  const { t } = useTranslation();
  const theme = useTheme();

  return (
    <View
      accessibilityRole="radiogroup"
      style={{ flexDirection: 'row', alignItems: 'center' }}
    >
      {Array.from({ length: RATING_MAX_SCORE }, (_, i) => {
        const score = i + RATING_MIN_SCORE;
        const filled = value >= score;
        return (
          <Pressable
            key={score}
            onPress={() => onChange(score)}
            disabled={disabled}
            accessibilityRole="radio"
            accessibilityLabel={t('rating.starInputA11y', { score })}
            accessibilityState={{ selected: value === score, disabled }}
            style={{
              // Each star is its own 48 pt target, touching its neighbours.
              width: MIN_TOUCH_TARGET,
              height: MIN_TOUCH_TARGET,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <FontAwesome6
              name={'star' as never}
              solid={filled}
              size={STAR_ICON_SIZE}
              // Disabled is a colour swap, never an opacity fade.
              color={filled ? (disabled ? theme.text.secondary : theme.accentText) : theme.borderControl}
            />
          </Pressable>
        );
      })}
    </View>
  );
}
