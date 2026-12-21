import {
  appearanceSwitches,
  preferenceForDarkMode,
  preferenceForMatchDevice,
} from './appearance-switches';

// theme-preference.ts persists through AsyncStorage; these helpers never
// touch it, so an empty stand-in keeps the native module out of Node
// (babel-jest hoists the mock above the imports).
jest.mock('@react-native-async-storage/async-storage', () => ({}));

describe('appearance switches', () => {
  it('shows Match device on while the app follows the phone, and Dark mode as what is shown', () => {
    expect(appearanceSwitches('system', 'dark')).toEqual({ dark: true, matchDevice: true });
    expect(appearanceSwitches('system', 'light')).toEqual({ dark: false, matchDevice: true });
    expect(appearanceSwitches('light', 'light')).toEqual({ dark: false, matchDevice: false });
    expect(appearanceSwitches('dark', 'dark')).toEqual({ dark: true, matchDevice: false });
  });

  it('pins the scheme when Dark mode is switched', () => {
    expect(preferenceForDarkMode(true)).toBe('dark');
    expect(preferenceForDarkMode(false)).toBe('light');
  });

  it('follows the phone when Match device is turned on', () => {
    expect(preferenceForMatchDevice(true, 'light')).toBe('system');
    expect(preferenceForMatchDevice(true, 'dark')).toBe('system');
  });

  it('keeps what is on screen when Match device is turned off', () => {
    expect(preferenceForMatchDevice(false, 'dark')).toBe('dark');
    expect(preferenceForMatchDevice(false, 'light')).toBe('light');
  });

  it('keeps every stored value reachable', () => {
    const reachable = new Set([
      preferenceForMatchDevice(true, 'light'),
      preferenceForDarkMode(true),
      preferenceForDarkMode(false),
    ]);
    expect(reachable).toEqual(new Set(['system', 'light', 'dark']));
  });
});
