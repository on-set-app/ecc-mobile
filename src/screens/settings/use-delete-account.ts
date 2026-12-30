import { useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useConfirmSheet, useToast } from '@/src/design/components';
import { ApiError, apiRequest } from '@/src/lib/api';
import { apiErrorCopy } from '@/src/lib/api-error-copy';
import { signOutToWelcome } from '@/src/lib/sign-out';
import { SUPPORT_EMAIL } from '@/src/lib/support-requests';

// =============================================================================
// Delete my account (Settings → Privacy & security → Safety; App Store
// Review Guideline 5.1.1(v)). A confirm sheet says what happens (a producer
// also loses their project teams, UX phase B6); confirming sends
// DELETE /v1/me, then a toast and sign out. A suspended account cannot
// delete itself (it would hide the suspension): the server answers
// ACCOUNT_SUSPENDED and the sheet points to support.
// =============================================================================

/** Backend account resource — DELETE removes the signed-in user. */
const ME_PATH = '/me';
/** Server error code for a suspended account trying to delete itself. */
const ACCOUNT_SUSPENDED_CODE = 'ACCOUNT_SUSPENDED';

/** The ConfirmAnchor around the Delete account row: the warning grows from it. */
export const DELETE_ACCOUNT_ANCHOR = 'delete-account';

export function useDeleteAccount(isProducer: boolean): { ask: () => void; deleting: boolean } {
  const { t } = useTranslation();
  const router = useRouter();
  const toast = useToast();
  const confirmSheet = useConfirmSheet();
  const [deleting, setDeleting] = useState(false);
  const inFlight = useRef(false);

  const deleteAccount = async () => {
    if (inFlight.current) return;
    inFlight.current = true;
    setDeleting(true);
    try {
      await apiRequest<void>(ME_PATH, { method: 'DELETE' });
      toast.showSuccess(t('settings.deleteDone'));
      await signOutToWelcome(router);
    } catch (err) {
      if (err instanceof ApiError && err.code === ACCOUNT_SUSPENDED_CODE) {
        confirmSheet.show({
          title: t('settings.errors.suspendedTitle'),
          message: t('settings.errors.suspended', { email: SUPPORT_EMAIL }),
          actions: [{ label: t('common.ok'), variant: 'primary', onPress: () => undefined }],
        });
        return;
      }
      toast.showError(apiErrorCopy(err, t, { fallbackKey: 'settings.errors.delete' }));
    } finally {
      inFlight.current = false;
      setDeleting(false);
    }
  };

  const ask = () => {
    confirmSheet.show({
      anchor: DELETE_ACCOUNT_ANCHOR,
      title: t('settings.deleteConfirmTitle'),
      message: isProducer
        ? `${t('settings.deleteConfirmBody')}\n\n${t('settings.deleteConfirmProducer')}`
        : t('settings.deleteConfirmBody'),
      cancelLabel: t('common.cancel'),
      actions: [
        {
          label: t('settings.deleteConfirmCta'),
          variant: 'destructive',
          onPress: () => void deleteAccount(),
        },
      ],
    });
  };

  return { ask, deleting };
}
