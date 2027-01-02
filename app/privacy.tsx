import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, View } from 'react-native';

import {
  ActionMenu,
  Button,
  ConfirmAnchor,
  EmptyState,
  ListGroup,
  ListRow,
  Section,
  Stack,
} from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { space } from '@/src/design/tokens';
import { AUTH_ROUTES } from '@/src/lib/auth-routes';
import { visibilityBodyKey, visibilityTitleKey } from '@/src/lib/profile-visibility';
import { withAuthRoute } from '@/src/lib/route-guard';
import { safeBack } from '@/src/lib/safe-back';
import { offeredValues } from '@/src/lib/value-lists';
import { PrivacySwitchRow } from '@/src/screens/privacy/PrivacySwitchRow';
import { usePrivacyForm } from '@/src/screens/privacy/use-privacy-form';
import { SettingsPage } from '@/src/screens/settings/SettingsPage';
import { DELETE_ACCOUNT_ANCHOR, useDeleteAccount } from '@/src/screens/settings/use-delete-account';
import { Roles } from '@/src/shared/enums';
import { useSession } from '@/src/store/session';

// =============================================================================
// /privacy — Privacy & security (Settings → Privacy & security), the design's
// layout.
// -----------------------------------------------------------------------------
// Talent, a form (src/screens/privacy/use-privacy-form.ts):
//   Profile visibility — a select: the current choice and what it means; a
//                        tap opens the choices (Public, Verified producers
//                        only, Hidden; a server before B3a is offered Public
//                        and Hidden).
//   What producers see — Hide my age (on and locked for a minor) and Show
//                        governorate only, when the server sends them; each
//                        saved on its tap, put back with a toast if refused.
//   Save preferences   — the visibility pick; waits for a change.
// Producers have no visibility: their page starts at Safety.
// Safety, for both: Report a concern (/report; a concern about a given
// profile, project or message is reported from that screen instead) and
// Change password (the B1 reset-code flow, with the account's email filled
// in). Then, alone and red: Delete my account (App Store Review Guideline
// 5.1.1(v); src/screens/settings/use-delete-account.ts).
// Blocked accounts is a row on Settings itself.
// =============================================================================

function PrivacyScreen() {
  const { t } = useTranslation();
  const theme = useTheme();
  const router = useRouter();
  const session = useSession();
  const user = session.status === 'signed-in' ? session.pair.user : null;
  const isTalent = user?.role === Roles.TALENT;
  const form = usePrivacyForm(isTalent);
  const deleteAccount = useDeleteAccount(user?.role === Roles.PRODUCER);

  const visibility = form.draft.visibility;
  const visibilityTitle = visibility ? t(visibilityTitleKey(visibility)) : t('privacyPage.visibilityPick');
  const visibilityBody = visibility ? t(visibilityBodyKey(visibility, form.legacyHidden)) : undefined;

  // The picker grows from its row (ActionMenu): the current choice ticked.
  const visibilityActions = offeredValues('visibility', form.knowsNewLists).map((option) => ({
    label: t(visibilityTitleKey(option)),
    selected: option === visibility,
    onPress: () => form.setVisibility(option),
  }));

  const changePassword = () =>
    router.push({
      pathname: AUTH_ROUTES.Forgot,
      params: user?.email ? { email: user.email } : {},
    } as never);

  return (
    <SettingsPage title={t('settings.privacySecurity')} onBack={() => safeBack(router, '/settings')}>
      {isTalent ? (
        form.load.status === 'loading' ? (
          <View style={{ paddingVertical: space[6], alignItems: 'center' }}>
            <ActivityIndicator color={theme.text.secondary} />
          </View>
        ) : form.load.status === 'error' ? (
          <EmptyState message={form.load.message} action={{ label: t('common.retry'), onPress: form.retry }} />
        ) : (
          <Stack gap={4}>
            <ListGroup header={t('privacyPage.visibility')} footer={t('visibility.footer')}>
              <ActionMenu title={t('privacyPage.visibility')} actions={visibilityActions}>
                <ListRow
                  title={visibilityTitle}
                  subtitle={visibilityBody}
                  menuTrigger
                  accessibilityLabel={[t('privacyPage.visibility'), visibilityTitle, visibilityBody]
                    .filter(Boolean)
                    .join(', ')}
                  accessibilityHint={t('privacyPage.visibilityHint')}
                />
              </ActionMenu>
            </ListGroup>
            {form.draft.prefs ? (
              <ListGroup header={t('visibility.seeGroupHeader')}>
                <PrivacySwitchRow
                  title={t('visibility.hideAge.title')}
                  hint={t(form.ageLocked ? 'visibility.hideAge.minorBody' : 'visibility.hideAge.body')}
                  value={form.ageLocked || form.draft.prefs.hideAge}
                  disabled={form.ageLocked || form.saving || form.prefSaving}
                  onValueChange={(next) => void form.setPref({ hideAge: next })}
                />
                <PrivacySwitchRow
                  title={t('visibility.governorateOnly.title')}
                  hint={t('visibility.governorateOnly.body')}
                  value={form.draft.prefs.governorateOnly}
                  disabled={form.saving || form.prefSaving}
                  onValueChange={(next) => void form.setPref({ governorateOnly: next })}
                />
              </ListGroup>
            ) : null}
            <Button
              label={t('privacyPage.save')}
              variant="primary"
              size="lg"
              fullWidth
              loading={form.saving}
              disabled={!form.canSave}
              onPress={() => void form.save()}
            />
          </Stack>
        )
      ) : null}

      <Section title={t('privacyPage.safety')}>
        <Stack gap={6}>
          <ListGroup>
            <ListRow
              icon="flag"
              title={t('concern.title')}
              subtitle={t('concern.hint')}
              onPress={() => router.push('/report' as never)}
            />
            <ListRow
              icon="lock"
              title={t('privacyPage.changePassword')}
              subtitle={t('privacyPage.changePasswordHint')}
              onPress={changePassword}
            />
          </ListGroup>
          {/* Alone and red, with no chevron: it opens a confirmation, not a page. */}
          <ListGroup footer={t('privacyPage.deleteFooter')}>
            <ConfirmAnchor id={DELETE_ACCOUNT_ANCHOR}>
              <ListRow
                title={t('settings.deleteAccount')}
                tone="danger"
                chevron={false}
                disabled={deleteAccount.deleting}
                onPress={deleteAccount.ask}
              />
            </ConfirmAnchor>
          </ListGroup>
        </Stack>
      </Section>
    </SettingsPage>
  );
}

export default withAuthRoute(PrivacyScreen);
