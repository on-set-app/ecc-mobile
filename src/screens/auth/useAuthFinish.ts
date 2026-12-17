import { useNavigation, useRouter } from 'expo-router';
import { useRef } from 'react';

import { storeAuthSession } from '@/src/lib/auth-client';
import { AUTH_ROUTES } from '@/src/lib/auth-routes';
import { POST_AUTH_DESTINATIONS, pairForStorage, postAuthCleanup, postAuthDestination } from '@/src/lib/post-auth';
import { enterSignedIn } from '@/src/lib/sign-out';
import { accountChoiceFromRole } from '@/src/lib/signup-flow';
import type { TokenPair } from '@/src/shared/dto/auth';
import { Roles } from '@/src/shared/enums';
import { clearFunnel, patchFunnel } from '@/src/store/funnel';

// =============================================================================
// What every sign-up and sign-in does once the server answered with a
// TokenPair (2026-12-17): store the session (storeAuthSession), then the name
// step for a new account or one with no name yet, else the root gate
// (postAuthDestination). The decisions are in src/lib/post-auth.ts.
// -----------------------------------------------------------------------------
// A completion that throws (storage) keeps the pair: the server has already
// made or signed in the account, so the screen's next press finishes it
// (`retryPending`) instead of sending the request again (a second sign-up
// would answer EMAIL_IN_USE).
// =============================================================================

export interface FinishOptions {
  /** This pair came from POST /auth/password/signup. */
  passwordSignUp?: boolean;
  /** A name the sign-in itself gave (Apple, first sign-in only). */
  fullName?: string;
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

export function useAuthFinish() {
  const router = useRouter();
  const navigation = useNavigation();
  const pending = useRef<{ pair: TokenPair; options: FinishOptions } | null>(null);

  async function complete(pair: TokenPair, options: FinishOptions): Promise<void> {
    const destination = postAuthDestination({ pair, passwordSignUp: options.passwordSignUp });
    await storeAuthSession(pairForStorage(pair, destination));
    // A draft from an earlier attempt belongs to nobody once the role is
    // confirmed; until then /role still reads its referral code.
    if (postAuthCleanup(pair.user).clearFunnel) await clearFunnel();
    if (destination === POST_AUTH_DESTINATIONS.Name) {
      const role = pair.user.role === Roles.PRODUCER ? Roles.PRODUCER : Roles.TALENT;
      await patchFunnel({
        acct: accountChoiceFromRole(role),
        fullName: options.fullName ?? pair.user.fullName ?? '',
      });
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
