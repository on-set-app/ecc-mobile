import { requireOptionalNativeModule } from 'expo';

// JS side of the local `OnSetLayoutDirection` module (iOS only; see
// ios/LayoutDirectionModule.swift). Optional on purpose: Android, web, Expo Go
// and binaries built before this module simply skip it — the React Native
// layout direction does not depend on it, only UIKit chrome does.

export type NativeLayoutDirection = 'rtl' | 'ltr';

interface LayoutDirectionNativeModule {
  setLayoutDirection(direction: NativeLayoutDirection): Promise<void>;
}

const NATIVE_MODULE_NAME = 'OnSetLayoutDirection';

const nativeModule = requireOptionalNativeModule<LayoutDirectionNativeModule>(NATIVE_MODULE_NAME);

/** Whether this binary ships the native module. */
export function hasNativeLayoutDirection(): boolean {
  return nativeModule !== null;
}

/**
 * Point UIKit's layout-direction trait at `direction`. Best-effort: a failure
 * leaves UIKit on the device direction, which only affects system chrome.
 */
export async function setNativeLayoutDirection(direction: NativeLayoutDirection): Promise<void> {
  if (!nativeModule) return;
  try {
    await nativeModule.setLayoutDirection(direction);
  } catch {
    // Nothing to recover: React Native's own layout already follows `direction`.
  }
}
