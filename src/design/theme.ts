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
import { Appearance, Platform, useColorScheme } from 'react-native';

import {
  getThemePreference,
  setThemePreference,
  THEME_PREFERENCES,
  type ThemePreference,
  nativeColorSchemeOverride,
} from '../lib/theme-preference';
import { color, fontFamilyFor, type MaterialTone } from './tokens';

export type Scheme = 'light' | 'dark';
export type RoleMode = 'talent' | 'producer';

export interface BookingTheme {
  pending: string;
  active: string;
  completed: string;
  disputed: string;
  cancelled: string;
}

/** One project-type group: the tile's tint and the icon drawn on it. */
export interface ProjectTypeSwatch {
  tint: string;
  icon: string;
}

export interface ProjectTypeTheme {
  drama: ProjectTypeSwatch;
  advertising: ProjectTypeSwatch;
  online: ProjectTypeSwatch;
  musicLive: ProjectTypeSwatch;
}

/** One material tone, resolved for the scheme (tokens `color.material`). */
export interface MaterialToneTheme {
  /** The opaque fill: a plain tone's only fill, a glass tone's solid twin. */
  solid: string;
  /** Rim of the surface. */
  edge: string;
  /** A glass tone's veil over Liquid Glass, start to end. Absent on plain tones. */
  veil?: readonly [string, string];
  /** A colour the glass itself is tinted with (the gold primary). */
  tint?: string;
}

export interface ShadowTheme {
  sm: string;
  md: string;
  lg: string;
}

export interface Theme {
  scheme: Scheme;

  // Surfaces
  bg: string;
  surface: string;
  /** Third neutral surface (segment tracks, meta chips, disabled buttons). */
  chip: string;
  /** Pressed state of full-width rows on `surface`. */
  pressedFill: string;
  /** Selected segment thumb on the chip track. */
  segmentThumb: string;
  /** Decorative hairline. Too faint to mark a control. */
  border: string;
  /** Outline that identifies a control (fields, unselected checkboxes). */
  borderControl: string;
  focusRing: string;
  /** The icon box at the start of a row. */
  iconBox: string;
  /** The warm tint of the controls inside a sheet (close button, chips, secondary buttons). */
  sheetTint: string;
  /** Dim behind a sheet or dialog. */
  scrimSheet: string;
  /** Material tones: fill, rim and (glass tones) veil per kind of surface. */
  material: Record<MaterialTone, MaterialToneTheme>;
  /** The press ripple. */
  ripple: string;

  // The one accent. `accent` is a FILL; text in amber uses `accentText`.
  accent: string;
  accentPressed: string;
  /** The primary button's gradient (top to bottom) and rim. */
  accentGradient: { start: string; end: string; edge: string };
  /** Ink on an accent fill. */
  accentContrast: string;
  accentSoft: string;
  /** Amber as text or icon colour on bg, surface, chip and accentSoft. */
  accentText: string;

  // Status (strong color + Soft fill + Ink-on-Soft triplets)
  success: string;
  successSoft: string;
  successInk: string;
  warning: string;
  warningSoft: string;
  warningInk: string;
  danger: string;
  /** Text on a danger fill. */
  dangerContrast: string;
  dangerSoft: string;
  /** Links inside running text only. Not a status colour. */
  info: string;
  infoSoft: string;
  /** Tally red: the REC dot and an error toast's dot only. */
  tally: string;
  /** The gold unread mark and the ink on it. */
  unread: string;
  unreadInk: string;
  /** The viewer's own chat bubble and its ink. */
  bubbleMine: string;
  bubbleMineInk: string;
  bubbleQuote: string;

  // Casting-domain semantics
  verified: string;
  booking: BookingTheme;
  /** Project-type tiles (ProjectTypeTile): tint + icon per type group. */
  projectType: ProjectTypeTheme;

  shadow: ShadowTheme;

  // Text hierarchy
  text: {
    primary: string;
    secondary: string;
    tertiary: string;
  };

