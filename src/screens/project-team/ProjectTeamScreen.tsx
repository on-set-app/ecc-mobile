import { useFocusEffect, useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AccessibilityInfo, ActivityIndicator, Platform, RefreshControl, ScrollView, View } from 'react-native';

import {
  Avatar,
  Button,
  ListGroup,
  ListRow,
  RoundButton,
  ScreenHeader,
  ScreenShell,
  Stack,
  Tag,
  Text,
  useConfirmSheet,
  useToast,
} from '@/src/design/components';
import { PlusGlyph } from '@/src/design/icons/glyphs';
import { useTheme } from '@/src/design/theme';
import { size, space } from '@/src/design/tokens';
import { ApiError } from '@/src/lib/api';
import { apiErrorCopy, API_ERROR_AUDIENCES } from '@/src/lib/api-error-copy';
import { isolate } from '@/src/lib/bidi';
import { formatDayYear } from '@/src/lib/date-format';
import {
  inviteIsOpen,
  inviteState,
  MEMBER_PERMISSION_ORDER,
  projectTeamErrorMessage,
  teamHasRoom,
  teamPlacesUsed,
  teamWriteNeedsRefresh,
} from '@/src/lib/project-team';
import {
  getProjectTeam,
  leaveProject,
  removeProjectMember,
  resendProjectInvite,
  revokeProjectInvite,
  updateProjectMember,
} from '@/src/lib/project-team-client';
import { safeBack } from '@/src/lib/safe-back';
import { projectPermissionAllows } from '@/src/shared/constants/project-team';
import type { ProjectInviteView, ProjectTeamMemberView, ProjectTeamView } from '@/src/shared/dto/project-team';
import type { ProjectMemberPermission, ProjectPermission } from '@/src/shared/enums';
import { useSession } from '@/src/store/session';

import { InviteSheet } from './InviteSheet';

// =============================================================================
// Project team (UX phase B6) — /projects/[id]/team.
// -----------------------------------------------------------------------------
// Back and the title; for the owner a round "+" trailing that opens the
// invite sheet (gone once the team is full). Then one group of people: the
// owner first, then the members in the order they joined, each with their
// role as a tag (the owner's view adds their email). Tapping a member, for the
// owner, opens a menu: the three roles (the current one checked) and Remove
// from project, which asks first. Then the owner's invitations: pending ones
// open Send again / Cancel invitation (asked first); a declined one only says
// so. A member gets Leave project at the end, asked first.
//
// What the caller sees follows the server's `myPermission` and the matrix
// (TEAM_MANAGE, TEAM_LEAVE). A refusal because the caller's standing changed
// (PROJECT_PERMISSION_DENIED / PROJECT_OWNER_UNAVAILABLE) is said in a toast
// and the team is read again.
// =============================================================================

type Load =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; team: ProjectTeamView };

const PLUS_GLYPH = 18;
const NOT_FOUND_STATUS = 404;

