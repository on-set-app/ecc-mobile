import type { Scheme } from '../design/theme';
import { THEME_PREFERENCES, type ThemePreference } from './theme-preference';

// =============================================================================
// The Settings "Dark mode" switch. The stored preference has three values
// (system, light, dark); the switch is one:
//   - It shows the scheme on screen, so until it is touched it simply
//     follows the phone (the stored value stays 'system').
//   - Flipping it stores the choice, light or dark, which then holds
//     whatever the phone does.
//   - A device that already stored light or dark keeps it.
// =============================================================================

/** The switch's position: the scheme the app shows now is dark. */
export function isDarkModeOn(shown: Scheme): boolean {
  return shown === 'dark';
}

/** The preference stored when the switch is flipped. */
export function preferenceForDarkMode(on: boolean): ThemePreference {
  return on ? THEME_PREFERENCES.DARK : THEME_PREFERENCES.LIGHT;
}
