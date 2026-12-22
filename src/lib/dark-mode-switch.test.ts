import { isDarkModeOn, preferenceForDarkMode } from './dark-mode-switch';
import { THEME_PREFERENCES } from './theme-preference';

// theme-preference.ts persists through AsyncStorage; these helpers never
// touch it, so an empty stand-in keeps the native module out of Node
// (babel-jest hoists the mock above the imports).
jest.mock('@react-native-async-storage/async-storage', () => ({}));

describe('dark mode switch', () => {
  it('shows the scheme on screen, so an untouched switch follows the phone', () => {
    expect(isDarkModeOn('dark')).toBe(true);
    expect(isDarkModeOn('light')).toBe(false);
  });

  it('stores the choice once flipped', () => {
    expect(preferenceForDarkMode(true)).toBe(THEME_PREFERENCES.DARK);
    expect(preferenceForDarkMode(false)).toBe(THEME_PREFERENCES.LIGHT);
  });

  it('never stores system: following the phone is only the untouched default', () => {
    expect([preferenceForDarkMode(true), preferenceForDarkMode(false)]).not.toContain(THEME_PREFERENCES.SYSTEM);
  });
});
