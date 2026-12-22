import * as Clipboard from 'expo-clipboard';
import { useTranslation } from 'react-i18next';
import { Linking } from 'react-native';

import { useConfirmSheet, useToast } from '@/src/design/components';
import {
  SUPPORT_EMAIL,
  submitGeneralConcern,
  submitSupportRequest,
  type GeneralConcern,
  type SubmitDeps,
  type SubmitOutcome,
  type SupportRequest,
} from '@/src/lib/support-requests';

// =============================================================================
// The submit actions of Help & support and Report a concern, wired to the
// device (src/lib/support-requests.ts), resolving to the submit outcome.
// While requests are handed to the email app, a handoff says to finish
// sending there (an info toast, never a success), and a device with no
// email app gets a sheet with the support address and Copy (outcome
// 'failed').
// =============================================================================

export function useSupportRequests(): {
  submitSupportRequest: (request: SupportRequest) => Promise<SubmitOutcome>;
  submitGeneralConcern: (concern: GeneralConcern) => Promise<SubmitOutcome>;
} {
  const { t } = useTranslation();
  const confirmSheet = useConfirmSheet();
  const toast = useToast();

  const deps: SubmitDeps = {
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

  const sayIfHandedOff = (outcome: SubmitOutcome): SubmitOutcome => {
    if (outcome === 'handedOff') toast.showInfo(t('support.finishInEmailApp'));
    return outcome;
  };

  return {
    submitSupportRequest: (request) => submitSupportRequest(request, deps).then(sayIfHandedOff),
    submitGeneralConcern: (concern) => submitGeneralConcern(concern, deps).then(sayIfHandedOff),
  };
}
