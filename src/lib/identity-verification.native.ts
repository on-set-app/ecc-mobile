import { TurboModuleRegistry } from 'react-native';

export function isNativeVerificationAvailable(): boolean {
  return TurboModuleRegistry.get('SdkReactNative') != null;
}

/** Only returns capture completion; approval always comes from our backend. */
export async function openIdentityVerification(sessionToken: string, language: 'en' | 'ar'): Promise<void> {
  if (!sessionToken || !isNativeVerificationAvailable()) {
    throw new Error('Native identity verification is unavailable.');
  }
  // Lazy loading keeps Expo Go and older native builds from crashing at startup.
  const { startVerification } = await import('@didit-protocol/sdk-react-native');
  const result = await startVerification(sessionToken, {
    languageCode: language,
    loggingEnabled: false,
    showCloseButton: true,
    showExitConfirmation: true,
    closeOnComplete: true,
  });
  if (result.type === 'failed') {
    // Provider errors may contain private details; use our localized UI message.
    throw new Error('Identity verification could not be completed.');
  }
  // Cancellation is normal. Do not trust or expose the SDK's session verdict.
}
