import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, View } from 'react-native';

import { Button, Input, ListGroup, Stack, Tag, Text, useToast } from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { space } from '@/src/design/tokens';
import { ApiError } from '@/src/lib/api';
import { createInvitation, INVITATION_ERROR_CODES } from '@/src/lib/invitation-client';
import { inviteRoleOptions, type InviteRoleOption } from '@/src/lib/invite-roles';
import { listOwnProjects, listOwnProjectStats } from '@/src/lib/project-client';
import { INVITATION_NOTE_MAX_LENGTH } from '@/src/shared/dto/invitation';
import type { ProjectStatus } from '@/src/shared/enums';
import { isolate } from '@/src/lib/bidi';
import { RadioListRow } from '@/src/screens/casting/CastingBits';
import { FormSheet } from '@/src/screens/casting/FormSheet';

// =============================================================================
// InviteToApplySheet — producer invites a talent to apply to one of their
// open roles. ON-SET 2 form sheet (R-22): Cancel leading, "Send" trailing
// in the sheet header (FormSheet), the roles as an inset radio list.
//
// Body: the producer's open roles (PUBLISHED projects, closedAt null, not
// full), single-select, plus an optional note (server cap: 300 chars).
// Roles this talent was invited to in this session — or that the server
// says they already were — show an Invited tag and cannot be picked again.
// A role written for another gender is marked, not hidden (advisory).
// =============================================================================

// Only roles on PUBLISHED projects are invitable — the backend rejects the
// rest with INVITATION_NOT_ALLOWED, so don't offer them.
const INVITABLE_PROJECT_STATUS: ProjectStatus = 'PUBLISHED';

type RolesLoad =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'ready'; roles: InviteRoleOption[] };

interface Props {
  visible: boolean;
  /** Talent profile id (route param of the profile being viewed). */
  talentId: string;
  /** Shown under the title so the producer knows who they're inviting. */
  talentName: string;
  /** Null when the profile does not expose it; then nothing is marked. */
  talentGender: string | null;
  onClose: () => void;
}