  /** Regular-weight body face for the locale (Inter / Plex Sans Arabic). */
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

  // The system's own surfaces (tab bar, navigation bar, menus, confirmation
  // dialogs, keyboard) follow the app's scheme, not the phone's:
  // nativeColorSchemeOverride. Before the stored preference loads this is
  // 'system', the phone's scheme, which is also what the app draws then.
  useEffect(() => {
    const override = nativeColorSchemeOverride(Platform.OS, preference);
    if (override !== null) Appearance.setColorScheme(override);
  }, [preference]);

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

type SchemedSwatch = {
  tint: { light: string; dark: string };
  icon: { light: string; dark: string };
};

function materialTone(tone: MaterialTone, scheme: Scheme): MaterialToneTheme {
  const source = color.material[tone];
  return {
    solid: source.solid[scheme],
    edge: source.edge[scheme],
    ...('veil' in source ? { veil: [source.veil[0][scheme], source.veil[1][scheme]] as const } : null),
    ...('tint' in source ? { tint: source.tint[scheme] } : null),
  };
}

const MATERIAL_TONES = Object.keys(color.material) as MaterialTone[];

function swatch(source: SchemedSwatch, scheme: Scheme): ProjectTypeSwatch {
  return { tint: source.tint[scheme], icon: source.icon[scheme] };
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
    const fam = fontFamilyFor(localeFontKey, '400');
    return {
      scheme,
      bg: color.bg[scheme],
      surface: color.surface[scheme],
      chip: color.chip[scheme],
      pressedFill: color.pressedFill[scheme],
      segmentThumb: color.segmentThumb[scheme],
      border: color.border[scheme],
      borderControl: color.borderControl[scheme],
      focusRing: color.focusRing[scheme],
      iconBox: color.iconBox[scheme],
      sheetTint: color.sheetTint[scheme],
      scrimSheet: color.scrimSheet[scheme],
      material: Object.fromEntries(
        MATERIAL_TONES.map((tone) => [tone, materialTone(tone, scheme)]),
      ) as Record<MaterialTone, MaterialToneTheme>,
      ripple: color.ripple[scheme],

      accent: color.accent[scheme],
      accentPressed: color.accentPressed[scheme],
      accentGradient: {
        start: color.accentGradient.start[scheme],
        end: color.accentGradient.end[scheme],
        edge: color.accentGradient.edge[scheme],
      },
      accentContrast: color.accentContrast[scheme],
      accentSoft: color.accentSoft[scheme],
      accentText: color.accentText[scheme],

      success: color.success[scheme],
      successSoft: color.successSoft[scheme],
      successInk: color.successInk[scheme],
      warning: color.warning[scheme],
      warningSoft: color.warningSoft[scheme],
      warningInk: color.warningInk[scheme],
      danger: color.danger[scheme],
      dangerContrast: color.dangerContrast[scheme],
      dangerSoft: color.dangerSoft[scheme],
      info: color.info[scheme],
      infoSoft: color.infoSoft[scheme],
      tally: color.tally,
      unread: color.unread,
      unreadInk: color.unreadInk,
      bubbleMine: color.bubbleMine,
      bubbleMineInk: color.bubbleMineInk,
      bubbleQuote: color.bubbleQuote,

      verified: color.verified[scheme],
      booking: {
        pending: color.booking.pending[scheme],
        active: color.booking.active[scheme],
        completed: color.booking.completed[scheme],
        disputed: color.booking.disputed[scheme],
        cancelled: color.booking.cancelled[scheme],
      },
      projectType: {
        drama: swatch(color.projectType.drama, scheme),
        advertising: swatch(color.projectType.advertising, scheme),
        online: swatch(color.projectType.online, scheme),
        musicLive: swatch(color.projectType.musicLive, scheme),
      },

      shadow: {
        sm: color.shadow.sm[scheme],
        md: color.shadow.md[scheme],
        lg: color.shadow.lg[scheme],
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
