import { useNavigation, useRouter } from 'expo-router';
import { useRef } from 'react';
import { useTranslation } from 'react-i18next';

import { useToast } from '@/src/design/components';
import { isAccountRestored, isAccountRestoredPartly } from '@/src/lib/account-deletion';

import { storeAuthSession, updateMyName } from '@/src/lib/auth-client';
import { AUTH_ROUTES } from '@/src/lib/auth-routes';
import {
  POST_AUTH_DESTINATIONS,
  nameSaveOutcome,
  pairForStorage,
  postAuthCleanup,
  postAuthDestination,
} from '@/src/lib/post-auth';
import { enterSignedIn } from '@/src/lib/sign-out';
import type { TokenPair } from '@/src/shared/dto/auth';
import { offerEmailVerify } from '@/src/store/email-verify-offer';
import { clearFunnel, patchFunnel } from '@/src/store/funnel';
import { setSessionFullName } from '@/src/store/session';

// =============================================================================
// What every sign-up and sign-in does once the server answered with a
// TokenPair (B1; 2026-12-17): store the session (storeAuthSession), then the
// name step for a new account or one with no name yet, else the root gate
// (postAuthDestination), which goes on to Choose your account, Verify email
// and the profile setup (signedInStep). The decisions are in
// src/lib/post-auth.ts.
//   * Create account typed the name: it is saved here (PATCH /me) instead of
//     on the name step. If that fails the name step opens with it filled in.
//   * A password sign-up that is not verified yet is offered Verify email
//     once its type is chosen (src/store/email-verify-offer.ts).
//   * A sign-in that brought back an account deleted within 30 days
//     (TokenPair.accountRestored) says so once, in a toast over the first
//     signed-in screen (src/lib/account-deletion.ts).
// -----------------------------------------------------------------------------
// A completion that throws (storage) keeps the pair: the server has already
// made or signed in the account, so the screen's next press finishes it
// (`retryPending`) instead of sending the request again (a second sign-up
// would answer EMAIL_IN_USE).
// =============================================================================

export interface FinishOptions {
  /** This pair came from POST /auth/password/signup. */
  passwordSignUp?: boolean;
  /** A name the sign-in itself gave (Apple, first sign-in only): the name step starts with it. */
  fullName?: string;
  /** Create account's name, saved now (cleaned, 2–120 characters). */
  saveName?: string;
}

/** Storing the session or the draft failed; the account is fine. */
export class AuthFinishError extends Error {
  constructor(cause: unknown) {
    super('Sign-in completion failed', { cause });
    this.name = 'AuthFinishError';
  }
}

export function isAuthFinishError(value: unknown): value is AuthFinishError {
  return value instanceof AuthFinishError;
}

/**
 * The line for a failed sign-up, sign-in or completion past the server's
 * answer: generic, with "try again".
 */
export const AUTH_FINISH_ERROR_KEY = 'auth.errors.generic';

/** The restored-account toast stays a little longer than a plain success: it is read once. */
const RESTORED_TOAST_MS = 8000;

/** PATCH /me with Create account's name: true once the session holds it. */
async function saveTypedName(name: string): Promise<boolean> {
  try {
    await updateMyName({ fullName: name });
  } catch (error) {
    // A server without PATCH /me lets the name stand on this device (the
    // name step does the same); anything else reopens the step.
    if (nameSaveOutcome(error) !== 'continue') return false;
  }
  await setSessionFullName(name);
  return true;
}

export function useAuthFinish() {
  const { t } = useTranslation();
  const router = useRouter();
  const navigation = useNavigation();
  const toast = useToast();
  const pending = useRef<{ pair: TokenPair; options: FinishOptions } | null>(null);
  const restoredSaid = useRef<TokenPair | null>(null);

  async function complete(pair: TokenPair, options: FinishOptions): Promise<void> {
    let destination = postAuthDestination({ pair, passwordSignUp: options.passwordSignUp });
    await storeAuthSession(pairForStorage(pair, destination));
    // Said once the session is stored, and once per answer (a retried completion keeps quiet).
    if (isAccountRestored(pair) && restoredSaid.current !== pair) {
      restoredSaid.current = pair;
      toast.showSuccess(t(isAccountRestoredPartly(pair) ? 'auth.restoredPartly' : 'auth.restored'), {
        durationMs: RESTORED_TOAST_MS,
      });
    }
    if (options.passwordSignUp && pair.user.emailVerified === false) await offerEmailVerify(pair.user.id);
    // A draft from an earlier attempt belongs to nobody once the type is
    // confirmed; until then Choose your account still reads its referral code.
    if (postAuthCleanup(pair.user).clearFunnel) await clearFunnel();
    if (destination === POST_AUTH_DESTINATIONS.Name && options.saveName) {
      // The talent's profile wizard reads the name from the draft too.
      await patchFunnel({ fullName: options.saveName });
      if (await saveTypedName(options.saveName)) destination = POST_AUTH_DESTINATIONS.App;
    } else if (destination === POST_AUTH_DESTINATIONS.Name) {
      await patchFunnel({ fullName: options.fullName ?? pair.user.fullName ?? '' });
    }
    if (destination === POST_AUTH_DESTINATIONS.Name) {
      // The signed-out screens under it go: the name step is the first
      // screen of the signed-in account.
      if (router.canDismiss()) router.dismissAll();
      router.replace(AUTH_ROUTES.Name as never);
      return;
    }
    enterSignedIn(navigation, router);
  }

  async function finish(pair: TokenPair, options: FinishOptions = {}): Promise<void> {
    pending.current = { pair, options };
    await retryPending();
  }

  const hasPending = (): boolean => pending.current !== null;

  async function retryPending(): Promise<void> {
    const attempt = pending.current;
    if (!attempt) return;
    try {
      await complete(attempt.pair, attempt.options);
    } catch (cause) {
      throw new AuthFinishError(cause);
    }
    pending.current = null;
  }

  return { finish, hasPending, retryPending };
}
