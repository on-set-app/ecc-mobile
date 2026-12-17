import { useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { appleSignIn, googleSignIn, talentDeviceId } from '@/src/lib/auth-client';
import { AUTH_NOTICES, AUTH_ROUTES, SIGNED_OUT_ENTRY_ROUTE } from '@/src/lib/auth-routes';
import { signInWithAppleSheet, signInWithGoogleSheet } from '@/src/lib/native-sign-in';
import { socialAuthOutcome, type SocialAuthOutcome } from '@/src/lib/post-auth';
import type { SignupRole } from '@/src/lib/signup-flow';
import { LEGAL_DOC_VERSIONS } from '@/src/shared/constants/legal';
import type { SocialAuthIntentValue, TokenPair } from '@/src/shared/dto/auth';

import { SOCIAL_PROVIDERS, type SocialProvider } from './SocialButtons';
import { AUTH_FINISH_ERROR_KEY, isAuthFinishError, useAuthFinish } from './useAuthFinish';

// =============================================================================
// Apple / Google, sign-up or sign-in (2026-12-17): the native sheet, then
// POST /v1/auth/apple or /v1/auth/google, then useAuthFinish. A sign-up
// carries the role, the talent's referral code and device id, and the
// consent that continuing gave. What comes back that is not a session:
//   * the sheet closed → nothing;
//   * ACCOUNT_NOT_FOUND (sign-in) → Welcome, saying there is no account;
//   * SOCIAL_EMAIL_UNVERIFIED → Sign in (email and password), saying the
//     provider's email could not be confirmed; from the join screen and from
//     Sign in alike (Sign in opens afresh with the notice);
//   * a refused referral code → the caller's field;
//   * anything else → the caller's form message.
// =============================================================================

export type SocialFailure = Exclude<SocialAuthOutcome, { kind: 'noAccount' } | { kind: 'emailUnverified' }>;

/** The native sheet itself failed (not the user closing it): no request was sent. */
const SHEET_FAILED_KEY = 'auth.social.failed';

class SheetError extends Error {
  constructor(cause: unknown) {
    super('Native sign-in failed', { cause });
    this.name = 'SheetError';
  }
}

async function sheet<T>(open: () => Promise<T>): Promise<T> {
  try {
    return await open();
  } catch (cause) {
    throw new SheetError(cause);
  }
}

export function useSocialSignIn(options: { intent: SocialAuthIntentValue; role?: SignupRole }) {
  const { i18n } = useTranslation();
  const router = useRouter();
  const { finish, hasPending, retryPending } = useAuthFinish();
  const [busy, setBusy] = useState<SocialProvider | null>(null);
  // `busy` is state: two taps in one frame both read it as null.
  const inFlight = useRef(false);

  async function request(
    provider: SocialProvider,
    referralCode: string | undefined,
  ): Promise<{ pair: TokenPair; fullName?: string } | null> {
    const signUp = options.intent === 'signup';
    const locale: 'en' | 'ar' = i18n.language === 'en' ? 'en' : 'ar';
    const deviceId = signUp ? await talentDeviceId(options.role) : undefined;
    const common = {
      intent: options.intent,
      ...(signUp && options.role ? { role: options.role } : {}),
      ...(signUp && referralCode ? { referralCode } : {}),
      ...(deviceId ? { deviceId } : {}),
      ...(signUp
        ? {
            consent: {
              termsVersion: LEGAL_DOC_VERSIONS.TERMS,
              privacyVersion: LEGAL_DOC_VERSIONS.PRIVACY,
              locale,
            },
          }
        : {}),
    };
    if (provider === SOCIAL_PROVIDERS.Apple) {
      const credential = await sheet(signInWithAppleSheet);
      if (!credential) return null;
      const pair = await appleSignIn({
        identityToken: credential.identityToken,
        rawNonce: credential.rawNonce,
        ...(credential.fullName ? { fullName: credential.fullName } : {}),
        ...common,
      });
      return { pair, fullName: credential.fullName };
    }
    const credential = await sheet(signInWithGoogleSheet);
    if (!credential) return null;
    return { pair: await googleSignIn({ idToken: credential.idToken, ...common }) };
  }

  /**
   * Run one provider. Resolves to null when there is nothing to show (signed
   * in, closed, or sent to Welcome), else the failure for the caller.
   */
  async function run(
    provider: SocialProvider,
    extras: { referralCode?: string } = {},
  ): Promise<SocialFailure | null> {
    if (inFlight.current) return null;
    inFlight.current = true;
    setBusy(provider);
    try {
      if (hasPending()) {
        await retryPending();
        return null;
      }
      let answer: Awaited<ReturnType<typeof request>>;
      try {
        answer = await request(provider, extras.referralCode);
      } catch (error) {
        if (error instanceof SheetError) return { kind: 'message', key: SHEET_FAILED_KEY };
        const outcome = socialAuthOutcome(error);
        if (outcome.kind === 'noAccount') {
          router.dismissTo({
            pathname: SIGNED_OUT_ENTRY_ROUTE,
            params: { notice: AUTH_NOTICES.NoAccount },
          } as never);
          return null;
        }
        if (outcome.kind === 'emailUnverified') {
          router.replace({
            pathname: AUTH_ROUTES.SignIn,
            params: { notice: AUTH_NOTICES.SocialEmailUnverified },
          } as never);
          return null;
        }
        return outcome;
      }
      if (!answer) return null;
      await finish(answer.pair, { fullName: answer.fullName });
      return null;
    } catch (error) {
      if (isAuthFinishError(error)) return { kind: 'message', key: AUTH_FINISH_ERROR_KEY };
      throw error;
    } finally {
      inFlight.current = false;
      setBusy(null);
    }
  }

  return { busy, run };
}
