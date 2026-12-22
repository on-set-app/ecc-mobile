import * as Clipboard from 'expo-clipboard';
import { useTranslation } from 'react-i18next';
import { Linking } from 'react-native';

import { useConfirmSheet, useToast } from '@/src/design/components';
import { SUPPORT_EMAIL, supportMailUrl, type SupportMail } from '@/src/lib/support-mail';

// =============================================================================
// Send a support email from the person's own email app (src/lib/support-mail).
// Where no email app is set up, a sheet gives the address with a Copy
// action, so the request can still be sent from anywhere.
// =============================================================================

export function useSupportMail(): (mail: SupportMail) => Promise<void> {
  const { t } = useTranslation();
  const confirmSheet = useConfirmSheet();
  const toast = useToast();

  return async (mail) => {
    // Built first: only the email app's absence may lead to the sheet below.
    const url = supportMailUrl(mail);
    try {
      // openURL rejects when nothing handles mailto; canOpenURL would also
      // need the scheme declared on iOS, so it is not asked first.
      await Linking.openURL(url);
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
    }
  };
}
