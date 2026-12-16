import * as Clipboard from 'expo-clipboard';
import { useTranslation } from 'react-i18next';
import { Linking, Share } from 'react-native';

import { useToast } from '@/src/design/components';
import { inviteShareMessageKey, whatsappShareUrl } from '@/src/lib/referral-invite';

// =============================================================================
// Share and Copy on Invite friends (referral contract §5). WhatsApp first: the
// app opens `whatsapp://send?text=` directly (no canOpenURL, which on iOS
// needs a declared query scheme and so a native change); when WhatsApp is not
// there the open fails and the system share sheet takes over. The text is a
// fixed, friendly line in the app's language with the invite link in it.
// =============================================================================

export function useInviteSharing(link: string) {
  const { t } = useTranslation();
  const toast = useToast();
  const message = t(inviteShareMessageKey(), { link });

  const shareWithSystem = async (): Promise<void> => {
    try {
      await Share.share({ message });
    } catch {
      // No share sheet: copying still gets the link out.
      await copyLink();
    }
  };

  const shareOnWhatsApp = async (): Promise<void> => {
    try {
      await Linking.openURL(whatsappShareUrl(message));
    } catch {
      await shareWithSystem();
    }
  };

  const copyLink = async (): Promise<void> => {
    try {
      await Clipboard.setStringAsync(link);
      toast.showSuccess(t('referral.invite.copied'));
    } catch {
      toast.showError(t('common.errorGeneric'));
    }
  };

  return { shareOnWhatsApp, shareWithSystem, copyLink };
}
