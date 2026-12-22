import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';

import { Text } from '@/src/design/components';
import { ChevronDownGlyph } from '@/src/design/icons/glyphs';
import { useTheme } from '@/src/design/theme';
import { MIN_TOUCH_TARGET, radius, space } from '@/src/design/tokens';
import { toLocaleChoice } from '@/src/i18n/direction';
import {
  availabilityTone,
  type AvailabilityTone,
  type ProfileAvailability,
} from '@/src/lib/profile-view-model';

import { availabilityLabel } from './profile-words';

// =============================================================================
// AvailabilityPill — the work status under the name (ProfileOverview and
// ProducerHero boards): "Open to work" (green), "Limited availability"
// (amber-soft), "Not available" (neutral), with the day they are open
// from when one is set. A solid pill inside the page, never glass.
//   owner     tappable: opens the availability editor.
//   producer  read-only (and the preview).
// =============================================================================

const DOT_SIZE = 8;
const PILL_MIN_HEIGHT = 36;
// Vertical room so large text grows the pill instead of clipping.
const PILL_PADDING_VERTICAL = space[1] + 2;
const CHEVRON_SIZE = 16;

function toneColors(
  theme: ReturnType<typeof useTheme>,
  tone: AvailabilityTone,
): { bg: string; ink: string; dot: string } {
  switch (tone) {
    case 'success':
      return { bg: theme.successSoft, ink: theme.successInk, dot: theme.success };
    case 'warning':
      return { bg: theme.warningSoft, ink: theme.warningInk, dot: theme.warning };
    default:
      return { bg: theme.chip, ink: theme.text.primary, dot: theme.text.secondary };
  }
}

interface Props {
  readonly availability: ProfileAvailability;
  /** Owner: opens the editor. Absent: read-only. */
  readonly onPress?: () => void;
}

export function AvailabilityPill({ availability, onPress }: Props) {
  const { t, i18n } = useTranslation();
  const lang = toLocaleChoice(i18n.language);
  const theme = useTheme(lang);
  const label = availabilityLabel(t, availability, lang);
  const colors = toneColors(theme, availabilityTone(availability.status));

  const content = (
    <>
      <View style={{ width: DOT_SIZE, height: DOT_SIZE, borderRadius: DOT_SIZE / 2, backgroundColor: colors.dot }} />
      <Text variant="subhead" weight="600" style={{ color: colors.ink }}>
        {label}
      </Text>
      {onPress ? <ChevronDownGlyph size={CHEVRON_SIZE} color={colors.ink} /> : null}
    </>
  );
  const pillStyle = {
    minHeight: PILL_MIN_HEIGHT,
    paddingVertical: PILL_PADDING_VERTICAL,
    paddingHorizontal: space[3],
    borderRadius: radius.pill,
    backgroundColor: colors.bg,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[1] + 2,
  } as const;

  if (!onPress) {
    return (
      <View accessible accessibilityLabel={t('profile.availability.a11y', { status: label })} style={pillStyle}>
        {content}
      </View>
    );
  }

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={t('profile.availability.a11y', { status: label })}
      accessibilityHint={t('profile.availability.changeHint')}
      hitSlop={(MIN_TOUCH_TARGET - PILL_MIN_HEIGHT) / 2}
      style={({ pressed }) => [pillStyle, { opacity: pressed ? 0.7 : 1 }]}
    >
      {content}
    </Pressable>
  );
}
