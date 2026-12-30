import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { ListGroup, ListRow, Tag } from '@/src/design/components';
import { useTheme, useThemePreference } from '@/src/design/theme';
import { setAppLocale, type AppLocale } from '@/src/i18n';
import { isDarkModeOn, preferenceForDarkMode } from '@/src/lib/dark-mode-switch';
import { PROFILE_AVAILABILITY_ROUTE, PROFILE_GALLERY_ROUTE } from '@/src/lib/profile-edit-routes';
import { INVITE_FRIENDS_ROUTE } from '@/src/lib/referral-routes';
import { withAuthRoute } from '@/src/lib/route-guard';
import { ACCOUNT_TAB_HREF } from '@/src/lib/route-access';
import { safeBack } from '@/src/lib/safe-back';
import { notificationsRowState } from '@/src/lib/settings-notifications';
import { usePushPermission } from '@/src/lib/use-push-permission';
import { VERIFY_IDENTITY_ROUTE, VERIFY_PRODUCER_ROUTE } from '@/src/lib/verification-routes';
import { PrivacySwitchRow } from '@/src/screens/privacy/PrivacySwitchRow';
import { useInviteFriendsRow } from '@/src/screens/referral/useInviteFriendsRow';
import { SettingsPage } from '@/src/screens/settings/SettingsPage';
import { usePushSwitch } from '@/src/screens/settings/use-push-switch';
import { useShareOwnProfile } from '@/src/screens/settings/use-share-own-profile';
import { useVerificationLineKey } from '@/src/screens/settings/use-verification-line';
import { Roles } from '@/src/shared/enums';
import { useSession } from '@/src/store/session';

// =============================================================================
// Settings — the design's grouped icon rows (icon box, title, one line on
// where it stands, chevron), in this order:
//   Profile / account, then for talent Availability (status, dates and
//   travel) and Portfolio (the editor's Gallery).
//   Notifications — On when the account's push switch is on and this device
//                   may show them (src/lib/settings-notifications.ts); opens
//                   the notifications page (the switch, the device
//                   permission, the three tiers).
//   Language      — the current language; a tap switches to the other one
//                   at once, layout direction included (src/i18n/index.ts).
//                   The only language switcher in the app.
//   Dark mode     — one switch showing the scheme on screen
//                   (src/lib/dark-mode-switch.ts).
//   Privacy & security, Blocked accounts (talent), Identity verification.
//   Invite friends (talent, once the server has referrals; the Founding
//   Talent tag trailing when earned) and Share my profile (talent, only
//   while the public web page is live and the profile is public).
//   Help & support, Terms & privacy, Your agreements (every stored tick and
//   legal acceptance, read-only, contract B5).
//   Sign out (asks first, on /sign-out).
// Delete my account lives in Privacy & security → Safety. Motion follows the
// system Reduce Motion setting only; plans are hidden.
// =============================================================================

