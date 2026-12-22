import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { withTalentRoute } from '@/src/lib/route-guard';
import { SuccessScreen } from '@/src/screens/detail/SuccessScreen';

// =============================================================================
// Application sent — replaces the apply screen once the application is in.
// View applications opens My applications in its place, so Back from there
// lands on the role, which re-reads it and shows it applied.
// =============================================================================

function AppliedScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  return (
    <SuccessScreen
      heading={t('roles.applied.heading')}
      title={t('applications.applySuccess')}
      body={t('roles.applied.body')}
      action={{
        label: t('roles.applied.viewApplications'),
        onPress: () => router.replace('/my-applications' as never),
      }}
    />
  );
}

export default withTalentRoute(AppliedScreen);
