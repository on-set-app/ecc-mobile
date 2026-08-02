import { View, type ViewStyle } from 'react-native';

import { useTheme } from '../theme';
import { radius, space } from '../tokens';
import { Text } from './Text';

// =============================================================================
// Tag — universal pill/badge primitive (static, never pressable).
// -----------------------------------------------------------------------------
// One source of truth for every "small label inside a colored capsule"
// pattern in the app: status badges, pay pills, location chips, role meta
// tags, etc.
//
// ON-SET tone language — soft fill + ink pairs, borderless:
//   neutral — theme.chip fill + secondary ink
//   accent  — accentSoft fill + accent ink
//   success — successSoft fill + successInk
//   warning — warningSoft fill + warningInk
//   danger  — 12% alpha of theme.danger fill + danger ink (no dangerSoft
//             token exists; the alpha fill is the sanctioned equivalent)
//
// Centering is handled INSIDE this component — text uses the design
// `Text` with `compact` so the bounding box hugs the glyph and
// `alignItems: 'center' + justifyContent: 'center'` produces TRUE optical
// centering instead of "centered around empty space" (Cairo's lineHeight
// ≥ fontSize × 1.25 makes flex-centering of normal Text put the glyph
// above the visual middle).
// =============================================================================

export type TagTone =
  | 'neutral' /* default — chip fill, secondary ink */
  | 'accent' /* violet-on-soft-violet — for PAID, "live", primary highlights */
  | 'success' /* successInk on successSoft — verification green */
  | 'danger' /* error/rejected — danger ink on 12% danger wash */
  | 'warning'; /* warningInk on warningSoft — pending, attention */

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
  ink: string;
}

/** 12% alpha wash of a #RRGGBB color — the danger tone's soft fill. */
const DANGER_SOFT_ALPHA = 0.12;

function hexToRgba(hex: string, alpha: number): string {
  const h = hex.replace('#', '');
  const r = parseInt(h.slice(0, 2), 16);
  const g = parseInt(h.slice(2, 4), 16);
  const b = parseInt(h.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function usePalette(tone: TagTone): TonePalette {
  const theme = useTheme();
  switch (tone) {
    case 'accent':
      return { bg: theme.accentSoft, ink: theme.accent };
    case 'success':
      return { bg: theme.successSoft, ink: theme.successInk };
    case 'danger':
      return { bg: hexToRgba(theme.danger, DANGER_SOFT_ALPHA), ink: theme.danger };
    case 'warning':
      return { bg: theme.warningSoft, ink: theme.warningInk };
    case 'neutral':
    default:
      return { bg: theme.chip, ink: theme.text.secondary };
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
        weight="700"
        compact
        style={{ color: palette.ink, letterSpacing: 0.3 }}
      >
        {label}
      </Text>
    </View>
  );
}
