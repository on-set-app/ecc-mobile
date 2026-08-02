import {
  createContext,
  createElement,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { useColorScheme } from 'react-native';

import {
  getThemePreference,
  setThemePreference,
  THEME_PREFERENCES,
  type ThemePreference,
} from '../lib/theme-preference';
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

// =============================================================================
// Theme preference override
// -----------------------------------------------------------------------------
// ThemePreferenceProvider is mounted ONCE in app/_layout.tsx. It hydrates the
// persisted preference (src/lib/theme-preference.ts) on mount and lets the
// Settings screen switch it at runtime. useTheme() resolves the effective
// scheme as: preference !== 'system' ? preference : OS color scheme.
//
// The context DEFAULT is 'system' with a no-op setter, so every existing
// useTheme() call site (and tests rendering without the provider) keeps the
// exact pre-override behavior: follow useColorScheme().
// =============================================================================

interface ThemePreferenceContextValue {
  preference: ThemePreference;
  setPreference: (preference: ThemePreference) => void;
}

const ThemePreferenceContext = createContext<ThemePreferenceContextValue>({
  preference: THEME_PREFERENCES.SYSTEM,
  setPreference: () => undefined,
});

export function useThemePreference(): ThemePreferenceContextValue {
  return useContext(ThemePreferenceContext);
}

export function ThemePreferenceProvider({ children }: { children: ReactNode }) {
  const [preference, setPreferenceState] = useState<ThemePreference>(
    THEME_PREFERENCES.SYSTEM,
  );

  // Hydrate the persisted preference once. Until it resolves the app renders
  // with 'system' — identical to pre-override behavior, so there is no flash
  // for the (default) system-preference users.
  useEffect(() => {
    let cancelled = false;
    void getThemePreference().then((stored) => {
      if (!cancelled) setPreferenceState(stored);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const setPreference = useCallback((next: ThemePreference) => {
    setPreferenceState(next);
    void setThemePreference(next);
  }, []);

  const value = useMemo<ThemePreferenceContextValue>(
    () => ({ preference, setPreference }),
    [preference, setPreference],
  );

  // theme.ts is a plain .ts module (no JSX) — createElement keeps it that way
  // so every existing `from './theme'` / `@/src/design/theme` import is stable.
  return createElement(ThemePreferenceContext.Provider, { value }, children);
}

export function useTheme(localeFontKey: 'ar' | 'en' = 'ar'): Theme {
  const system = useColorScheme();
  const { preference } = useContext(ThemePreferenceContext);
  const scheme: Scheme =
    preference === THEME_PREFERENCES.SYSTEM
      ? system === 'dark'
        ? 'dark'
        : 'light'
      : preference;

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
