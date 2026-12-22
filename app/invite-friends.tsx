import * as Haptics from 'expo-haptics';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { RefreshControl } from 'react-native';

import { useTheme } from '@/src/design/theme';
import { apiErrorCopy } from '@/src/lib/api-error-copy';
import { getOwnReferrals } from '@/src/lib/referral-client';
import { seatCelebration } from '@/src/lib/referral-invite';
import { withTalentRoute } from '@/src/lib/route-guard';
import { safeBack } from '@/src/lib/safe-back';
import { InviteFriendsContent } from '@/src/screens/referral/InviteFriendsContent';
import { SettingsPage, SettingsPageState } from '@/src/screens/settings/SettingsPage';
import type { OwnReferrals } from '@/src/shared/dto/referral';
import { getSeatsSeen, setSeatsSeen } from '@/src/store/referral';
import { useSession } from '@/src/store/session';

// =============================================================================
// Invite friends (talent referral program, contract §5). Reached from the
// talent's Profile tab and from the REFERRAL_SEAT_EARNED notification. Loads
// GET /v1/me/referrals on every focus; the first load of a visit compares the
// seats with the last ones this account saw here, and a gain gets a small
// "seat earned" note (and a success haptic). Drawn in the Settings frame
// (round Back, compact title, the 16 margin), like the page it opens from.
// =============================================================================

type Load =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; referrals: OwnReferrals };

function InviteFriendsScreen() {
  const { t } = useTranslation();
  const theme = useTheme();
  const router = useRouter();
  const session = useSession();
  const userId = session.status === 'signed-in' ? session.pair.user.id : null;
  const [load, setLoad] = useState<Load>({ status: 'loading' });
  const [refreshing, setRefreshing] = useState(false);
  const [celebration, setCelebration] = useState<{ earned: number } | null>(null);
  const hasLoadedRef = useRef(false);

  const fetchReferrals = useCallback(async () => {
    try {
      const referrals = await getOwnReferrals();
      setLoad({ status: 'ready', referrals });
      hasLoadedRef.current = true;
      if (userId) {
        const moment = seatCelebration(await getSeatsSeen(), userId, referrals.seatsTotal);
        if (moment.celebrate) {
          setCelebration({ earned: moment.earned });
          void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
        }
        await setSeatsSeen({ userId, seatsTotal: referrals.seatsTotal });
      }
    } catch (err) {
      if (!hasLoadedRef.current) {
        setLoad({ status: 'error', message: apiErrorCopy(err, t, { fallbackKey: 'referral.invite.errors.load' }) });
      }
    }
  }, [t, userId]);

  useFocusEffect(
    useCallback(() => {
      void fetchReferrals();
    }, [fetchReferrals]),
  );

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await fetchReferrals();
    setRefreshing(false);
  }, [fetchReferrals]);

  const retry = () => {
    setLoad({ status: 'loading' });
    void fetchReferrals();
  };

  return (
    <SettingsPage
      title={t('referral.invite.title')}
      onBack={() => safeBack(router, '/settings')}
      scrollProps={{
        refreshControl: (
          <RefreshControl refreshing={refreshing} onRefresh={() => void onRefresh()} tintColor={theme.text.secondary} />
        ),
      }}
      state={
        load.status === 'ready' ? undefined : (
          <SettingsPageState
            message={load.status === 'error' ? load.message : null}
            retryLabel={t('common.retry')}
            onRetry={retry}
          />
        )
      }
    >
      {load.status === 'ready' ? <InviteFriendsContent referrals={load.referrals} celebration={celebration} /> : null}
    </SettingsPage>
  );
}

export default withTalentRoute(InviteFriendsScreen);
