import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { Notice, QuietFadeIn } from '@/src/design/components';

// =============================================================================
// The small "seat earned" moment on Invite friends: shown when seatsTotal grew
// since this account's last visit. The design's amber note (Notice) in the
// content flow, faded in as every success moment is (QuietFadeIn), simply
// there under Reduce Motion.
// =============================================================================

export function SeatEarnedNote({ earned, seatsLeft }: { earned: number; seatsLeft: number }) {
  const { t } = useTranslation();
  const message = t('referral.invite.seatEarned', { count: earned, left: seatsLeft });

  return (
    <QuietFadeIn>
      <View accessible accessibilityRole="text" accessibilityLiveRegion="polite" accessibilityLabel={message}>
        <Notice message={message} />
      </View>
    </QuietFadeIn>
  );
}
