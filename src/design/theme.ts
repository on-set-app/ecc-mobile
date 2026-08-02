import { useMemo } from 'react';
import { useColorScheme } from 'react-native';

import { color, typography } from './tokens';

export type Scheme = 'light' | 'dark';
export type RoleMode = 'talent' | 'producer';

export interface BookingTheme {
  pending: string;
  active: string;
  completed: string;
  disputed: string;
}

export interface ShadowTheme {
  sm: string;
  md: string;
  lg: string;
}

export interface RoleTheme {
  talent: { tint: string };
  producer: { tint: string };
}

export interface Theme {
  scheme: Scheme;

  // Surfaces
  bg: string;
  surface: string;
  /** Third neutral surface (segment tracks, meta chips, disabled buttons). */
  chip: string;
  /** @deprecated ON-SET is flat — resolves to `surface`. Use `surface`. */
  glass: string;
  /** @deprecated resolves to `border`. Use `border`. */
  glassBorder: string;
  border: string;

  // Brand accent
  accent: string;
  accentSoft: string;
  accentContrast: string;

  // Status (strong color + Soft fill + Ink-on-Soft triplets)
  success: string;
  successSoft: string;
  successInk: string;
  warning: string;
  warningSoft: string;
  warningInk: string;
  danger: string;
  /** Deadline/informational blue — the only blue in the app. */
  info: string;

  // Casting-domain semantics
  verified: string;
  minor: string;
  seasonHighlight: string;
  booking: BookingTheme;

  // Shadows + role tints
  shadow: ShadowTheme;
  role: RoleTheme;

  // Text hierarchy
  text: {
    primary: string;
    secondary: string;
    tertiary: string;
  };

  fontFamily: string;
}

export function useTheme(localeFontKey: 'ar' | 'en' = 'ar'): Theme {
  const system = useColorScheme();
  const scheme: Scheme = system === 'dark' ? 'dark' : 'light';

  return useMemo<Theme>(() => {
    const fam = typography[localeFontKey].family;
    return {
      scheme,
      bg: color.bg[scheme],
      surface: color.surface[scheme],
      chip: color.chip[scheme],
      glass: color.glass[scheme],
      glassBorder: color.glassBorder[scheme],
      border: color.border[scheme],

      accent: color.accent[scheme],
      accentSoft: color.accentSoft[scheme],
      accentContrast: color.accentContrast[scheme],

      success: color.success[scheme],
      successSoft: color.successSoft[scheme],
      successInk: color.successInk[scheme],
      warning: color.warning[scheme],
      warningSoft: color.warningSoft[scheme],
      warningInk: color.warningInk[scheme],
      danger: color.danger[scheme],
      info: color.info[scheme],

      verified: color.verified[scheme],
      minor: color.minor[scheme],
      seasonHighlight: color.seasonHighlight[scheme],
      booking: {
        pending: color.booking.pending[scheme],
        active: color.booking.active[scheme],
        completed: color.booking.completed[scheme],
        disputed: color.booking.disputed[scheme],
      },

      shadow: {
        sm: color.shadow.sm[scheme],
        md: color.shadow.md[scheme],
        lg: color.shadow.lg[scheme],
      },
      role: {
        talent: { tint: color.role.talent.tint[scheme] },
        producer: { tint: color.role.producer.tint[scheme] },
      },

      text: {
        primary: color.text.primary[scheme],
        secondary: color.text.secondary[scheme],
        tertiary: color.text.tertiary[scheme],
      },
      fontFamily: fam,
    };
  }, [scheme, localeFontKey]);
}
