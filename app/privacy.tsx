import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { ListGroup, ListRow, Section } from '@/src/design/components';
import { withAuthRoute } from '@/src/lib/route-guard';
import { safeBack } from '@/src/lib/safe-back';
import { SettingsPage } from '@/src/screens/settings/SettingsPage';
import { Roles } from '@/src/shared/enums';
import { useSession } from '@/src/store/session';

// =============================================================================
// /privacy — Privacy & security (Settings → Privacy & security).
// -----------------------------------------------------------------------------
// Talent: who can see the profile (/share-visibility, saved there) and the
// producers they blocked (/blocked-accounts). Producers have neither setting.
// Safety, for both: Report a concern (/report). A concern about a given
// profile, project or message is reported from that screen instead.
// =============================================================================

function PrivacyScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const session = useSession();
  const isTalent = session.status === 'signed-in' && session.pair.user.role === Roles.TALENT;

  return (
    <SettingsPage title={t('settings.privacySecurity')} onBack={() => safeBack(router, '/settings')}>
      {isTalent ? (
        <ListGroup>
          <ListRow
            icon="eye"
            title={t('privacyPage.visibility')}
            subtitle={t('privacyPage.visibilityHint')}
            onPress={() => router.push('/share-visibility' as never)}
          />
          <ListRow
            icon="hand.raised"
            title={t('blockedList.title')}
            subtitle={t('privacyPage.blockedHint')}
            onPress={() => router.push('/blocked-accounts' as never)}
          />
        </ListGroup>
      ) : null}

      <Section title={t('privacyPage.safety')}>
        <ListGroup>
          <ListRow
            icon="flag"
            title={t('concern.title')}
            subtitle={t('concern.hint')}
            onPress={() => router.push('/report' as never)}
          />
        </ListGroup>
      </Section>
    </SettingsPage>
  );
}

export default withAuthRoute(PrivacyScreen);
