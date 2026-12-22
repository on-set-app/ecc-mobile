import * as AppleAuthentication from 'expo-apple-authentication';
import * as Crypto from 'expo-crypto';
import { Platform } from 'react-native';
import {
  GoogleSignin,
  isCancelledResponse,
  isErrorWithCode,
  statusCodes,
} from '@react-native-google-signin/google-signin';

import {
  APPLE_NONCE_BYTES,
  appleFullName,
  appleNameParts,
  bytesToHex,
  googleSignInSetup,
  type AppleNameParts,
  type GoogleSignInSetup,
  type NativePlatform,
} from './social-auth';

// =============================================================================
// The native Apple and Google sign-in sheets (2026-12-17). Each returns the
// credential the server checks, or null when the user closed the sheet
// (nothing to say then). Any other failure throws. The pure rules are in
// social-auth.ts.
//   * Apple: iOS only, hidden where isAvailableAsync() is false. The request
//     nonce is the SHA-256 of a random raw nonce; the raw one goes to our
//     server, which checks it against the identity token.
//   * Google: configured from EXPO_PUBLIC_GOOGLE_*_CLIENT_ID (inlined at
//     bundle time). A missing id hides the button.
// =============================================================================

export interface AppleCredential {
  identityToken: string;
  rawNonce: string;
  /** Apple's one-time authorization code, when the sheet returns one. */
  authorizationCode?: string;
  /** Apple's name parts, as POST /auth/apple takes them (first sign-in only). */
  nameParts?: AppleNameParts;
  /** The same name joined, kept on this device for the name step. */
  fullName?: string;
}

export interface GoogleCredential {
  idToken: string;
}

const APPLE_CANCELLED_CODE = 'ERR_REQUEST_CANCELED';

export async function isAppleSignInAvailable(): Promise<boolean> {
  if (Platform.OS !== 'ios') return false;
  try {
    return await AppleAuthentication.isAvailableAsync();
  } catch {
    return false;
  }
}

export async function signInWithAppleSheet(): Promise<AppleCredential | null> {
  const rawNonce = bytesToHex(Crypto.getRandomBytes(APPLE_NONCE_BYTES));
  const hashedNonce = await Crypto.digestStringAsync(
    Crypto.CryptoDigestAlgorithm.SHA256,
    rawNonce,
  );
  try {
    const credential = await AppleAuthentication.signInAsync({
      requestedScopes: [
        AppleAuthentication.AppleAuthenticationScope.FULL_NAME,
        AppleAuthentication.AppleAuthenticationScope.EMAIL,
      ],
      nonce: hashedNonce,
    });
    if (!credential.identityToken) throw new Error('Apple sign-in returned no identity token');
    const nameParts = appleNameParts(credential.fullName);
    const fullName = appleFullName(credential.fullName);
    return {
      identityToken: credential.identityToken,
      rawNonce,
      ...(credential.authorizationCode ? { authorizationCode: credential.authorizationCode } : {}),
      ...(nameParts ? { nameParts } : {}),
      ...(fullName ? { fullName } : {}),
    };
  } catch (error) {
    if ((error as { code?: unknown } | null)?.code === APPLE_CANCELLED_CODE) return null;
    throw error;
  }
}

function googleSetup(): GoogleSignInSetup | null {
  return googleSignInSetup(Platform.OS as NativePlatform, {
    ios: process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID,
    web: process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID,
    android: process.env.EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID,
  });
}

let googleConfigured = false;

/** Whether this build can offer Google: the client ids it needs are set. */
export function isGoogleSignInAvailable(): boolean {
  return googleSetup() !== null;
}

export async function signInWithGoogleSheet(): Promise<GoogleCredential | null> {
  const setup = googleSetup();
  if (!setup) throw new Error('Google sign-in is not configured');
  if (!googleConfigured) {
    GoogleSignin.configure(setup);
    googleConfigured = true;
  }
  try {
    if (Platform.OS === 'android') {
      await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
    }
    // A fresh account choice each time: the last one is not reused silently.
    await GoogleSignin.signOut().catch(() => undefined);
    const response = await GoogleSignin.signIn();
    if (isCancelledResponse(response)) return null;
    const idToken = response.data.idToken;
    if (!idToken) throw new Error('Google sign-in returned no ID token');
    return { idToken };
  } catch (error) {
    if (
      isErrorWithCode(error) &&
      (error.code === statusCodes.SIGN_IN_CANCELLED || error.code === statusCodes.IN_PROGRESS)
    ) {
      return null;
    }
    throw error;
  }
}
