import { View, type ViewStyle } from 'react-native';

import { useTheme } from '../theme';
import { radius, space } from '../tokens';
import { Text } from './Text';

// =============================================================================
// Tag — static status label (never pressable).
// -----------------------------------------------------------------------------
// ON-SET 2: 24 high, radius 8, caption 12 medium, soft fill + ink pairs.
// Status uses three tones only (DESIGN.md noise budget): neutral (Sent, Seen,
// Not this time, Closed), accent (Shortlisted, Tape requested, Offer) and
// success (Booked, Verified). Warning and danger exist for the rare
// non-status case (an expired document, a failed upload). No icons inside
// tags: the word carries the state, so `icon` is accepted and ignored.
// =============================================================================

export type TagTone = 'neutral' | 'accent' | 'success' | 'danger' | 'warning';

export type TagSize = 'sm' | 'md';

export interface TagProps {
  label: string;
  /** @deprecated Tags carry no icons in ON-SET 2; ignored. */
  icon?: string;
  tone?: TagTone;
  size?: TagSize;
  alignSelf?: ViewStyle['alignSelf'];
}

interface TonePalette {
  bg: string;
  ink: string;
}

function usePalette(tone: TagTone): TonePalette {
  const theme = useTheme();
  switch (tone) {
    case 'accent':
      return { bg: theme.accentSoft, ink: theme.accentText };
    case 'success':
      return { bg: theme.successSoft, ink: theme.successInk };
    case 'danger':
      return { bg: theme.dangerSoft, ink: theme.danger };
    case 'warning':
      return { bg: theme.warningSoft, ink: theme.warningInk };
    case 'neutral':
    default:
      return { bg: theme.chip, ink: theme.text.secondary };
  }
}

const MIN_HEIGHT: Record<TagSize, number> = { sm: 24, md: 28 };

export function Tag({ label, tone = 'neutral', size = 'sm', alignSelf }: TagProps) {
  const palette = usePalette(tone);
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: palette.bg,
        borderRadius: radius.sm,
        minHeight: MIN_HEIGHT[size],
        paddingVertical: 2,
        paddingHorizontal: space[2],
        alignSelf,
      }}
    >
      <Text variant="caption" compact numberOfLines={1} style={{ color: palette.ink }}>
        {label}
      </Text>
    </View>
  );
}
