import { StyleSheet, View, type ViewStyle } from 'react-native';

import { useTheme } from '../theme';
import { radius, space } from '../tokens';
import { Text } from './Text';

// =============================================================================
// Tag — universal pill/badge/chip primitive.
// -----------------------------------------------------------------------------
// One source of truth for every "small label inside a colored capsule"
// pattern in the app: status badges, pay pills, location chips, filter
// chips, role meta tags, etc.
//
// Centering is handled INSIDE this component — text uses the design
// `Text` with `compact` so the bounding box hugs the glyph and
// `alignItems: 'center' + justifyContent: 'center'` produces TRUE optical
// centering instead of "centered around empty space" (the symptom we
// fought repeatedly because Cairo's lineHeight ≥ fontSize × 1.25 makes
// flex-centering of normal Text put the glyph above the visual middle).
//
// Tone is selected from the existing semantic palette so Tags inherit
// the same color rules as anything else in the design system. New tones
// added later land here ONCE and propagate everywhere a Tag is used.
//
// =============================================================================

export type TagTone =
  | 'neutral' /* default — soft glass background, secondary ink */
  | 'accent' /* gold-on-soft-gold — for PAID, "live", primary highlights */
  | 'success' /* verified-green ink */
  | 'danger' /* error/rejected — danger-tinted ink */
  | 'warning'; /* warn ink — pending, attention */

export type TagSize = 'sm' | 'md';

export interface TagProps {
  label: string;
  /** Optional leading glyph rendered before the label. Single string only. */
  icon?: string;
  tone?: TagTone;
  size?: TagSize;
  /** Pin the tag to start of its parent (default behavior in row layouts). */
  alignSelf?: ViewStyle['alignSelf'];
}

interface TonePalette {
  bg: string;
  border: string;
  ink: string;
  borderWidth: number;
}

function usePalette(tone: TagTone): TonePalette {
  const theme = useTheme();
  switch (tone) {
    case 'accent':
      return {
        bg: theme.accentSoft,
        border: theme.accent,
        ink: theme.accent,
        borderWidth: StyleSheet.hairlineWidth,
      };
    case 'success':
      return {
        bg: theme.glass,
        border: theme.glassBorder,
        ink: theme.verified,
        borderWidth: StyleSheet.hairlineWidth,
      };
    case 'danger':
      return {
        bg: theme.glass,
        border: theme.glassBorder,
        ink: theme.danger,
        borderWidth: StyleSheet.hairlineWidth,
      };
    case 'warning':
      return {
        bg: theme.glass,
        border: theme.glassBorder,
        ink: theme.warning,
        borderWidth: StyleSheet.hairlineWidth,
      };
    case 'neutral':
    default:
      return {
        bg: theme.glass,
        border: theme.glassBorder,
        ink: theme.text.secondary,
        borderWidth: StyleSheet.hairlineWidth,
      };
  }
}

const PADDING_V: Record<TagSize, number> = { sm: 4, md: 6 };
const PADDING_H: Record<TagSize, number> = { sm: space[2], md: space[3] };

export function Tag({
  label,
  icon,
  tone = 'neutral',
  size = 'sm',
  alignSelf,
}: TagProps) {
  const palette = usePalette(tone);
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
        backgroundColor: palette.bg,
        borderRadius: radius.pill,
        paddingVertical: PADDING_V[size],
        paddingHorizontal: PADDING_H[size],
        borderWidth: palette.borderWidth,
        borderColor: palette.border,
        alignSelf,
      }}
    >
      {icon ? (
        <Text
          variant="caption"
          weight="700"
          compact
          style={{ color: palette.ink }}
        >
          {icon}
        </Text>
      ) : null}
      <Text
        variant="caption"
        weight={tone === 'accent' ? '700' : '600'}
        compact
        style={{ color: palette.ink, letterSpacing: 0.3 }}
      >
        {label}
      </Text>
    </View>
  );
}
