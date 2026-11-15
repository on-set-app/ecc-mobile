// Web fallback. Metro resolves the .native implementation on iOS and Android.
export function isNativeVerificationAvailable(): boolean {
  return false;
}

export async function openIdentityVerification(_sessionToken: string, _language: 'en' | 'ar'): Promise<void> {
  throw new Error('Identity verification requires the ON-SET mobile app.');
}
