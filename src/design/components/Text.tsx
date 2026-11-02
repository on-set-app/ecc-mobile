import { Platform, Text as RNText, type TextProps, type TextStyle } from 'react-native';
import { useTranslation } from 'react-i18next';

import { cairoFontByWeight, typography, type CairoWeight, type TypeVariant } from '../tokens';
import { useTheme } from '../theme';

type Tone = 'primary' | 'secondary' | 'tertiary' | 'accent' | 'danger' | 'onAccent';

interface Props extends TextProps {
  variant?: TypeVariant;
  tone?: Tone;
  weight?: CairoWeight;
  /**
   * `start`/`end` are logical (follow the reading direction); the physical
   * values are passed through. Native already swaps left/right under RTL,
   * react-native-web does not — the logical values hide that difference.
   */
  align?: TextStyle['textAlign'] | 'start' | 'end';
  /**
   * Compact mode — sets lineHeight to the **minimum that doesn't clip Cairo**
   * (1.4 × fontSize). Use this for any text inside a tight container
   * (pills, tags, badges, status chips, button labels, calendar day cells)
   * where the comfortable default lineHeights (1.5–1.6×) leave the glyph
   * floating off-center inside its parent View.
   *
   * Why this ratio: Cairo's ascender (~1.05em) + descender (~0.34em) =
   * total glyph extent of ~1.39em. Anything below 1.4× fontSize will clip
   * either the cap-tops (Latin: E, P, K) or the descenders (Arabic: ج, ع,
   * Latin g, p, y). Anything noticeably above 1.4× re-introduces the
   * "glyph floats high" optical-center issue.
   *
   * Default: false — paragraph + heading text wants the comfortable
   * default lineHeight for readability and stacking rhythm.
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
}

export function Text({
  variant = 'body',
  tone = 'primary',
  weight,
  align,
  compact = false,
  uiDirection = false,
  style,
  ...rest
}: Props) {
  const { i18n } = useTranslation();
  const theme = useTheme(i18n.language === 'en' ? 'en' : 'ar');
  const spec = typography.scale[variant];

  const colorByTone: Record<Tone, string> = {
    primary: theme.text.primary,
    secondary: theme.text.secondary,
    tertiary: theme.text.tertiary,
    accent: theme.accent,
    danger: theme.danger,
    onAccent: theme.accentContrast,
  };

  // Cairo's per-weight assets are separate fonts — we map (weight) → exact
  // asset name. Setting `fontFamily` alone is enough; we keep `fontWeight`
  // off so iOS doesn't try to faux-bold the already-bold variant.
  const effectiveWeight: CairoWeight = (weight ?? spec.weight) as CairoWeight;
  const fontFamily = cairoFontByWeight[effectiveWeight];
  // Compact mode: lineHeight = ceil(fontSize × 1.4). This is the minimum
  // line box that contains Cairo's full ascender + descender extent. Any
  // tighter and Latin caps clip at the top OR Arabic/Latin descenders
  // clip at the bottom. Any looser and the glyph optically floats above
  // the line-box center.
  const lineHeight = compact
    ? Math.ceil(spec.size * 1.4)
    : spec.lineHeight;
  // Start-align by default instead of "natural": on web, natural follows
  // the script, so a Latin title ("The Regular") sat flush LEFT on an
  // Arabic screen. Native swaps left/right under RTL, so 'left' means
  // "start" there; react-native-web does not swap, so it gets the
  // physical side.
  const webRtl = Platform.OS === 'web' && i18n.language !== 'en';
  const resolveAlign = (value: Props['align']): TextStyle['textAlign'] => {
    if (value === undefined || value === 'start') return webRtl ? 'right' : 'left';
    if (value === 'end') return webRtl ? 'left' : 'right';
    return value;
  };

  return (
    <RNText
      {...rest}
      style={[
        {
          color: colorByTone[tone],
          fontFamily,
          fontSize: spec.size,
          lineHeight,
          letterSpacing: spec.letterSpacing,
          textAlign: resolveAlign(align),
          ...(uiDirection
            ? { writingDirection: i18n.language === 'en' ? ('ltr' as const) : ('rtl' as const) }
            : null),
          // Android adds extra internal font padding that compounds with
          // Cairo's tall ascenders to clip large headings; disabling it lets
          // our explicit lineHeight govern the line box without surprise
          // top/bottom padding. iOS doesn't ship this knob.
          ...(Platform.OS === 'android'
            ? ({ includeFontPadding: false } as object)
            : null),
        },
        style,
      ]}
    />
  );
}
