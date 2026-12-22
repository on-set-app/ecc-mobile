// =============================================================================
// Apple and Google sign-in, the pure half (2026-12-17): which buttons can be
// offered, and the values the native SDKs need or give back. The calls into
// the SDKs are in src/lib/native-sign-in.ts.
// =============================================================================

export type NativePlatform = 'ios' | 'android' | 'web' | 'windows' | 'macos';

export interface GoogleClientIds {
  /** EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID */
  ios?: string;
  /** EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID: the audience of the ID token the server checks. */
  web?: string;
  /**
   * EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID. The Android SDK finds its client by
   * package name + signing SHA-1 and never takes this id; it is read so a
   * build without an Android client registered hides the button.
   */
  android?: string;
}

export interface GoogleSignInSetup {
  webClientId: string;
  iosClientId?: string;
}

function present(value: string | undefined): string | null {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

/**
 * The Google SDK's configuration on this platform, or null when an id it
 * needs is missing: the button is hidden then rather than crashing.
 */
export function googleSignInSetup(platform: NativePlatform, ids: GoogleClientIds): GoogleSignInSetup | null {
  const web = present(ids.web);
  if (!web) return null;
  if (platform === 'ios') {
    const ios = present(ids.ios);
    return ios ? { webClientId: web, iosClientId: ios } : null;
  }
  if (platform === 'android') return present(ids.android) ? { webClientId: web } : null;
  return null;
}

const GOOGLE_CLIENT_SUFFIX = '.apps.googleusercontent.com';
const GOOGLE_SCHEME_PREFIX = 'com.googleusercontent.apps.';

/**
 * The iOS URL scheme Google's SDK returns to: the iOS client id reversed
 * (`123-abc.apps.googleusercontent.com` → `com.googleusercontent.apps.123-abc`).
 * Mirrored in app.config.ts, which cannot import app code.
 */
export function googleIosUrlScheme(iosClientId: string | undefined): string | null {
  const id = present(iosClientId);
  if (!id || !id.endsWith(GOOGLE_CLIENT_SUFFIX)) return null;
  const prefix = id.slice(0, -GOOGLE_CLIENT_SUFFIX.length);
  return prefix ? `${GOOGLE_SCHEME_PREFIX}${prefix}` : null;
}

/** Apple sends the name on the first sign-in only; joined for the name step. */
export function appleFullName(
  name: { givenName?: string | null; middleName?: string | null; familyName?: string | null } | null | undefined,
): string | undefined {
  if (!name) return undefined;
  const joined = [name.givenName, name.middleName, name.familyName]
    .map((part) => part?.trim() ?? '')
    .filter((part) => part.length > 0)
    .join(' ');
  return joined || undefined;
}

/** The name as POST /auth/apple takes it: Apple's given and family parts. */
export interface AppleNameParts {
  givenName?: string;
  familyName?: string;
}

/**
 * Apple's name as its parts, trimmed, for the server to join and clean;
 * undefined when Apple sent none (every sign-in after the first).
 */
export function appleNameParts(
  name: { givenName?: string | null; familyName?: string | null } | null | undefined,
): AppleNameParts | undefined {
  const givenName = name?.givenName?.trim();
  const familyName = name?.familyName?.trim();
  if (!givenName && !familyName) return undefined;
  return { ...(givenName ? { givenName } : {}), ...(familyName ? { familyName } : {}) };
}

/** Lower-case hex of random bytes: the raw nonce whose SHA-256 goes to Apple. */
export function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

/** Bytes of randomness in the Apple sign-in nonce. */
export const APPLE_NONCE_BYTES = 32;
