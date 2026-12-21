import { Children, useMemo, type ReactNode } from 'react';
import { Platform, Text as RNText, type TextProps, type TextStyle } from 'react-native';
import { useTranslation } from 'react-i18next';

import { lineBoxScript, needsScriptRuns, scriptRuns, Scripts, type Script } from '../../lib/script-runs';
import {
  fontFamilyFor,
  latinFontFamily,
  typography,
  type FontWeight,
  type TypeVariant,
} from '../tokens';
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
   * labels, calendar cells): Dynamic Type is capped at 1.6× so the label
   * never breaks its control. The line height stays the ramp's (Arabic
   * keeps its taller line, which its marks need).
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
// size would break a fixed control. Body text reaches AX5 (~3.1x).
const MAX_SCALE_COMPACT = 1.6;

/** The plain text of children made only of strings and numbers, else null. */
function plainText(children: ReactNode): string | null {
  let text = '';
  for (const child of Children.toArray(children)) {
    if (typeof child === 'string' || typeof child === 'number') text += String(child);
    else return null;
  }
  return text;
}

/**
 * Children with every run in the other script wrapped in a nested Text set
 * in that script's face: Inter for Latin script and digits, Plex Sans Arabic
 * for Arabic. Size, line height and colour come from the parent; an Arabic
 * run is never tracked (tracking breaks the joins).
 *
 * Only plain-text children are split, and only those are memoised (on their
 * text). Element children are returned as they are, on every render, so
 * their props (an onPress closure, a nested Text) are never stale.
 */
function useScriptRuns(text: string | null, base: Script, weight: FontWeight): ReactNode | null {
  return useMemo(() => {
    if (text === null || !needsScriptRuns(text, base)) return null;
    return scriptRuns(text, base).map((run, i) =>
      run.script === base ? (
        run.text
      ) : (
        <RNText
          key={i}
          style={
            run.script === Scripts.Latin
              ? { fontFamily: latinFontFamily(weight) }
              : { fontFamily: fontFamilyFor('ar', weight), letterSpacing: 0 }
          }
        >
          {run.text}
        </RNText>
      ),
    );
  }, [text, base, weight]);
}

export function Text({
  variant = 'body',
  tone = 'primary',
  weight,
  align,
  compact = false,
  uiDirection = false,
  tabular,
  style,
  children,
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
  const fontFamily = fontFamilyFor(locale, effectiveWeight);
  const base = locale === 'en' ? Scripts.Latin : Scripts.Arabic;
  const text = plainText(children);
  const runs = useScriptRuns(text, base, effectiveWeight);
  const content = runs ?? children;
  // Arabic always takes its own, taller line: Plex Sans Arabic's line box is
  // 1.5 em, so a line shorter than that would clip its marks. That holds for
  // Arabic inside an English string too. (Latin inside Arabic needs nothing:
  // it already sits in the taller box, untracked.)
  const lineHeight =
    lineBoxScript(text, base) === Scripts.Arabic ? spec.arLineHeight : spec.lineHeight;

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
          // Arabic is never tracked: tracking breaks the joins.
          letterSpacing: locale === 'en' ? spec.letterSpacing : 0,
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
    >
      {content}
    </RNText>
  );
}
