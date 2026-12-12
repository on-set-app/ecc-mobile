import { useNavigation, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { useConfirmSheet, useToast } from '@/src/design/components';
import {
  accountExistsCopy,
  signInRetryFailure,
  signInRetryInput,
  type AccountExistsState,
} from '@/src/lib/account-exists';
import { setRole as setRoleApi, verifyOtp } from '@/src/lib/auth-client';
import { SIGNUP_ENTRY_ROUTE } from '@/src/lib/auth-routes';
import { enterSignedIn } from '@/src/lib/sign-out';
import { roleFromAccountChoice, signInCompletionPlan } from '@/src/lib/signup-flow';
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

/** Back to the email screen, popping to it when it is still in the stack. */
export function goToEmailEntry(router: AppRouter): void {
  if (router.canDismiss()) router.dismissTo(SIGNUP_ENTRY_ROUTE as never);
  else router.replace(SIGNUP_ENTRY_ROUTE as never);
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
  const toast = useToast();
  const confirmSheet = useConfirmSheet();

  /**
   * Session → draft → role → the root gate. `signupSent` says whether the
   * verify that produced `pair` carried the `signup` block: without it the
   * account existed before, and nothing of the draft is applied to it.
   */
  async function finish(pair: TokenPair, options: { signupSent: boolean }): Promise<void> {
    await setSession(pair);
    const draft = await getFunnel();
    const plan = signInCompletionPlan({
      signupSent: options.signupSent,
      isNewAccount: pair.isNewAccount,
      roleConfirmed: pair.user.roleConfirmed,
      draftRole: options.signupSent ? roleFromAccountChoice(draft.acct) : null,
    });

    // Only a server older than set 1 gets here with a signup block and a
    // finished account (a current one answers ACCOUNT_EXISTS instead). A
    // half-made account the server completed is a new one: no toast, the
    // picked role is applied below.
    if (plan.tellAlreadyRegistered) {
      toast.showInfo(t('auth.verify.alreadyRegistered'), { id: 'otp-existing-account' });
    }
    // A new talent's name and stage name are read by the profile wizard,
    // which clears the draft once the profile is saved.
    if (plan.funnel === 'clear') await clearFunnel();
    else await patchFunnel({ email: undefined, consent: undefined });
    if (plan.clearPrelaunchRole) {
      try {
        await clearPrelaunchRole();
      } catch {
        /* best-effort — it is never applied to this account either */
      }
    }

    // POST /auth/role issues no new JWT, so the local pair is patched too
    // (markRoleConfirmed); without it the root gate bounces to /role and the
    // profile probe reports 'missing'. A failed call is not fatal: the gate
    // sends the user to /role, which pre-selects the card they picked.
    if (plan.roleToConfirm) {
      try {
        await setRoleApi({
          role: plan.roleToConfirm,
          accountType: plan.roleToConfirm === Roles.TALENT ? 'ADULT_TALENT' : 'AGENT_CLIENT',
        });
        markRoleConfirmed(plan.roleToConfirm);
      } catch {
        /* swallow — the user lands on /role to retry */
      }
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
          onPress: () => goToEmailEntry(router),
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
      const failure = signInRetryFailure(err);
      handlers.onFailed(failure.errorKey, failure.clearCode);
    } finally {
      handlers.onBusy(false);
    }
  }

  return { finish, showAccountExists };
}
