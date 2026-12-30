import { useRouter } from 'expo-router';
import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';

import { ConfirmAnchor, ListGroup, ListRow, useConfirmSheet, useToast } from '@/src/design/components';
import { MoreIcon } from '@/src/design/icons/MoreIcon';
import { useTheme } from '@/src/design/theme';
import { apiErrorCopy } from '@/src/lib/api-error-copy';
import { isolate } from '@/src/lib/bidi';
import { declineInvitation } from '@/src/lib/invitation-client';
import { invitationNoteLine, rememberInvitations } from '@/src/lib/invitation-note';
import { hasOffer } from '@/src/lib/my-applications';
import { BarGlyphButton } from '@/src/screens/projects/BarGlyphButton';
import type { ApplicationView } from '@/src/shared/dto/application';
import type { InvitationView } from '@/src/shared/dto/invitation';

// =============================================================================
// The talent's application and invitation rows, shared by My applications,
// Invitations and the Roles tab's Invited / Applied segments.
//   ApplicationRows — one card of rows: the folder icon box, "Role ·
//                     Project", the status as the subtitle, a chevron.
//   InvitationRows  — invites to apply, one card of rows: the send icon box,
//                     "Role · Project", "Invited to apply", the producer's
//                     note (two lines at most), "…" to decline.
// =============================================================================

export function ApplicationRows({
  apps,
  onOpen,
}: {
  apps: readonly ApplicationView[];
  onOpen: (app: ApplicationView) => void;
}) {
  const { t } = useTranslation();
  const rows = apps.filter((app) => app.role !== null);
  if (rows.length === 0) return null;
  return (
    <ListGroup>
      {rows.map((app) => {
        const role = app.role;
        if (!role) return null;
        const title = `${isolate(role.title)} · ${isolate(role.projectTitle)}`;
        // The status is the row's second line (the design's plain subtitle):
        // "Offer" while an offer is out, else the application's status.
        const status =
          hasOffer(app) && app.status !== 'BOOKED'
            ? t('applications.rowOffer')
            : t(`applications.status.${app.status}`, { defaultValue: app.status });
        return (
          <ListRow
            key={app.id}
            icon="folder"
            title={title}
            subtitle={status}
            accessibilityLabel={`${title}, ${status}`}
            onPress={() => onOpen(app)}
          />
        );
      })}
    </ListGroup>
  );
}

/** The ConfirmAnchor around a row's decline button: the confirmation grows from it. */
function declineAnchor(invite: InvitationView): string {
  return `decline-${invite.id}`;
}

/** Decline with a confirm sheet; `onDeclined` drops the row on success. */
export function useDeclineInvitation(onDeclined: (invite: InvitationView) => void) {
  const { t } = useTranslation();
  const toast = useToast();
  const confirmSheet = useConfirmSheet();
  return useCallback(
    (invite: InvitationView) => {
      confirmSheet.show({
        anchor: declineAnchor(invite),
        title: t('invitations.declineConfirmTitle'),
        message: t('invitations.declineConfirmBody'),
        cancelLabel: t('common.cancel'),
        actions: [
          {
            label: t('invitations.declineCta'),
            variant: 'destructive',
            onPress: () => {
              void (async () => {
                try {
                  await declineInvitation(invite.id);
                  onDeclined(invite);
                  toast.showSuccess(t('invitations.declineSuccess'));
                } catch (err) {
                  toast.showServerError(
                    apiErrorCopy(err, t, { fallbackKey: 'invitations.errors.declineFailed' }),
                  );
                }
              })();
            },
          },
        ],
      });
    },
    [confirmSheet, onDeclined, t, toast],
  );
}

/**
 * Opens the role an invite is for, with the invite's id, so the role page
 * can say who invited the talent and show the producer's note. The row is
 * remembered first, so that page paints it without waiting on the list.
 */
export function useOpenInvitedRole() {
  const router = useRouter();
  return useCallback(
    (invite: InvitationView) => {
      if (!invite.role) return;
      rememberInvitations([invite]);
      router.push({
        pathname: '/roles/[id]',
        params: { id: invite.role.id, invitationId: invite.id },
      } as never);
    },
    [router],
  );
}

/**
 * Invites to apply as the design's rows, in one card: the send icon box,
 * "Role · Project", "Invited to apply" (with who sent it), then the
 * producer's note, clamped to two lines (the role page shows it whole). A
 * tap opens the role, where applying answers the invite; the row's "…"
 * declines, after a confirm.
 */
export function InvitationRows({
  invites,
  onViewRole,
  onDecline,
}: {
  invites: readonly InvitationView[];
  onViewRole: (invite: InvitationView) => void;
  onDecline: (invite: InvitationView) => void;
}) {
  const { t } = useTranslation();
  const theme = useTheme();
  const rows = invites.filter((invite) => invite.role !== null);
  if (rows.length === 0) return null;
  return (
    <ListGroup>
      {rows.map((invite) => {
        const role = invite.role;
        if (!role) return null;
        const title = `${isolate(role.title)} · ${isolate(role.projectTitle)}`;
        const from = invite.producer?.companyName;
        const subtitle = from
          ? t('invitations.rowFrom', { producer: isolate(from) })
          : t('invitations.rowInvited');
        const noteLine = invitationNoteLine(invite.note);
        const note = noteLine ? t('invitations.noteQuote', { note: isolate(noteLine) }) : undefined;
        return (
          <ListRow
            key={invite.id}
            icon="paperplane.fill"
            title={title}
            subtitle={subtitle}
            detail={note}
            accessibilityLabel={[title, subtitle, note].filter(Boolean).join(', ')}
            accessibilityHint={t('invitations.viewRoleA11y')}
            onPress={() => onViewRole(invite)}
            trailingAction={
              <ConfirmAnchor id={declineAnchor(invite)}>
                <BarGlyphButton
                  accessibilityLabel={`${t('invitations.declineCta')}: ${role.title}`}
                  onPress={() => onDecline(invite)}
                >
                  <MoreIcon size={20} color={theme.text.secondary} />
                </BarGlyphButton>
              </ConfirmAnchor>
            }
          />
        );
      })}
    </ListGroup>
  );
}
