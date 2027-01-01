import { useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform } from 'react-native';

import { useConfirmSheet, useToast } from '@/src/design/components';
import {
  DELETION_METHODS,
  chooseDeletionMethod,
  deletionFailure,
  restorableUntilText,
  switchDeletionMethod,
  type DeletionMethod,
  type DeletionMethodChoice,
  type DeletionProof,
  type DeletionResult,
} from '@/src/lib/account-deletion';
import { deleteAccountLegacy, loadDeletionFlow, requestAccountDeletion } from '@/src/lib/account-deletion-client';
import { apiErrorCopy } from '@/src/lib/api-error-copy';
import { isAppleSignInAvailable, isGoogleSignInAvailable } from '@/src/lib/native-sign-in';
import { signOutToWelcome } from '@/src/lib/sign-out';
import { SUPPORT_EMAIL } from '@/src/lib/support-requests';

// =============================================================================
// Delete my account (Settings → Privacy & security → Safety; App Store
// Review Guideline 5.1.1(v)), the logic behind app/delete-account.tsx.
//   * On arrival: GET /v1/me/deletion says how this account confirms. The
//     method asked for is chosen in src/lib/account-deletion.ts (the
//     password first, then Apple or Google, the platform's own first, then
//     an emailed code); the account's other methods are a second choice.
//     A server without the route (404) gets today's DELETE /v1/me, with the
//     same explanation: it already holds the account for the week.
//   * Delete: the confirmation dialog, then the proof (the typed password or
//     code, or a fresh Apple / Google sign-in), then POST /v1/me/deletion.
//   * Done: the server has signed the account out everywhere; the app signs
//     out here as before and the toast says until when a sign-in brings the
//     account back.
//   * A suspended account cannot delete itself (it would hide the
//     suspension): the server answers ACCOUNT_SUSPENDED and a dialog points
//     to support.
// =============================================================================

/** The ConfirmAnchor around the delete button: the confirmation grows from it. */
export const DELETE_ACCOUNT_ANCHOR = 'delete-account';

/** The done toast carries a date to read: it stays longer than a plain success. */
const DONE_TOAST_MS = 8000;

export type DeleteAccountLoad =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'legacy' }
  | { status: 'reauth'; choice: DeletionMethodChoice };

/** What the screen hears back when a delete did not go through. */
export type DeleteAccountProblem =
  | { kind: 'field'; method: DeletionMethod; message: string }
  | { kind: 'message'; message: string };

export interface DeleteAttempt {
  /**
   * The proof for the method asked for, once the person confirmed: the typed
   * password or code, or a fresh Apple / Google sign-in. Null when the
   * provider's sheet was closed (nothing to say).
   */
  proof: () => Promise<DeletionProof | null>;
  onProblem: (problem: DeleteAccountProblem) => void;
}

/** GET /v1/me/deletion and this device's sign-in options, as the page's state. */
async function fetchDeleteAccountLoad(t: (key: string) => string): Promise<DeleteAccountLoad> {
  const [flow, apple] = await Promise.all([loadDeletionFlow(), isAppleSignInAvailable()]);
  if (flow.kind === 'legacy') return { status: 'legacy' };
  if (flow.kind === 'error') {
    return { status: 'error', message: apiErrorCopy(flow.error, t, { fallbackKey: 'accountDeletion.errors.load' }) };
  }
  const device = { platform: Platform.OS, apple, google: isGoogleSignInAvailable() };
  return { status: 'reauth', choice: chooseDeletionMethod(flow.methods, device) };
}