export function ProjectTeamScreen() {
  const { t, i18n } = useTranslation();
  const lang: 'en' | 'ar' = i18n.language === 'en' ? 'en' : 'ar';
  const theme = useTheme(lang);
  const router = useRouter();
  const toast = useToast();
  const confirmSheet = useConfirmSheet();
  const session = useSession();
  const myUserId = session.status === 'signed-in' ? session.pair.user.id : null;
  const { id } = useLocalSearchParams<{ id: string }>();

  // No id (a broken link) is an error, never an endless spinner.
  const [load, setLoad] = useState<Load>(() =>
    id ? { status: 'loading' } : { status: 'error', message: t('projectTeam.errors.load') },
  );
  // Only the latest read lands: an older one finishing late is dropped.
  const readSeq = useRef(0);
  const [refreshing, setRefreshing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [inviteOpen, setInviteOpen] = useState(false);

  const back = useCallback(
    () => safeBack(router, (id ? `/projects/${id}` : '/(tabs)/projects') as Href),
    [id, router],
  );

  const refresh = useCallback(async () => {
    if (!id) return;
    const seq = ++readSeq.current;
    try {
      const team = await getProjectTeam(id);
      if (seq === readSeq.current) setLoad({ status: 'ready', team });
    } catch (err) {
      if (seq !== readSeq.current) return;
      setLoad((prev) =>
        // A refresh that fails after a good read keeps the list, unless the
        // caller lost access (404): then the list is no longer theirs.
        prev.status === 'ready' && !(err instanceof ApiError && err.status === NOT_FOUND_STATUS)
          ? prev
          : {
              status: 'error',
              message: apiErrorCopy(err, t, {
                fallbackKey: 'projectTeam.errors.load',
                audience: API_ERROR_AUDIENCES.PRODUCER,
              }),
            },
      );
    }
  }, [id, t]);

  // The load error is said aloud: a live region on Android, an
  // announcement on iOS (which has no live regions), never both.
  const loadError = load.status === 'error' ? load.message : null;
  useEffect(() => {
    if (loadError && Platform.OS === 'ios') AccessibilityInfo.announceForAccessibility(loadError);
  }, [loadError]);

  useFocusEffect(
    useCallback(() => {
      void refresh();
    }, [refresh]),
  );

  const onRefresh = async () => {
    setRefreshing(true);
    await refresh();
    setRefreshing(false);
  };

  /** One write: busy while it runs; a standing refusal re-reads the team. */
  const run = async (write: () => Promise<void>, fallbackKey: string) => {
    if (busy) return;
    setBusy(true);
    try {
      await write();
    } catch (err) {
      toast.showServerError(projectTeamErrorMessage(err, t, fallbackKey));
      if (teamWriteNeedsRefresh(err)) void refresh();
    } finally {
      setBusy(false);
    }
  };

  // A write's result is newer than any read still in flight: drop those.
  const updateTeam = (next: (team: ProjectTeamView) => ProjectTeamView) => {
    readSeq.current += 1;
    setLoad((prev) => (prev.status === 'ready' ? { status: 'ready', team: next(prev.team) } : prev));
  };

  const permissionLabel = (permission: ProjectPermission) => t(`projectTeam.permission.${permission}`);

  // ---------------------------------------------------------------------------
  // Owner: members
  // ---------------------------------------------------------------------------

  const changeRole = (member: ProjectTeamMemberView, permission: ProjectMemberPermission) => {
    if (!id || permission === member.permission) return;
    void run(async () => {
      const updated = await updateProjectMember(id, member.userId, permission);
      updateTeam((team) => ({
        ...team,
        members: team.members.map((m) => (m.userId === updated.userId ? { ...m, ...updated } : m)),
      }));
      toast.showSuccess(t('projectTeam.roleChanged', { permission: permissionLabel(updated.permission) }));
    }, 'projectTeam.errors.update');
  };

  const confirmRemove = (member: ProjectTeamMemberView) => {
    confirmSheet.show({
      title: t('projectTeam.removeTitle', { name: isolate(member.name) }),
      message: t('projectTeam.removeBody'),
      actions: [
        {
          label: t('projectTeam.removeCta'),
          variant: 'destructive',
          onPress: () => {
            if (!id) return;
            void run(async () => {
              await removeProjectMember(id, member.userId);
              updateTeam((team) => ({ ...team, members: team.members.filter((m) => m.userId !== member.userId) }));
              toast.showInfo(t('projectTeam.removed'));
            }, 'projectTeam.errors.remove');
          },
        },
      ],
      cancelLabel: t('common.cancel'),
    });
  };

  const openMemberMenu = (member: ProjectTeamMemberView) => {
    confirmSheet.show({
      presentation: 'menu',
      title: member.name,
      message: t('projectTeam.memberMenuMessage'),
      actions: [
        ...MEMBER_PERMISSION_ORDER.map((permission) => ({
          label: permissionLabel(permission),
          variant: 'secondary' as const,
          selected: member.permission === permission,
          onPress: () => changeRole(member, permission),
        })),
        { label: t('projectTeam.removeCta'), variant: 'destructive' as const, onPress: () => confirmRemove(member) },
      ],
      cancelLabel: t('common.cancel'),
    });
  };

  // ---------------------------------------------------------------------------
  // Owner: invitations
  // ---------------------------------------------------------------------------

  const replaceInvite = (invite: ProjectInviteView) =>
    updateTeam((team) => ({
      ...team,
      invites: (team.invites ?? []).map((row) => (row.id === invite.id ? invite : row)),
    }));

  const confirmCancelInvite = (invite: ProjectInviteView) => {
    confirmSheet.show({
      title: t('projectTeam.cancelInviteTitle', { email: isolate(invite.email) }),
      message: t('projectTeam.cancelInviteBody'),
      actions: [
        {
          label: t('projectTeam.cancelInviteCta'),
          variant: 'destructive',
          onPress: () => {
            if (!id) return;
            void run(async () => {
              await revokeProjectInvite(id, invite.id);
              updateTeam((team) => ({ ...team, invites: (team.invites ?? []).filter((row) => row.id !== invite.id) }));
              toast.showInfo(t('projectTeam.inviteCancelled'));
            }, 'projectTeam.errors.cancelInvite');
          },
        },
      ],
      cancelLabel: t('projectTeam.keepInvite'),
    });
  };

  const openInviteMenu = (invite: ProjectInviteView) => {
    confirmSheet.show({
      presentation: 'menu',
      title: invite.email,
      actions: [
        {
          label: t('projectTeam.resendCta'),
          variant: 'secondary',
          onPress: () => {
            if (!id) return;
            void run(async () => {
              replaceInvite(await resendProjectInvite(id, invite.id));
              toast.showSuccess(t('projectTeam.resent'));
            }, 'projectTeam.errors.resend');
          },
        },
        { label: t('projectTeam.cancelInviteCta'), variant: 'destructive', onPress: () => confirmCancelInvite(invite) },
      ],
      cancelLabel: t('common.cancel'),
    });
  };

  // ---------------------------------------------------------------------------
  // Member: leave
  // ---------------------------------------------------------------------------

  const confirmLeave = () => {
    confirmSheet.show({
      title: t('projectTeam.leaveTitle'),
      message: t('projectTeam.leaveBody'),
      actions: [
        {
          label: t('projectTeam.leaveCta'),
          variant: 'destructive',
          onPress: () => {
            if (!id) return;
            void run(async () => {
              try {
                await leaveProject(id);
              } catch (err) {
                // Already off the team (removed meanwhile): the leave is done.
                if (!(err instanceof ApiError && err.status === NOT_FOUND_STATUS)) throw err;
              }
              toast.showInfo(t('projectTeam.left'));
              router.dismissTo('/(tabs)/projects' as Href);
            }, 'projectTeam.errors.leave');
          },
        },
      ],
      cancelLabel: t('common.cancel'),
    });
  };

  // ---------------------------------------------------------------------------
  // Render
  // ---------------------------------------------------------------------------

  if (load.status !== 'ready') {
    return (
      <ScreenShell>
        <View style={{ paddingHorizontal: space[4], paddingTop: space[2] }}>
          <ScreenHeader title={t('projectTeam.title')} onBack={back} />
        </View>
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: space[6] }}>
          {load.status === 'loading' ? (
            <ActivityIndicator color={theme.text.secondary} accessibilityLabel={t('common.loading')} />
          ) : (
            <Stack gap={3} style={{ alignItems: 'center' }}>
              <Text variant="callout" tone="secondary" align="center" accessibilityLiveRegion="polite">
                {load.message}
              </Text>
              {id ? (
                <Button
                  label={t('common.retry')}
                  variant="secondary"
                  size="md"
                  onPress={() => {
                    setLoad({ status: 'loading' });
                    void refresh();
                  }}
                />
              ) : null}
            </Stack>
          )}
        </View>
      </ScreenShell>
    );
  }

  const { team } = load;
  const canManage = projectPermissionAllows(team.myPermission, 'TEAM_MANAGE');
  const canLeave = projectPermissionAllows(team.myPermission, 'TEAM_LEAVE');
  const canInvite = canManage && teamHasRoom(team);
  const invites = canManage ? (team.invites ?? []) : [];
  const ownerIsMe = team.owner.userId === myUserId;

  return (
    <ScreenShell>
      <ScrollView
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
        <ScreenHeader
          title={t('projectTeam.title')}
          onBack={back}
          actions={
            canInvite ? (
              <RoundButton
                accessibilityLabel={t('projectTeam.inviteA11y')}
                onPress={() => setInviteOpen(true)}
                disabled={busy}
              >
                {({ color }) => <PlusGlyph size={PLUS_GLYPH} color={color} />}
              </RoundButton>
            ) : null
          }
        />

        <ListGroup
          footer={
            canManage
              ? t('projectTeam.placesUsed', { used: teamPlacesUsed(team), max: team.maxTeamSize })
              : undefined
          }
        >
          <PersonRow
            name={team.owner.name}
            logoUrl={team.owner.logoUrl}
            subtitle={ownerIsMe ? t('projectTeam.you') : undefined}
            permissionLabel={permissionLabel('OWNER')}
          />
          {team.members.map((member) => {
            const isMe = member.userId === myUserId;
            return (
              <PersonRow
                key={member.userId}
                name={member.name}
                logoUrl={member.logoUrl}
                subtitle={isMe ? t('projectTeam.you') : member.email}
                permissionLabel={permissionLabel(member.permission)}
                onPress={canManage && !busy ? () => openMemberMenu(member) : undefined}
              />
            );
          })}
        </ListGroup>

        {invites.length > 0 ? (
          <ListGroup header={t('projectTeam.invitesHeader')}>
            {invites.map((invite) => (
              <InviteRow
                key={invite.id}
                invite={invite}
                lang={lang}
                permissionLabel={permissionLabel(invite.permission)}
                onPress={inviteIsOpen(invite) && !busy ? () => openInviteMenu(invite) : undefined}
              />
            ))}
          </ListGroup>
        ) : null}

        <Text variant="footnote" tone="secondary" style={{ paddingHorizontal: space[4] }}>
          {canManage && team.members.length === 0 && invites.length === 0
            ? t('projectTeam.emptyHint')
            : t('projectTeam.actsForProject', { owner: isolate(team.owner.name) })}
        </Text>

        {canLeave ? (
          <Button
            label={t('projectTeam.leaveCta')}
            variant="destructive"
            size="md"
            fullWidth
            disabled={busy}
            onPress={confirmLeave}
          />
        ) : null}
      </ScrollView>

      {id && canManage ? (
        <InviteSheet
          visible={inviteOpen}
          projectId={id}
          onClose={() => setInviteOpen(false)}
          onStale={() => void refresh()}
          onInvited={(invite) => {
            updateTeam((current) => ({
              ...current,
              invites: [invite, ...(current.invites ?? []).filter((row) => row.id !== invite.id)],
            }));
            toast.showSuccess(t('projectTeam.inviteSheet.sent', { email: isolate(invite.email) }));
          }}
        />
      ) : null}
    </ScreenShell>
  );
}

