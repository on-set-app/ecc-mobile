// Language switching applies in place: no reload, no native RTL flip.

import * as Updates from 'expo-updates';
import { DevSettings, I18nManager } from 'react-native';

import { setNativeLayoutDirection } from '../../modules/layout-direction';
import { LOCALE_STORAGE_KEYS } from '../lib/locale-preference';

// babel-jest hoists the jest.mock calls below above these imports.
import i18n, { hydrateLocale, setAppLocale } from './index';
import { NATIVE_BASELINE_STORAGE_KEY } from './native-baseline';

// Only read inside the AsyncStorage mock's functions (never while the
// hoisted factory runs), so its late initialisation is safe.
const mockStore = new Map<string, string>();

jest.mock('react-native', () => ({
  Platform: { OS: 'ios' },
  I18nManager: { isRTL: true, allowRTL: jest.fn(), forceRTL: jest.fn() },
  DevSettings: { reload: jest.fn() },
}));

jest.mock('expo-localization', () => ({
  getLocales: () => [{ languageCode: 'ar' }],
}));

jest.mock('expo-updates', () => ({
  reloadAsync: jest.fn(async () => undefined),
}));

jest.mock('../../modules/layout-direction', () => ({
  setNativeLayoutDirection: jest.fn(async () => undefined),
}));

jest.mock('../lib/api-error-copy', () => ({
  registerApiErrorCopyLocale: jest.fn(),
}));

jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: jest.fn(async (k: string) => mockStore.get(k) ?? null),
    setItem: jest.fn(async (k: string, v: string) => {
      mockStore.set(k, v);
    }),
    removeItem: jest.fn(async (k: string) => {
      mockStore.delete(k);
    }),
  },
}));

const reloadAsync = Updates.reloadAsync as jest.Mock;
const setNativeDirection = setNativeLayoutDirection as jest.Mock;
const mockNative = I18nManager as unknown as {
  isRTL: boolean;
  allowRTL: jest.Mock;
  forceRTL: jest.Mock;
};
const mockDevReload = DevSettings.reload as jest.Mock;

beforeEach(async () => {
  mockStore.clear();
  jest.clearAllMocks();
  mockNative.isRTL = true;
  await i18n.changeLanguage('ar');
});

describe('setAppLocale', () => {
  it('switches the language in place, without any reload', async () => {
    await setAppLocale('en');

    expect(i18n.language).toBe('en');
    expect(reloadAsync).not.toHaveBeenCalled();
    expect(mockDevReload).not.toHaveBeenCalled();
  });

  it('never flips the native RTL flags (direction is driven from JS)', async () => {
    await setAppLocale('en');
    await setAppLocale('ar');

    expect(mockNative.forceRTL).not.toHaveBeenCalled();
    expect(mockNative.allowRTL).not.toHaveBeenCalled();
  });

  it('points the native (UIKit) direction at the new language', async () => {
    await setAppLocale('en');
    expect(setNativeDirection).toHaveBeenLastCalledWith('ltr');

    await setAppLocale('ar');
    expect(setNativeDirection).toHaveBeenLastCalledWith('rtl');
  });

  it('persists the choice for the next start', async () => {
    await setAppLocale('en');

    expect(mockStore.get(LOCALE_STORAGE_KEYS.STORED)).toBe('en');
  });
});

describe('hydrateLocale', () => {
  it('applies the stored choice and its direction before the splash hides', async () => {
    mockStore.set(LOCALE_STORAGE_KEYS.STORED, 'en');

    await hydrateLocale();

    expect(i18n.language).toBe('en');
    expect(setNativeDirection).toHaveBeenLastCalledWith('ltr');
    expect(reloadAsync).not.toHaveBeenCalled();
  });

  it('resets a forced-RTL native install once, without reloading', async () => {
    mockNative.isRTL = true;

    await hydrateLocale();

    expect(mockNative.allowRTL).toHaveBeenCalledWith(false);
    expect(mockNative.forceRTL).toHaveBeenCalledWith(false);
    expect(mockStore.has(NATIVE_BASELINE_STORAGE_KEY)).toBe(true);
    expect(reloadAsync).not.toHaveBeenCalled();
    expect(mockDevReload).not.toHaveBeenCalled();
  });

  it('leaves the native flags alone once they are left-to-right', async () => {
    await hydrateLocale();
    jest.clearAllMocks();
    mockNative.isRTL = false;

    await hydrateLocale();

    expect(mockNative.forceRTL).not.toHaveBeenCalled();
  });

  it('still applies the stored language when the native flags fail', async () => {
    mockStore.set(LOCALE_STORAGE_KEYS.STORED, 'en');
    mockNative.forceRTL.mockImplementationOnce(() => {
      throw new Error('native module missing');
    });

    await expect(hydrateLocale()).resolves.toBeUndefined();

    expect(i18n.language).toBe('en');
    expect(setNativeDirection).toHaveBeenLastCalledWith('ltr');
  });

  it('falls back to the device language (Arabic here) with no stored choice', async () => {
    await i18n.changeLanguage('en');

    await hydrateLocale();

    expect(i18n.language).toBe('ar');
    expect(setNativeDirection).toHaveBeenLastCalledWith('rtl');
  });
});
