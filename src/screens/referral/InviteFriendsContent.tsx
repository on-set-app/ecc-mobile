import { useTranslation } from 'react-i18next';
import { RefreshControl, ScrollView, View } from 'react-native';

import { Avatar, Button, ListGroup, ListRow, Stack, Text } from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { space } from '@/src/design/tokens';
import { isolate } from '@/src/lib/bidi';
import { INVITEE_NAME_FALLBACK_KEY, inviteeDisplayName, inviteeStatusKey } from '@/src/lib/referral-invite';
import type { OwnReferrals } from '@/src/shared/dto/referral';

import { SeatEarnedNote } from './SeatEarnedNote';
import { useInviteSharing } from './useInviteSharing';

// =============================================================================
// Invite friends — the body (referral contract §5). Lead with the answer:
// one sentence on how it works, the code with its link (tap to copy), Share
// (WhatsApp first) and Other apps, seats left as a sentence (no hero number),
// then the people who joined with their one status each, trailing.
// =============================================================================

const AVATAR_SIZE = 36;

export interface InviteFriendsContentProps {
  referrals: OwnReferrals;
  celebration: { earned: number } | null;
  refreshing: boolean;
  onRefresh: () => void;
}

export function InviteFriendsContent({ referrals, celebration, refreshing, onRefresh }: InviteFriendsContentProps) {
  const { t } = useTranslation();
  const theme = useTheme();
  const sharing = useInviteSharing(referrals.link);
  const active = referrals.status === 'ACTIVE';
  const seatsLine = active
    ? t('referral.invite.seatsLeft', { count: referrals.seatsLeft, total: referrals.seatsTotal })
    : t('referral.invite.codePaused');

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={{
        paddingHorizontal: space[4],
        paddingTop: space[4],
        paddingBottom: space[16],
        gap: space[8],
      }}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={theme.text.secondary} />
      }
    >
      <Stack gap={4}>
        <Text variant="callout" tone="secondary">
          {t('referral.invite.lead', { cap: referrals.seatsCap })}
        </Text>
        {celebration ? <SeatEarnedNote earned={celebration.earned} seatsLeft={referrals.seatsLeft} /> : null}
      </Stack>

      <Stack gap={3}>
        <ListGroup footer={seatsLine}>
          <ListRow
            // Latin code and link: isolated so the Arabic layout cannot reorder them.
            title={isolate(referrals.displayCode)}
            subtitle={isolate(referrals.link)}
            trailing={
              <Text variant="label" tone="accent">
                {t('referral.invite.copy')}
              </Text>
            }
            chevron={false}
            onPress={() => void sharing.copyLink()}
            accessibilityLabel={t('referral.invite.copyA11y', { code: referrals.displayCode })}
          />
        </ListGroup>
        {active ? (
          <Stack gap={2}>
            <Button
              label={t('referral.invite.shareWhatsApp')}
              variant="primary"
              size="lg"
              fullWidth
              onPress={() => void sharing.shareOnWhatsApp()}
            />
            <Button
              label={t('referral.invite.shareOther')}
              variant="secondary"
              size="lg"
              fullWidth
              onPress={() => void sharing.shareWithSystem()}
            />
          </Stack>
        ) : null}
      </Stack>

      {referrals.invitees.length === 0 ? (
        <View style={{ paddingHorizontal: space[4] }}>
          <Text variant="footnote" tone="secondary" align="center">
            {t('referral.invite.empty')}
          </Text>
        </View>
      ) : (
        <ListGroup header={t('referral.invite.joinedHeader')}>
          {referrals.invitees.map((invitee) => {
            const status = t(inviteeStatusKey(invitee.status));
            const name = inviteeDisplayName(invitee.firstName, t(INVITEE_NAME_FALLBACK_KEY));
            return (
              <ListRow
                key={invitee.id}
                title={name}
                leading={<Avatar name={name} photoUrl={invitee.photoUrl} size={AVATAR_SIZE} />}
                value={status}
                accessibilityLabel={t('referral.invite.inviteeA11y', { name, status })}
              />
            );
          })}
        </ListGroup>
      )}
    </ScrollView>
  );
}
