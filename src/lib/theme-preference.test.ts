import { nativeColorSchemeOverride, THEME_PREFERENCES } from './theme-preference';

jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(),
  setItem: jest.fn(),
}));

describe('nativeColorSchemeOverride', () => {
  it('pins the iOS windows to the chosen scheme', () => {
    expect(nativeColorSchemeOverride('ios', THEME_PREFERENCES.LIGHT)).toBe('light');
    expect(nativeColorSchemeOverride('ios', THEME_PREFERENCES.DARK)).toBe('dark');
  });

  it('clears the override when the app follows the phone', () => {
    expect(nativeColorSchemeOverride('ios', THEME_PREFERENCES.SYSTEM)).toBe('unspecified');
  });

  it('leaves Android and web alone', () => {
    expect(nativeColorSchemeOverride('android', THEME_PREFERENCES.LIGHT)).toBeNull();
    expect(nativeColorSchemeOverride('android', THEME_PREFERENCES.DARK)).toBeNull();
    expect(nativeColorSchemeOverride('web', THEME_PREFERENCES.SYSTEM)).toBeNull();
  });
});