/** A person on the team: logo or initials, name, a second line, the role. */
function PersonRow({
  name,
  logoUrl,
  subtitle,
  permissionLabel,
  onPress,
}: {
  name: string;
  logoUrl: string | null;
  subtitle?: string;
  permissionLabel: string;
  onPress?: () => void;
}) {
  return (
    <ListRow
      title={name}
      subtitle={subtitle}
      leading={<Avatar name={name} photoUrl={logoUrl} size={size.iconBox} />}
      trailing={<Tag label={permissionLabel} />}
      chevron={Boolean(onPress)}
      onPress={onPress}
      accessibilityLabel={[name, subtitle, permissionLabel].filter(Boolean).join(', ')}
    />
  );
}

/** An invitation: the email, then the role and where it stands. */
function InviteRow({
  invite,
  lang,
  permissionLabel,
  onPress,
}: {
  invite: ProjectInviteView;
  lang: 'en' | 'ar';
  permissionLabel: string;
  onPress?: () => void;
}) {
  const { t } = useTranslation();
  const state = inviteState(invite);
  const subtitle =
    state === 'pending'
      ? t('projectTeam.inviteExpires', { permission: permissionLabel, date: formatDayYear(invite.expiresAt, lang) })
      : state === 'expired'
        ? t('projectTeam.inviteExpired', { permission: permissionLabel })
        : t('projectTeam.inviteDeclined', { permission: permissionLabel });
  return <ListRow title={invite.email} subtitle={subtitle} chevron={Boolean(onPress)} onPress={onPress} />;
}
