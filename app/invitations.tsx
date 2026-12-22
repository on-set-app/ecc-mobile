import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, RefreshControl, ScrollView, View } from 'react-native';

import { Button, ScreenHeader, ScreenShell } from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { space } from '@/src/design/tokens';
import { apiErrorCopy } from '@/src/lib/api-error-copy';
import { useBookingDataChanged } from '@/src/lib/booking-data-events';
import { listMyInvitations } from '@/src/lib/invitation-client';
import { withTalentRoute } from '@/src/lib/route-guard';
import { safeBack } from '@/src/lib/safe-back';
import {
  EmptyMessage,
  InvitationCard,
  useDeclineInvitation,
} from '@/src/screens/my-application/rows';
import type { InvitationView } from '@/src/shared/dto/invitation';
import { InvitationStatuses } from '@/src/shared/enums';

// =============================================================================
// Invitations — the producers' invitations to apply, one step in from Roles
// (and from Today's invitations row). Back, the title, then one card per
// pending invitation: View role opens the role, where applying answers the
// invitation; Decline asks first. Stored links to My applications on its
// old Invitations segment (?segment=invitations) land here.
// =============================================================================

type Load =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; items: InvitationView[] };

function InvitationsScreen() {
  const { t, i18n } = useTranslation();
  const lang: 'en' | 'ar' = i18n.language === 'en' ? 'en' : 'ar';
  const theme = useTheme(lang);
  const router = useRouter();
  const [load, setLoad] = useState<Load>({ status: 'loading' });
  const [refreshing, setRefreshing] = useState(false);

  const refresh = useCallback(async () => {
    try {
      const result = await listMyInvitations();
      // The /me endpoint is the pending inbox; filter defensively so a
      // just-declined row racing a refresh never comes back.
      setLoad({
        status: 'ready',
        items: result.items.filter((invite) => invite.status === InvitationStatuses.Pending),
      });
    } catch (err) {
      setLoad((prev) =>
        prev.status === 'ready'
          ? prev
          : { status: 'error', message: apiErrorCopy(err, t, { fallbackKey: 'applications.errors.load' }) },
      );
    }
  }, [t]);

  useFocusEffect(
    useCallback(() => {
      void refresh();
    }, [refresh]),
  );
  // A block elsewhere closes what that producer sent: re-read now.
  useBookingDataChanged(() => void refresh());

  const onDecline = useDeclineInvitation(
    useCallback((invite: InvitationView) => {
      setLoad((prev) =>
        prev.status === 'ready'
          ? { status: 'ready', items: prev.items.filter((row) => row.id !== invite.id) }
          : prev,
      );
    }, []),
  );

  const onRefresh = async () => {
    setRefreshing(true);
    await refresh();
    setRefreshing(false);
  };

  return (
    <ScreenShell>
      <ScrollView
        contentContainerStyle={{
          paddingHorizontal: space[4],
          paddingTop: space[2],
          paddingBottom: space[16],
          gap: space[3],
        }}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={theme.text.secondary} />
        }
      >
        <ScreenHeader
          title={t('invitations.title')}
          onBack={() => safeBack(router, '/(tabs)/explore')}
        />
        {load.status === 'loading' ? (
          <View style={{ paddingVertical: space[8], alignItems: 'center' }}>
            <ActivityIndicator color={theme.text.secondary} accessibilityLabel={t('common.loading')} />
          </View>
        ) : load.status === 'error' ? (
          <EmptyMessage title={t('applications.errors.load')} body={load.message}>
            <Button
              label={t('common.retry')}
              variant="secondary"
              size="md"
              onPress={() => {
                setLoad({ status: 'loading' });
                void refresh();
              }}
            />
          </EmptyMessage>
        ) : load.items.length === 0 ? (
          <EmptyMessage
            illustrated
            title={t('applications.invitationsEmpty')}
            body={t('applications.invitationsEmptyHint')}
          />
        ) : (
          load.items.map((invite) => (
            <InvitationCard
              key={invite.id}
              invite={invite}
              lang={lang}
              onViewRole={(roleId) =>
                router.push({ pathname: '/roles/[id]', params: { id: roleId } } as never)
              }
              onDecline={onDecline}
            />
          ))
        )}
      </ScrollView>
    </ScreenShell>
  );
}

export default withTalentRoute(InvitationsScreen);
