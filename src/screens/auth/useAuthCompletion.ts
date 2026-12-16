import { useNavigation, useRouter } from 'expo-router';
import { useRef } from 'react';
import { useTranslation } from 'react-i18next';

import { useConfirmSheet } from '@/src/design/components';
import {
  accountExistsCopy,
  signInRetryFailure,
  signInRetryInput,
  type AccountExistsState,
} from '@/src/lib/account-exists';
import { setRole as setRoleApi, verifyOtp } from '@/src/lib/auth-client';
import { AUTH_INTENTS, AUTH_ROUTES, type AuthIntent } from '@/src/lib/auth-routes';
import { enterSignedIn } from '@/src/lib/sign-out';
import {
  SIGN_IN_COMPLETION_ERROR_KEY,
  SignInCompletionError,
  draftAfterRoleCall,
  isSignInCompletionError,
  roleFromAccountChoice,
  signInCompletionPlan,
  type SignInCompletionPlan,
} from '@/src/lib/signup-flow';
import type { TokenPair } from '@/src/shared/dto/auth';
import { Roles } from '@/src/shared/enums';
import { clearFunnel, getFunnel, patchFunnel } from '@/src/store/funnel';
import { clearPrelaunchRole } from '@/src/store/prelaunchRole';
import { markRoleConfirmed, setSession } from '@/src/store/session';

// =============================================================================
// What the code screen and the name step share once a verify has answered:
// storing the session and leaving the signed-out screens, the set-1
// ACCOUNT_EXISTS sheet, and the way back to email entry. The decisions are
// in src/lib/signup-flow.ts; this only carries them out.
// =============================================================================

type AppRouter = ReturnType<typeof useRouter>;

/**
 * Back to the email screen, popping to it when it is still in the stack. The
 * email screen reads its intent from the `intent` param on every render, so
 * the one passed here is what it shows either way — popped to (the params
 * given here become the route's) or mounted fresh. The typed address is the
 * screen's own state and survives the pop.
 */
export function goToEmailEntry(router: AppRouter, intent: AuthIntent): void {
  const href = { pathname: AUTH_ROUTES.Email, params: { intent } } as never;
  if (router.canDismiss()) router.dismissTo(href);
  else router.replace(href);
}

export interface AccountExistsHandlers {
  /** "Sign in" started or ended. */
  onBusy: (busy: boolean) => void;
  /** "Sign in" failed: the line to show, and whether the code is dead. */
  onFailed: (errorKey: string, codeIsDead: boolean) => void;
}

