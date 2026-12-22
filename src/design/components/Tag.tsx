import { View, type ViewStyle } from 'react-native';

import { MaterialSurface } from '@/components/ui/chrome-material';

import { useTheme } from '../theme';
import { radius, space, type GlassTone } from '../tokens';
import { Text } from './Text';

// =============================================================================
// Tag — static status label (never pressable).
// -----------------------------------------------------------------------------
// A pill, 24 high (28 md), caption 12 semibold. Neutral, accent and success
// are glass chips (the `chip`, `chipAccent` and `chipSuccess` tones, with
// their solid twins); danger and warning are solid soft fills.
// Status uses three tones only (DESIGN.md noise budget): neutral (Sent, Seen,
// Not this time, Closed), accent (Shortlisted, Offer) and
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
  /** The glass tone, where the tag is glass. */
  glass?: GlassTone;
}

function usePalette(tone: TagTone): TonePalette {
  const theme = useTheme();
  switch (tone) {
    case 'accent':
      return { bg: theme.accentSoft, ink: theme.accentText, glass: 'chipAccent' };
    case 'success':
      return { bg: theme.successSoft, ink: theme.successInk, glass: 'chipSuccess' };
    case 'danger':
      return { bg: theme.dangerSoft, ink: theme.danger };
    case 'warning':
      return { bg: theme.warningSoft, ink: theme.warningInk };
    case 'neutral':
    default:
      return { bg: theme.chip, ink: theme.text.secondary, glass: 'chip' };
  }
}

const MIN_HEIGHT: Record<TagSize, number> = { sm: 24, md: 28 };

export function Tag({ label, tone = 'neutral', size = 'sm', alignSelf }: TagProps) {
  const palette = usePalette(tone);
  const height = MIN_HEIGHT[size];
  const box: ViewStyle = {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: height,
    paddingVertical: 2,
    paddingHorizontal: space[2] + 2,
    alignSelf,
  };
  const text = (
    <Text variant="caption" compact numberOfLines={1} style={{ color: palette.ink }}>
      {label}
    </Text>
  );
  if (palette.glass) {
    return (
      <MaterialSurface tone={palette.glass} ownGlass={false} cornerRadius={height / 2} style={box}>
        {text}
      </MaterialSurface>
    );
  }
  return <View style={[box, { backgroundColor: palette.bg, borderRadius: radius.pill }]}>{text}</View>;
}