export function useDeleteAccount() {
  const { t, i18n } = useTranslation();
  const router = useRouter();
  const toast = useToast();
  const confirmSheet = useConfirmSheet();
  const [load, setLoad] = useState<DeleteAccountLoad>({ status: 'loading' });
  const [deleting, setDeleting] = useState(false);
  const inFlight = useRef(false);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  /**
   * Read how the account confirms. `showLoading`: the spinner meanwhile (a
   * retry; the first read starts on it). `quiet`: the page stays as it is,
   * and a failed read changes nothing (the re-read after a refusal).
   */
  const read = async ({ showLoading = false, quiet = false }: { showLoading?: boolean; quiet?: boolean } = {}) => {
    if (showLoading) setLoad({ status: 'loading' });
    const next = await fetchDeleteAccountLoad(t);
    if (!mounted.current || (quiet && next.status === 'error')) return;
    setLoad(next);
  };

  // The first read: the page starts on the spinner.
  useEffect(() => {
    let cancelled = false;
    void fetchDeleteAccountLoad(t).then((next) => {
      if (!cancelled) setLoad(next);
    });
    return () => {
      cancelled = true;
    };
    // Once, on arrival.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const method = load.status === 'reauth' ? load.choice.primary : null;

  const switchTo = (next: DeletionMethod) => {
    setLoad((current) =>
      current.status === 'reauth' ? { status: 'reauth', choice: switchDeletionMethod(current.choice, next) } : current,
    );
  };

  const done = async (result: DeletionResult | null) => {
    const lang = i18n.language === 'en' ? 'en' : 'ar';
    const date = result ? restorableUntilText(result.restorableUntil, lang) : null;
    toast.showSuccess(date ? t('settings.deleteDone', { date }) : t('settings.deleteDoneNoDate'), {
      durationMs: DONE_TOAST_MS,
    });
    await signOutToWelcome(router);
  };

  const suspended = () => {
    confirmSheet.show({
      title: t('settings.errors.suspendedTitle'),
      message: t('settings.errors.suspended', { email: SUPPORT_EMAIL }),
      actions: [{ label: t('common.ok'), variant: 'primary', onPress: () => undefined }],
    });
  };

  const send = async (attempt: DeleteAttempt) => {
    if (inFlight.current) return;
    inFlight.current = true;
    setDeleting(true);
    const sentWith = load.status === 'legacy' ? null : method;
    try {
      if (load.status === 'legacy') {
        await deleteAccountLegacy();
        await done(null);
        return;
      }
      let proof: DeletionProof | null;
      try {
        proof = await attempt.proof();
      } catch {
        // The provider's own sheet failed (not closed): no request was sent.
        attempt.onProblem({ kind: 'message', message: t('auth.social.failed') });
        return;
      }
      if (!proof) return;
      await done(await requestAccountDeletion(proof));
    } catch (err) {
      const failure = deletionFailure(err, sentWith);
      switch (failure.kind) {
        case 'suspended':
          suspended();
          break;
        case 'field':
          if (sentWith) attempt.onProblem({ kind: 'field', method: sentWith, message: t(failure.key) });
          break;
        case 'message':
          attempt.onProblem({ kind: 'message', message: t(failure.key) });
          break;
        case 'reload':
          attempt.onProblem({ kind: 'message', message: t(failure.key) });
          void read({ quiet: true });
          break;
        default:
          attempt.onProblem({
            kind: 'message',
            message: apiErrorCopy(err, t, { fallbackKey: 'settings.errors.delete' }),
          });
      }
    } finally {
      inFlight.current = false;
      if (mounted.current) setDeleting(false);
    }
  };

  /** The last step: the confirmation dialog, then the proof and the request. */
  const confirm = (attempt: DeleteAttempt) => {
    if (inFlight.current) return;
    confirmSheet.show({
      anchor: DELETE_ACCOUNT_ANCHOR,
      title: t('settings.deleteConfirmTitle'),
      message: t('settings.deleteConfirmBody'),
      cancelLabel: t('common.cancel'),
      actions: [
        {
          label: t('settings.deleteConfirmCta'),
          variant: 'destructive',
          onPress: () => void send(attempt),
        },
      ],
    });
  };

  return { load, method, deleting, retry: () => void read({ showLoading: true }), switchTo, confirm };
}

/** The Apple or Google methods, which confirm with the provider's own sheet. */
export function isProviderMethod(method: DeletionMethod | null): method is 'APPLE' | 'GOOGLE' {
  return method === DELETION_METHODS.Apple || method === DELETION_METHODS.Google;
}
