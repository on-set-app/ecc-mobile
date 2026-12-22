import { Redirect, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { ProfileCheckState } from '@/src/components/ProfileCheckState';
import { SIGNED_OUT_ENTRY_ROUTE } from '@/src/lib/auth-routes';
import { homeHrefForRole } from '@/src/lib/route-access';
import { SuccessScreen } from '@/src/screens/detail/SuccessScreen';
import { Roles } from '@/src/shared/enums';
import { clearTalentOnboarding } from '@/src/store/onboarding';
import { clearProducerOnboarding } from '@/src/store/producer-onboarding';
import { useSession } from '@/src/store/session';

// =============================================================================
// Account ready — the end of the talent and the producer setup, drawn as
// every other success moment (SuccessScreen): the title with no Back (the
// setup is saved), the glass check, "You're on set." and its line, and
// "Open ON-SET", which lands on the role's first tab: Today for a talent,
// Projects for a producer.
//
// Leaving it ends the setup for this account: the talent's stored step and
// the producer's marker are cleared, so the root gate stops sending the
// account here. Reached without a profile (an old link), the root gate
// decides instead.
// =============================================================================

export default function SetupDoneScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const session = useSession();

  if (session.status === 'loading') return <ProfileCheckState />;
  if (session.status === 'signed-out') return <Redirect href={SIGNED_OUT_ENTRY_ROUTE as never} />;
  if (session.profileStatus === 'loading') return <ProfileCheckState />;
  if (session.profileStatus !== 'present') return <Redirect href="/" />;

  const role = session.pair.user.role;
  const open = () => {
    if (role === Roles.TALENT) clearTalentOnboarding();
    if (role === Roles.PRODUCER) clearProducerOnboarding();
    router.replace(homeHrefForRole(role) as never);
  };

  return (
    <SuccessScreen
      heading={t('setup.done.title')}
      title={t('setup.done.headline')}
      body={t('setup.done.body')}
      action={{ label: t('setup.done.open'), onPress: open }}
    />
  );
}
