import { Platform, Text as RNText, type TextProps, type TextStyle } from 'react-native';
import { useTranslation } from 'react-i18next';

import { fontFamilyFor, typography, type FontWeight, type TypeVariant } from '../tokens';
import { useTheme } from '../theme';

type Tone =
  | 'primary'
  | 'secondary'
  | 'tertiary'
  /** Amber as text (links, selected labels). Renders `accentText`, never the raw fill. */
  | 'accent'
  | 'danger'
  | 'success'
  /** Ink on an amber fill. */
  | 'onAccent';

interface Props extends TextProps {
  variant?: TypeVariant;
  tone?: Tone;
  weight?: FontWeight;
  /**
   * `start`/`end` are logical (follow the reading direction); the physical
   * values are passed through. Native already swaps left/right under RTL,
   * react-native-web does not — the logical values hide that difference.
   */
  align?: TextStyle['textAlign'] | 'start' | 'end';
  /**
   * Single-line text inside a tight control (buttons, chips, tags, segment
   * labels, calendar cells): the Latin line height in English, 1.4 × size
   * in Arabic (enough for marks, tighter than reading text), so the label
   * centres optically.
   */
  compact?: boolean;
  /**
   * Lay the run out in the UI's reading direction instead of its first
   * strong character's (N-10). An Arabic title that starts with a Latin tag
   * ("[E2E] رحلة…") otherwise reads as an LTR paragraph, and a one-line
   * truncation cuts its start instead of its end. Use on user-typed titles
   * shown with `numberOfLines`.
   */
  uiDirection?: boolean;
  /** Tabular figures so fees, counts and times line up. On by default for `figure`. */
  tabular?: boolean;
}

// Dynamic Type: text scales with the system setting, capped where a larger
// size would break a fixed control. Body text reaches AX5 (~3.1x at 17pt).
const MAX_SCALE_COMPACT = 1.6;

export function Text({
  variant = 'body',
  tone = 'primary',
  weight,
  align,
  compact = false,
  uiDirection = false,
  tabular,
  style,
  ...rest
}: Props) {
  const { i18n } = useTranslation();
  const locale = i18n.language === 'en' ? 'en' : 'ar';
  const theme = useTheme(locale);
  const spec = typography.scale[variant];

  const colorByTone: Record<Tone, string> = {
    primary: theme.text.primary,
    secondary: theme.text.secondary,
    tertiary: theme.text.tertiary,
    accent: theme.accentText,
    danger: theme.danger,
    success: theme.successInk,
    onAccent: theme.accentContrast,
  };

  const effectiveWeight: FontWeight = weight ?? spec.weight;
  const fontFamily = fontFamilyFor(locale, effectiveWeight, spec.role);
  // Compact Arabic still needs room for marks above and below the letters:
  // 1.4 × size (caption 12 → 17, label 15 → 21) instead of the Latin box.
  const lineHeight =
    locale === 'en'
      ? spec.lineHeight
      : compact
        ? Math.max(spec.lineHeight, Math.round(spec.size * 1.4))
        : spec.arLineHeight;

  // Start-align by default instead of "natural": on web, natural follows
  // the script, so a Latin title ("The Regular") sat flush LEFT on an
  // Arabic screen. Native swaps left/right under RTL, so 'left' means
  // "start" there; react-native-web does not swap, so it gets the
  // physical side.
  const webRtl = Platform.OS === 'web' && locale !== 'en';
  const resolveAlign = (value: Props['align']): TextStyle['textAlign'] => {
    if (value === undefined || value === 'start') return webRtl ? 'right' : 'left';
    if (value === 'end') return webRtl ? 'left' : 'right';
    return value;
  };

  const useTabular = tabular ?? variant === 'figure';

  return (
    <RNText
      maxFontSizeMultiplier={compact ? MAX_SCALE_COMPACT : undefined}
      {...rest}
      style={[
        {
          color: colorByTone[tone],
          fontFamily,
          fontSize: spec.size,
          lineHeight,
          letterSpacing: spec.letterSpacing,
          textAlign: resolveAlign(align),
          ...(useTabular ? { fontVariant: ['tabular-nums' as const] } : null),
          ...(uiDirection
            ? { writingDirection: locale === 'en' ? ('ltr' as const) : ('rtl' as const) }
            : null),
          // Android adds internal font padding on top of the explicit line
          // height; turning it off lets lineHeight govern the line box.
          ...(Platform.OS === 'android' ? ({ includeFontPadding: false } as object) : null),
        },
        style,
      ]}
    />
  );
}
