import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, RefreshControl, ScrollView, View } from 'react-native';

import { EmptyState, NativeHeader, ScreenShell, Section, useScrollUnderNavBar } from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { space } from '@/src/design/tokens';
import { apiErrorCopy } from '@/src/lib/api-error-copy';
import { useBookingDataChanged } from '@/src/lib/booking-data-events';
import { listMyInvitations } from '@/src/lib/invitation-client';
import { withTalentRoute } from '@/src/lib/route-guard';
import {
  InvitationRows,
  useDeclineInvitation,
  useOpenInvitedRole,
} from '@/src/screens/my-application/rows';
import type { InvitationView } from '@/src/shared/dto/invitation';
import { InvitationStatuses } from '@/src/shared/enums';
import { markBadgesSeenForTab } from '@/src/store/badges';

// =============================================================================
// Invitations — the producers' invitations to apply, one step in from Roles
// (and from Today's invitations row). Back, the title, then one card of
// rows, one per pending invitation, the producer's note under each (two
// lines at most): a tap opens the role, which says who invited the talent
// and shows the note whole, and where applying answers it; the row's "…"
// declines, after a confirm. "Other invitations"
// follows, as the design draws it. Stored links to My applications on its
// old Invitations segment (?segment=invitations) land here. Opening it
// marks the new invitations seen, which clears the Roles tab's number.
// =============================================================================

type Load =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; items: InvitationView[] };

function InvitationsScreen() {
  const { t, i18n } = useTranslation();
  const theme = useTheme(i18n.language === 'en' ? 'en' : 'ar');
  const [load, setLoad] = useState<Load>({ status: 'loading' });
  const [refreshing, setRefreshing] = useState(false);

  const refresh = useCallback(async () => {
    try {
      const result = await listMyInvitations();
      // The list reached the screen: the Roles count clears (POST
      // /v1/me/badges/seen; nothing on an older server).
      void markBadgesSeenForTab({ tab: 'roles' });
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

  const openInvitedRole = useOpenInvitedRole();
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

  const underNavBar = useScrollUnderNavBar();
  return (
    <ScreenShell underNavBar>
      <ScrollView
        {...underNavBar}
        contentContainerStyle={{
          paddingHorizontal: space[4],
          paddingTop: space[2],
          paddingBottom: space[16],
          gap: space[6],
        }}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={theme.text.secondary} />
        }
      >
        <NativeHeader title={t('invitations.title')} backFallback="/(tabs)/explore" />
        {load.status === 'loading' ? (
          <View style={{ paddingVertical: space[8], alignItems: 'center' }}>
            <ActivityIndicator color={theme.text.secondary} accessibilityLabel={t('common.loading')} />
          </View>
        ) : load.status === 'error' ? (
          <EmptyState
            message={load.message}
            action={{
              label: t('common.retry'),
              onPress: () => {
                setLoad({ status: 'loading' });
                void refresh();
              },
            }}
          />
        ) : load.items.length === 0 ? (
          <EmptyState message={t('applications.invitationsEmptyHint')} />
        ) : (
          <InvitationRows
            invites={load.items}
            onViewRole={openInvitedRole}
            onDecline={onDecline}
          />
        )}

        {/* The design's second block: invitations onto projects (a
            producer's team) never reach a talent account, so it only says
            where they would appear. */}
        <Section title={t('invitations.otherTitle')}>
          <EmptyState message={t('invitations.otherEmpty')} />
        </Section>
      </ScrollView>
    </ScreenShell>
  );
}

export default withTalentRoute(InvitationsScreen);
