import * as Clipboard from 'expo-clipboard';
import { useTranslation } from 'react-i18next';
import { Linking } from 'react-native';

import { useConfirmSheet, useToast } from '@/src/design/components';
import { apiErrorCopy } from '@/src/lib/api-error-copy';
import type { FieldErrorMap, ServerFormErrors } from '@/src/lib/form-errors';
import { submitGeneralReport } from '@/src/lib/report-client';
import { createSupportRequest } from '@/src/lib/support-client';
import {
  SUPPORT_EMAIL,
  retryWait,
  submitGeneralConcern,
  submitSupportRequest,
  type ConcernField,
  type GeneralConcern,
  type SubmitDeps,
  type SubmitRefusal,
  type SubmitResult,
  type SupportField,
  type SupportRequest,
} from '@/src/lib/support-requests';

// =============================================================================
// The submit actions of Help & support and Report a concern, wired to the
// API and the device (src/lib/support-requests.ts), resolving to the result.
//   - 'sent': a success toast ("Request sent" / "Report sent").
//   - 'handedOff' (a server without B8): an info toast saying to finish
//     sending in the email app, never a success; a device with no email app
//     gets a sheet with the support address and Copy (result 'failed').
//   - a refusal: `refusalErrors` turns it into the form's errors (a field,
//     the tick, or the one message above the button), or says it in a toast
//     when it is not about the form (no reply, a 5xx).
// =============================================================================

export interface SupportRequestActions {
  submitSupportRequest: (request: SupportRequest) => Promise<SubmitResult<SupportField>>;
  submitGeneralConcern: (concern: GeneralConcern) => Promise<SubmitResult<ConcernField>>;
  /**
   * A refusal as the form's errors; null when it was said in a toast. A
   * refused tick goes under `consentField`, or in the message without one.
   */
  refusalErrors: <F extends string>(
    refusal: SubmitRefusal<F>,
    fieldMessage: (field: F) => string,
    consentField?: F,
  ) => ServerFormErrors<F> | null;
}

export function useSupportRequests(): SupportRequestActions {
  const { t } = useTranslation();
  const confirmSheet = useConfirmSheet();
  const toast = useToast();

  const deps: SubmitDeps = {
    sendSupportRequest: createSupportRequest,
    sendReport: submitGeneralReport,
    openMailApp: async (url) => {
      try {
        // openURL rejects when nothing handles mailto; canOpenURL would also
        // need the scheme declared on iOS, so it is not asked first.
        await Linking.openURL(url);
        return true;
      } catch {
        confirmSheet.show({
          title: t('support.noMailTitle'),
          message: t('support.noMailBody', { email: SUPPORT_EMAIL }),
          cancelLabel: t('common.done'),
          actions: [
            {
              label: t('support.copyEmail'),
              variant: 'secondary',
              onPress: () => {
                void Clipboard.setStringAsync(SUPPORT_EMAIL)
                  .then(() => toast.showSuccess(t('support.emailCopied')))
                  .catch(() => undefined);
              },
            },
          ],
        });
        return false;
      }
    },
  };

  const announce =
    (sentKey: string) =>
    <F extends string>(result: SubmitResult<F>): SubmitResult<F> => {
      if (result.outcome === 'sent') toast.showSuccess(t(sentKey));
      if (result.outcome === 'handedOff') toast.showInfo(t('support.finishInEmailApp'));
      return result;
    };

  const rateLimitedMessage = (retryAfterSeconds: number | null): string => {
    if (retryAfterSeconds === null) return t('support.errors.rateLimited');
    const wait = retryWait(retryAfterSeconds);
    return t(wait.unit === 'hours' ? 'support.errors.rateLimitedHours' : 'support.errors.rateLimitedMinutes', {
      count: wait.count,
    });
  };

  const refusalErrors = <F extends string>(
    refusal: SubmitRefusal<F>,
    fieldMessage: (field: F) => string,
    consentField?: F,
  ): ServerFormErrors<F> | null => {
    const onField = (field: F, message: string): ServerFormErrors<F> => ({
      fields: { [field]: message } as FieldErrorMap<F>,
      message: null,
    });
    switch (refusal.kind) {
      case 'field':
        return onField(refusal.field, fieldMessage(refusal.field));
      case 'consent':
        return consentField === undefined
          ? { fields: {}, message: t('concern.errors.consent') }
          : onField(consentField, t('concern.errors.consent'));
      case 'rateLimited':
        return { fields: {}, message: rateLimitedMessage(refusal.retryAfterSeconds) };
      case 'suspended':
        return { fields: {}, message: t('common.errors.codes.accountSuspended') };
      case 'other':
        toast.showServerError(apiErrorCopy(refusal.error, t, { fallbackKey: 'support.errors.sendFailed' }));
        return null;
    }
  };

  return {
    submitSupportRequest: (request) => submitSupportRequest(request, deps).then(announce('support.sent')),
    submitGeneralConcern: (concern) => submitGeneralConcern(concern, deps).then(announce('concern.sent')),
    refusalErrors,
  };
}
