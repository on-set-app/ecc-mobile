import { useTranslation } from 'react-i18next';

import { Avatar, Button, EmptyState, ListGroup, ListRow, Section, Stack, Text } from '@/src/design/components';
import { isolate } from '@/src/lib/bidi';
import { INVITEE_NAME_FALLBACK_KEY, inviteeDisplayName, inviteeStatusKey } from '@/src/lib/referral-invite';
import type { OwnReferrals } from '@/src/shared/dto/referral';

import { SeatEarnedNote } from './SeatEarnedNote';
import { useInviteSharing } from './useInviteSharing';

// =============================================================================
// Invite friends — the body (referral contract §5). Lead with the answer:
// one sentence on how it works, the code with its link (tap to copy), Share
// (WhatsApp first) and Other apps, seats left as a sentence (no hero number),
// then the people who joined with their one status each, trailing. It fills
// the Settings frame's scroll view (app/invite-friends.tsx), which owns the
// margins, the 24 between groups and pull to refresh.
// =============================================================================

const AVATAR_SIZE = 36;

export interface InviteFriendsContentProps {
  referrals: OwnReferrals;
  celebration: { earned: number } | null;
}

export function InviteFriendsContent({ referrals, celebration }: InviteFriendsContentProps) {
  const { t } = useTranslation();
  const sharing = useInviteSharing(referrals.link);
  const active = referrals.status === 'ACTIVE';
  const seatsLine = active
    ? t('referral.invite.seatsLeft', { count: referrals.seatsLeft, total: referrals.seatsTotal })
    : t('referral.invite.codePaused');

  return (
    <>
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

      <Section title={t('referral.invite.joinedHeader')}>
        {referrals.invitees.length === 0 ? (
          <EmptyState message={t('referral.invite.empty')} />
        ) : (
          <ListGroup>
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
      </Section>
    </>
  );
}
