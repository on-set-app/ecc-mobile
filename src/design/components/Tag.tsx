import { StyleSheet, View, type ViewStyle } from 'react-native';

import { MaterialSurface } from '@/components/ui/chrome-material';

import { useTheme } from '../theme';
import { radius, space, type MaterialTone } from '../tokens';
import { Text } from './Text';

// =============================================================================
// Tag — static status label (never pressable).
// -----------------------------------------------------------------------------
// A pill, 24 high (28 md), caption 12 semibold. Neutral, accent and success
// are drawn in the plain `chip`, `chipAccent` and `chipSuccess` tones (with
// their rims); danger and warning are soft fills. Never glass.
// Status uses three tones only (DESIGN.md noise budget): neutral (Sent, Seen,
// Not this time, Closed), accent (Shortlisted, Offer) and
// success (Booked, Verified). Warning and danger exist for the rare
// non-status case (an expired document, a failed upload). No icons inside
// tags: the word carries the state, so `icon` is accepted and ignored.
// `outline` is the read-only list tag (a profile's skills): no fill, a
// hairline rim and ink text, so a row of them reads as facts, not states.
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
  /** `outline`: a hairline rim, no fill, ink text (the tone is ignored). */
  variant?: 'fill' | 'outline';
  /** On the label's text, so a test finds the element and reads its word in one. */
  testID?: string;
}

interface TonePalette {
  bg: string;
  ink: string;
  /** The material tone, where the tag is drawn by the material. */
  material?: MaterialTone;
}

function usePalette(tone: TagTone): TonePalette {
  const theme = useTheme();
  switch (tone) {
    case 'accent':
      return { bg: theme.accentSoft, ink: theme.accentText, material: 'chipAccent' };
    case 'success':
      return { bg: theme.successSoft, ink: theme.successInk, material: 'chipSuccess' };
    case 'danger':
      return { bg: theme.dangerSoft, ink: theme.danger };
    case 'warning':
      return { bg: theme.warningSoft, ink: theme.warningInk };
    case 'neutral':
    default:
      return { bg: theme.chip, ink: theme.text.secondary, material: 'chip' };
  }
}

const MIN_HEIGHT: Record<TagSize, number> = { sm: 24, md: 28 };

export function Tag({ label, tone = 'neutral', size = 'sm', alignSelf, variant = 'fill', testID }: TagProps) {
  const theme = useTheme();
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
  const outline = variant === 'outline';
  const text = (
    <Text
      variant={outline ? 'subhead' : 'caption'}
      compact
      numberOfLines={1}
      testID={testID}
      style={{ color: outline ? theme.text.primary : palette.ink }}
    >
      {label}
    </Text>
  );
  if (outline) {
    return (
      <View
        style={[
          box,
          {
            paddingHorizontal: space[3],
            borderRadius: radius.pill,
            borderWidth: StyleSheet.hairlineWidth * 2,
            borderColor: theme.borderControl,
          },
        ]}
      >
        {text}
      </View>
    );
  }
  if (palette.material) {
    return (
      <MaterialSurface tone={palette.material} cornerRadius={height / 2} style={box}>
        {text}
      </MaterialSurface>
    );
  }
  return <View style={[box, { backgroundColor: palette.bg, borderRadius: radius.pill }]}>{text}</View>;
}