function SettingsScreen() {
  const { t, i18n } = useTranslation();
  const lang: AppLocale = i18n.language === 'en' ? 'en' : 'ar';
  const theme = useTheme(lang);
  const router = useRouter();
  const { setPreference } = useThemePreference();
  const session = useSession();
  const role = session.status === 'signed-in' ? session.pair.user.role : null;
  const isProducer = role === Roles.PRODUCER;
  const isTalent = role === Roles.TALENT;
  const pushPermission = usePushPermission();
  const pushSwitch = usePushSwitch();
  const verificationLine = useVerificationLineKey(isProducer ? 'producer' : isTalent ? 'talent' : null);
  const inviteRow = useInviteFriendsRow(isTalent);
  const shareProfile = useShareOwnProfile(isTalent);

  // Two languages, so the row switches to the other one.
  const otherLocale: AppLocale = lang === 'en' ? 'ar' : 'en';
  const languageName = (locale: AppLocale) =>
    t(locale === 'en' ? 'settings.languageEnglish' : 'settings.languageArabic');

  const darkMode = isDarkModeOn(theme.scheme);

  const notifications = notificationsRowState({
    accountPush: pushSwitch.state.kind === 'ready' ? pushSwitch.state.pushEnabled : null,
    devicePush: pushPermission === null ? null : pushPermission.status === 'granted',
  });
  const notificationsLine = notifications === null ? undefined : t(notifications ? 'settings.on' : 'settings.off');
  const inviteLine = t('referral.invite.rowValue', { count: inviteRow.seatsLeft });

  const go = (href: string | { pathname: string; params: Record<string, string> }) => router.push(href as never);

  return (
    <SettingsPage title={t('settings.title')} onBack={() => safeBack(router, ACCOUNT_TAB_HREF)}>
      <ListGroup>
        <ListRow
          icon="person.fill"
          title={t('settings.profileAccount')}
          subtitle={t('settings.profileAccountHint')}
          onPress={() => go(isProducer ? '/producer-profile-edit' : '/profile-edit')}
        />
        {isTalent ? (
          <ListRow
            icon="calendar"
            title={t('settings.availability')}
            subtitle={t('settings.availabilityHint')}
            onPress={() => go(PROFILE_AVAILABILITY_ROUTE)}
          />
        ) : null}
        {isTalent ? (
          <ListRow
            icon="camera"
            title={t('settings.portfolio')}
            subtitle={t('settings.portfolioHint')}
            onPress={() => go(PROFILE_GALLERY_ROUTE)}
          />
        ) : null}
      </ListGroup>

      <ListGroup>
        <ListRow
          icon="bell"
          title={t('settings.notifications')}
          subtitle={notificationsLine}
          onPress={() => go('/notification-tiers')}
        />
        <ListRow
          icon="globe"
          title={t('settings.language')}
          subtitle={languageName(lang)}
          accessibilityHint={t('settings.languageHint', { language: languageName(otherLocale) })}
          onPress={() => void setAppLocale(otherLocale)}
        />
        <PrivacySwitchRow
          icon="moon"
          title={t('settings.darkMode')}
          subtitle={t(darkMode ? 'settings.on' : 'settings.off')}
          value={darkMode}
          onValueChange={(next) => setPreference(preferenceForDarkMode(next))}
        />
      </ListGroup>

      <ListGroup>
        <ListRow
          icon="lock"
          title={t('settings.privacySecurity')}
          subtitle={t(isTalent ? 'settings.privacySecurityHint' : 'settings.privacySecurityHintProducer')}
          onPress={() => go('/privacy')}
        />
        {/* Blocking is the talent's (N-07): producers have no blocked list. */}
        {isTalent ? (
          <ListRow
            icon="hand.raised"
            title={t('blockedList.title')}
            subtitle={t('settings.blockedHint')}
            onPress={() => go('/blocked-accounts')}
          />
        ) : null}
        <ListRow
          icon="checkmark.seal.fill"
          title={t('settings.verification')}
          subtitle={t(verificationLine ?? 'settings.verificationHint')}
          onPress={() => go(isProducer ? VERIFY_PRODUCER_ROUTE : VERIFY_IDENTITY_ROUTE)}
        />
      </ListGroup>

      {inviteRow.visible || shareProfile ? (
        <ListGroup>
          {inviteRow.visible ? (
            <ListRow
              icon="person.2"
              title={t('referral.invite.rowTitle')}
              subtitle={inviteLine}
              trailing={inviteRow.founding ? <Tag label={t('referral.foundingTalent')} tone="accent" /> : undefined}
              chevron
              accessibilityLabel={[
                t('referral.invite.rowTitle'),
                inviteLine,
                inviteRow.founding ? t('referral.foundingTalent') : null,
              ]
                .filter(Boolean)
                .join(', ')}
              onPress={() => go(INVITE_FRIENDS_ROUTE)}
            />
          ) : null}
          {shareProfile ? (
            <ListRow
              icon="square.and.arrow.up"
              title={t('share.ownProfileCta')}
              subtitle={t('visibility.shareFooter')}
              chevron={false}
              accessibilityLabel={t('share.ownProfileA11y')}
              onPress={shareProfile}
            />
          ) : null}
        </ListGroup>
      ) : null}

      <ListGroup>
        <ListRow
          icon="questionmark.circle"
          title={t('settings.support')}
          subtitle={t('settings.supportHint')}
          onPress={() => go('/support')}
        />
        <ListRow
          icon="doc.text"
          title={t('settings.termsPrivacy')}
          subtitle={t('settings.termsPrivacyHint')}
          onPress={() => go('/legal?tab=terms')}
        />
        {/* Every tick and legal acceptance given since sign-up (contract B5, read-only). */}
        <ListRow
          icon="checkmark.circle"
          title={t('consents.list.title')}
          subtitle={t('settings.agreementsHint')}
          onPress={() => go('/agreements')}
        />
      </ListGroup>

      <ListGroup>
        <ListRow
          icon="rectangle.portrait.and.arrow.right"
          title={t('settings.signOut')}
          subtitle={t('settings.signOutHint')}
          onPress={() => go('/sign-out')}
        />
      </ListGroup>
    </SettingsPage>
  );
}

export default withAuthRoute(SettingsScreen);
