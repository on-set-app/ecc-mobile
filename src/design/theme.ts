import { useMemo } from 'react';
import { useColorScheme } from 'react-native';

import { color, typography } from './tokens';

export type Scheme = 'light' | 'dark';

export interface Theme {
  scheme: Scheme;
  bg: string;
  surface: string;
  glass: string;
  glassBorder: string;
  border: string;
  accent: string;
  accentSoft: string;
  accentContrast: string;
  danger: string;
  success: string;
  warning: string;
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
      glass: color.glass[scheme],
      glassBorder: color.glassBorder[scheme],
      border: color.border[scheme],
      accent: color.accent,
      accentSoft: color.accentSoft,
      accentContrast: color.accentContrast,
      danger: color.danger,
      success: color.success,
      warning: color.warning,
      text: {
        primary: color.text.primary[scheme],
        secondary: color.text.secondary[scheme],
        tertiary: color.text.tertiary[scheme],
      },
      fontFamily: fam,
    };
  }, [scheme, localeFontKey]);
}