export function InviteToApplySheet({
  visible,
  talentId,
  talentName,
  talentGender,
  onClose,
}: Props) {
  const { t } = useTranslation();
  const theme = useTheme();
  const toast = useToast();

  const [rolesLoad, setRolesLoad] = useState<RolesLoad>({ status: 'loading' });
  const [selectedRoleId, setSelectedRoleId] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  // Roles this talent is known to be invited to. Kept per talent across
  // opens of the sheet; the server has no producer-side list yet.
  const [invited, setInvited] = useState<{ talentId: string; roleIds: Set<string> }>({
    talentId,
    roleIds: new Set(),
  });
  const invitedRoleIds = invited.talentId === talentId ? invited.roleIds : new Set<string>();
  const markInvited = (roleId: string) =>
    setInvited((prev) => ({
      talentId,
      roleIds: new Set([...(prev.talentId === talentId ? prev.roleIds : []), roleId]),
    }));

  const fetchRoles = useCallback(async (): Promise<RolesLoad> => {
    try {
      const [projects, stats] = await Promise.all([
        listOwnProjects({ status: INVITABLE_PROJECT_STATUS }),
        // Without counts nothing is known to be full; the server still refuses.
        listOwnProjectStats().catch(() => null),
      ]);
      return {
        status: 'ready',
        roles: inviteRoleOptions(projects, stats, talentGender, new Set()),
      };
    } catch {
      return { status: 'error' };
    }
  }, [talentGender]);

  const loadRoles = () => {
    setRolesLoad({ status: 'loading' });
    void fetchRoles().then(setRolesLoad);
  };

  // Re-seed on every open: fresh role list, cleared draft. The Modal stays
  // mounted across open/close so state would otherwise leak between talents.
  // The reset happens while rendering (adjust-on-change); the fetch is the
  // effect.
  const [wasVisible, setWasVisible] = useState(visible);
  if (wasVisible !== visible) {
    setWasVisible(visible);
    if (visible) {
      setSelectedRoleId(null);
      setNote('');
      setBusy(false);
      setRolesLoad({ status: 'loading' });
    }
  }
  useEffect(() => {
    if (!visible) return;
    let cancelled = false;
    void fetchRoles().then((next) => {
      if (!cancelled) setRolesLoad(next);
    });
    return () => {
      cancelled = true;
    };
  }, [visible, fetchRoles]);

  const handleSubmit = async () => {
    if (!selectedRoleId || busy) return;
    setBusy(true);
    try {
      await createInvitation({
        roleId: selectedRoleId,
        talentId,
        note: note.trim() || undefined,
      });
      markInvited(selectedRoleId);
      toast.showSuccess(
        t('invitations.sendSuccess', {
          defaultValue: 'Invitation sent. {{name}} will be notified.',
          name: isolate(talentName),
        }),
      );
      onClose();
    } catch (err) {
      if (err instanceof ApiError && err.code === INVITATION_ERROR_CODES.Exists) {
        markInvited(selectedRoleId);
        toast.showWarning(
          t('invitations.alreadyInvited', {
            defaultValue: 'You already invited {{name}} to this role.',
            name: isolate(talentName),
          }),
        );
        onClose();
      } else {
        toast.showServerError(
          err instanceof ApiError
            ? err.message
            : t('invitations.errors.sendFailed', {
                defaultValue: 'Could not send the invitation.',
              }),
        );
        setBusy(false);
      }
    }
  };

  return (
    <FormSheet
      visible={visible}
      title={t('invitations.sheetTitleName', {
        defaultValue: 'Invite {{name}}',
        name: isolate(talentName),
      })}
      onCancel={onClose}
      scrimLabel={t('invitations.closeA11y', { defaultValue: 'Close invitation sheet' })}
      locked={busy}
      verb={{
        label: t('invitations.sendVerb', { defaultValue: 'Send' }),
        onPress: () => void handleSubmit(),
        disabled: !selectedRoleId,
        busy,
      }}
    >
      {rolesLoad.status === 'loading' ? (
        <View style={{ paddingVertical: space[6], alignItems: 'center' }}>
          <ActivityIndicator color={theme.text.secondary} />
        </View>
      ) : rolesLoad.status === 'error' ? (
        <Stack gap={3} style={{ alignItems: 'center', paddingVertical: space[4] }}>
          <Text variant="callout" tone="secondary" align="center">
            {t('invitations.errors.rolesLoad', {
              defaultValue: 'Could not load your roles.',
            })}
          </Text>
          <Button label={t('explore.retry')} variant="secondary" size="md" onPress={loadRoles} />
        </Stack>
      ) : rolesLoad.roles.length === 0 ? (
        <Stack gap={1} style={{ alignItems: 'center', paddingVertical: space[4] }}>
          <Text variant="headline" align="center">
            {t('invitations.noOpenRoles', {
              defaultValue: 'No open roles to invite to.',
            })}
          </Text>
          <Text variant="footnote" tone="secondary" align="center">
            {t('invitations.noOpenRolesHint', {
              defaultValue:
                'Publish a project with an open role first, then invite talents to it.',
            })}
          </Text>
        </Stack>
      ) : (
        <ListGroup header={t('invitations.openRolesLabel', { defaultValue: 'Open roles' })}>
          {rolesLoad.roles.map((role) => {
            const isInvited = role.invited || invitedRoleIds.has(role.roleId);
            return (
              <RadioListRow
                key={role.roleId}
                title={role.roleTitle}
                subtitle={
                  role.genderMismatch
                    ? `${role.projectTitle} · ${t('invitations.genderMismatch')}`
                    : role.projectTitle
                }
                selected={!isInvited && selectedRoleId === role.roleId}
                onPress={isInvited ? undefined : () => setSelectedRoleId(role.roleId)}
                trailing={
                  isInvited ? <Tag label={t('invitations.invitedTag')} tone="neutral" /> : undefined
                }
              />
            );
          })}
        </ListGroup>
      )}

      <Stack gap={2}>
        <Input
          label={t('invitations.noteLabel', { defaultValue: 'Note (optional)' })}
          value={note}
          onChangeText={setNote}
          placeholder={t('invitations.notePlaceholder', {
            defaultValue: 'Why they fit — the talent sees this with the invite.',
          })}
          multiline
          numberOfLines={3}
          maxLength={INVITATION_NOTE_MAX_LENGTH}
        />
        <Text variant="footnote" tone="secondary" tabular>
          {`${note.length} / ${INVITATION_NOTE_MAX_LENGTH}`}
        </Text>
      </Stack>
    </FormSheet>
  );
}
