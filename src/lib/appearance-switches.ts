import type { Scheme } from '../design/theme';
import { THEME_PREFERENCES, type ThemePreference } from './theme-preference';

// =============================================================================
// Appearance switches — the Settings rows "Dark mode" and "Match device".
// -----------------------------------------------------------------------------
// The stored preference has three values (system, light, dark); Settings
// shows it as two switches, as the system's own Display settings do:
//   Match device on  → 'system' (follow the phone, light or dark).
//   Match device off → pin the scheme showing now, so nothing changes on
//                      screen when the switch is turned off.
//   Dark mode        → pins dark or light, which turns Match device off.
// =============================================================================

export interface AppearanceSwitches {
  /** The Dark mode switch: the scheme the app shows now is dark. */
  dark: boolean;
  /** The Match device switch: the app follows the phone's appearance. */
  matchDevice: boolean;
}

export function appearanceSwitches(preference: ThemePreference, shown: Scheme): AppearanceSwitches {
  return { dark: shown === 'dark', matchDevice: preference === THEME_PREFERENCES.SYSTEM };
}

/** The preference after the Dark mode switch is turned on or off. */
export function preferenceForDarkMode(dark: boolean): ThemePreference {
  return dark ? THEME_PREFERENCES.DARK : THEME_PREFERENCES.LIGHT;
}

/** The preference after the Match device switch is turned on or off. */
export function preferenceForMatchDevice(matchDevice: boolean, shown: Scheme): ThemePreference {
  if (matchDevice) return THEME_PREFERENCES.SYSTEM;
  return shown === 'dark' ? THEME_PREFERENCES.DARK : THEME_PREFERENCES.LIGHT;
}
