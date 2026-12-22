import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { withTalentRoute } from '@/src/lib/route-guard';
import { safeBack } from '@/src/lib/safe-back';
import { SuccessScreen } from '@/src/screens/detail/SuccessScreen';

// =============================================================================
// You're booked — shown once the talent accepts an offer. View shoot details
// goes back to the booking, which re-reads it (the accept response does not
// carry the producer's phone; the booking's own read does).
// =============================================================================

function AcceptedScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  return (
    <SuccessScreen
      heading={t('bookings.accepted.heading')}
      title={t('bookings.accepted.title')}
      body={t('bookings.accepted.body')}
      action={{
        label: t('bookings.accepted.viewShoot'),
        onPress: () => safeBack(router, '/my-applications'),
      }}
    />
  );
}

export default withTalentRoute(AcceptedScreen);