export function useAuthCompletion(email: string | undefined) {
  const { t } = useTranslation();
  const router = useRouter();
  const navigation = useNavigation();
  const confirmSheet = useConfirmSheet();

  // A verify that succeeded and whose completion threw. The server has
  // consumed the code, so the pair is all there is: it is kept here and
  // completion is run again instead of another verify. The plan is kept
  // once made, because the draft it was read from may be gone by the retry.
  const pending = useRef<{
    pair: TokenPair;
    signupSent: boolean;
    plan: SignInCompletionPlan | null;
  } | null>(null);

  /**
   * Session → draft → role → the root gate. `signupSent` says whether the
   * verify that produced `pair` carried the `signup` block: without it the
   * account existed before, and nothing of the draft is applied to it; with
   * it POST /auth/role always follows.
   *
   * Throws SignInCompletionError when a step fails (storage); the caller
   * shows a line and its primary action calls `retryFinish`.
   */
  async function finish(pair: TokenPair, options: { signupSent: boolean }): Promise<void> {
    pending.current = { pair, signupSent: options.signupSent, plan: null };
    await retryFinish();
  }

  const hasPendingFinish = (): boolean => pending.current !== null;

  async function retryFinish(): Promise<void> {
    const attempt = pending.current;
    if (!attempt) return;
    try {
      await complete(attempt);
    } catch (cause) {
      throw new SignInCompletionError(cause);
    }
    pending.current = null;
  }

  async function complete(attempt: NonNullable<typeof pending.current>): Promise<void> {
    const { pair, signupSent } = attempt;
    await setSession(pair);
    if (!attempt.plan) {
      const draft = await getFunnel();
      attempt.plan = signInCompletionPlan({
        signupSent,
        draftRole: signupSent ? roleFromAccountChoice(draft.acct) : null,
      });
    }
    const { plan } = attempt;

    // A talent's name and stage name are read by the profile wizard, which
    // clears the draft once the profile is saved.
    if (plan.funnel === 'clear') await clearFunnel();
    else await patchFunnel({ email: undefined, consent: undefined });
    if (plan.clearPrelaunchRole) {
      try {
        await clearPrelaunchRole();
      } catch {
        /* best-effort — it is never applied to this account either */
      }
    }

    // Every sign-up verify is followed by POST /auth/role, whatever the
    // answer says about the row (`isNewAccount`, `roleConfirmed`): the
    // server may have finished a half-made one. setRole stores the pair the
    // call returns; markRoleConfirmed re-runs the profile probe with it.
    // A failed or refused call is not fatal — the root gate takes over:
    // an unconfirmed role lands on /role (the picked card pre-selected), a
    // confirmed one on that role's onboarding.
    if (plan.roleToConfirm) {
      let confirmed = false;
      try {
        await setRoleApi({
          role: plan.roleToConfirm,
          accountType: plan.roleToConfirm === Roles.TALENT ? 'ADULT_TALENT' : 'AGENT_CLIENT',
        });
        markRoleConfirmed(plan.roleToConfirm);
        confirmed = true;
      } catch {
        /* swallow — the gate decides where the user goes */
      }
      const draftFate = draftAfterRoleCall({
        confirmed,
        pickedRole: plan.roleToConfirm,
        accountRole: pair.user.role,
        accountRoleConfirmed: pair.user.roleConfirmed,
      });
      if (draftFate === 'clear') await clearFunnel();
    }

    enterSignedIn(navigation, router);
  }

  /**
   * ACCOUNT_EXISTS (SET1-CONTRACT.md §A1), the race safety net: the address
   * got a finished account between the two verifies. "Sign in" sends the
   * same, still-valid code again as a plain login; "Use another email" goes
   * back to email entry. The draft stays on disk until the next address
   * reaches the account-type screen, which drops what was typed for this
   * one (accountTypeDraftPatch) — nothing of it is carried over.
   */
  function showAccountExists(
    state: AccountExistsState,
    code: string,
    handlers: AccountExistsHandlers,
  ): void {
    const copy = accountExistsCopy(state);
    // No cancel row: the contract gives the sheet two actions.
    confirmSheet.show({
      title: t(copy.titleKey),
      message: copy.messageKey ? t(copy.messageKey) : undefined,
      actions: [
        {
          label: t('auth.accountExists.signIn'),
          variant: 'primary',
          onPress: () => void signInExisting(code, handlers),
        },
        {
          label: t('auth.accountExists.useAnotherEmail'),
          variant: 'secondary',
          // The sheet only follows a sign-up verify: another address is
          // another sign-up.
          onPress: () => goToEmailEntry(router, AUTH_INTENTS.SignUp),
        },
      ],
    });
  }

  async function signInExisting(code: string, handlers: AccountExistsHandlers): Promise<void> {
    if (!email) return;
    handlers.onBusy(true);
    try {
      const pair = await verifyOtp(signInRetryInput(email, code));
      await finish(pair, { signupSent: false });
    } catch (err) {
      if (isSignInCompletionError(err)) {
        // Signed in on the server, not stored here: the code is not at fault.
        handlers.onFailed(SIGN_IN_COMPLETION_ERROR_KEY, false);
        return;
      }
      const failure = signInRetryFailure(err);
      handlers.onFailed(failure.errorKey, failure.clearCode);
    } finally {
      handlers.onBusy(false);
    }
  }

  return { finish, hasPendingFinish, retryFinish, showAccountExists };
}
