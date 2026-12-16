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
import {
  referralFailureFromError,
  roleCallReferralCode,
  type ReferralFailure,
} from '@/src/lib/referral-signup';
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
import { clearPendingInvite, getPendingInvite } from '@/src/store/referral';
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

/**
 * POST /auth/role refused the talent's referral code (referral contract §4).
 * The account and session already exist: the name step shows the failure
 * under its Referral code field, and its button retries the role call alone
 * (`retryFinish`).
 */
export class ReferralRoleError extends Error {
  constructor(public readonly failure: ReferralFailure) {
    super(`Referral refused: ${failure.kind}`);
    this.name = 'ReferralRoleError';
  }
}

export function isReferralRoleError(value: unknown): value is ReferralRoleError {
  return value instanceof ReferralRoleError;
}

export interface FinishOptions {
  signupSent: boolean;
  /**
   * The caller shows the Referral code field (the name step): a referral
   * refusal stops here as a ReferralRoleError instead of handing over to the
   * root gate. Without it (the code screen) the gate takes over as for any
   * failed role call, and /role asks for the code.
   */
  stayOnReferralError?: boolean;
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
  // `roleOnly`: everything up to POST /auth/role is done and only that call
  // is left (it was refused for the referral code).
  const pending = useRef<{
    pair: TokenPair;
    signupSent: boolean;
    stayOnReferralError: boolean;
    plan: SignInCompletionPlan | null;
    roleOnly: boolean;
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
  async function finish(pair: TokenPair, options: FinishOptions): Promise<void> {
    pending.current = {
      pair,
      signupSent: options.signupSent,
      stayOnReferralError: options.stayOnReferralError ?? false,
      plan: null,
      roleOnly: false,
    };
    await retryFinish();
  }

  const hasPendingFinish = (): boolean => pending.current !== null;

  async function retryFinish(): Promise<void> {
    const attempt = pending.current;
    if (!attempt) return;
    try {
      await complete(attempt);
    } catch (cause) {
      // Kept pending: the next press redoes the role call alone.
      if (isReferralRoleError(cause)) throw cause;
      throw new SignInCompletionError(cause);
    }
    pending.current = null;
  }

  async function complete(attempt: NonNullable<typeof pending.current>): Promise<void> {
    const { pair } = attempt;
    // Read before the draft may be cleared, and again on a role-only retry:
    // the name step stores the field's latest value there first.
    const draft = await getFunnel();
    if (!attempt.roleOnly) await prepareSession(attempt, draft);
    const plan = attempt.plan as SignInCompletionPlan;

    // Every sign-up verify is followed by POST /auth/role, whatever the
    // answer says about the row (`isNewAccount`, `roleConfirmed`): the
    // server may have finished a half-made one. setRole stores the pair the
    // call returns; markRoleConfirmed re-runs the profile probe with it.
    // A failed or refused call is not fatal — the root gate takes over:
    // an unconfirmed role lands on /role (the picked card pre-selected), a
    // confirmed one on that role's onboarding.
    if (plan.roleToConfirm) {
      let confirmed = false;
      // Talents only (referral contract §4): the field, else an invite
      // link's code. A producer's call is unchanged.
      const referralCode = roleCallReferralCode({
        role: plan.roleToConfirm,
        fieldCode: draft.referralCode,
        pendingInvite: await getPendingInvite(),
      });
      try {
        await setRoleApi({
          role: plan.roleToConfirm,
          accountType: plan.roleToConfirm === Roles.TALENT ? 'ADULT_TALENT' : 'AGENT_CLIENT',
          ...(referralCode ? { referralCode } : {}),
        });
        markRoleConfirmed(plan.roleToConfirm);
        confirmed = true;
        if (plan.roleToConfirm === Roles.TALENT) await clearPendingInvite();
      } catch (err) {
        const failure = referralFailureFromError(err);
        if (failure && attempt.stayOnReferralError) {
          attempt.roleOnly = true;
          throw new ReferralRoleError(failure);
        }
        /* otherwise swallow — the gate decides where the user goes */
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

  /** Session, plan and draft: everything before POST /auth/role. */
  async function prepareSession(
    attempt: NonNullable<typeof pending.current>,
    draft: Awaited<ReturnType<typeof getFunnel>>,
  ): Promise<void> {
    await setSession(attempt.pair);
    if (!attempt.plan) {
      attempt.plan = signInCompletionPlan({
        signupSent: attempt.signupSent,
        draftRole: attempt.signupSent ? roleFromAccountChoice(draft.acct) : null,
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
