import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { withTalentRoute } from '@/src/lib/route-guard';
import { safeBack } from '@/src/lib/safe-back';
import { SuccessScreen } from '@/src/screens/detail/SuccessScreen';

// =============================================================================
// Application sent — replaces the apply screen once the application is in.
// View applications opens My applications; Done goes back to the role, which
// re-reads it and shows it applied.
// =============================================================================

function AppliedScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  return (
    <SuccessScreen
      art="next-scene"
      title={t('applications.applySuccess')}
      body={t('roles.applied.body')}
      primary={{
        label: t('roles.applied.viewApplications'),
        onPress: () => router.replace('/my-applications' as never),
      }}
      secondary={{ label: t('common.done'), onPress: () => safeBack(router, '/(tabs)/explore') }}
    />
  );
}

export default withTalentRoute(AppliedScreen);
