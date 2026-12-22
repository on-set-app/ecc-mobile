import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { EmptyState } from '@/src/design/components';
import { safeBack } from '@/src/lib/safe-back';
import { SettingsPage } from '@/src/screens/settings/SettingsPage';

// =============================================================================
// Unknown route (N-08). Replaces Expo Router's English "Unmatched Route"
// page with ON-SET copy in the user's language, in the app's own frame: the
// round Back and the compact title drawn in the page, then one card with
// what happened and the way home. Back falls back to home when there is no
// history (a link opened cold). Home is `/`, which routes by session and role.
// =============================================================================

const HOME_HREF = '/';

export default function NotFoundScreen() {
  const { t } = useTranslation();
  const router = useRouter();

  return (
    <SettingsPage title={t('common.notFoundScreen.title')} onBack={() => safeBack(router, HOME_HREF)}>
      <EmptyState
        message={t('common.notFoundScreen.message')}
        action={{ label: t('common.notFoundScreen.home'), onPress: () => router.replace(HOME_HREF) }}
      />
    </SettingsPage>
  );
}
