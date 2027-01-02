import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, RefreshControl, ScrollView, View } from 'react-native';

import {
  ConfirmAnchor,
  EmptyState,
  ListGroup,
  ListRow,
  Notice,
  Stack,
  useConfirmSheet,
  useToast,
  useScrollUnderNavBar,
} from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { space } from '@/src/design/tokens';
import { ApiError } from '@/src/lib/api';
import { API_ERROR_AUDIENCES, apiErrorCopy } from '@/src/lib/api-error-copy';
import { isolate } from '@/src/lib/bidi';
import { formatDayYear } from '@/src/lib/date-format';
import { projectTeamErrorMessage } from '@/src/lib/project-team';
import { acceptProjectInvite, declineProjectInvite, listMyProjectInvites } from '@/src/lib/project-team-client';
import { ProjectPage, ProjectPageState } from '@/src/screens/projects/ProjectPage';
import { PROJECT_TEAM_ERROR_CODES, type MyProjectInviteView } from '@/src/shared/dto/project-team';

// =============================================================================
// Project invitations (UX phase B6) — /project-invites.
// -----------------------------------------------------------------------------
// The invited producer's inbox, in the design's invitations shape: one flush
// card of rows (send icon, "Project · Owner", "Editor · Expires …"). A row
// opens a sheet that says what the invitation allows, with Accept (joins and
// opens the project) and Decline.
// Reached from the PROJECT_TEAM_INVITE notice (its actionRoute) and from the
// Projects tab's invitations row. Invites go to the sign-in email, so until
// it is verified the list is empty and the screen says how to fix that.
// =============================================================================

type Load =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; emailVerified: boolean; items: MyProjectInviteView[] };

export function ProjectInvitesScreen() {
  const underNavBar = useScrollUnderNavBar();
  const { t, i18n } = useTranslation();
  const lang: 'en' | 'ar' = i18n.language === 'en' ? 'en' : 'ar';
  const theme = useTheme(lang);
  const router = useRouter();
  const toast = useToast();
  const confirmSheet = useConfirmSheet();

  const [load, setLoad] = useState<Load>({ status: 'loading' });
  const [refreshing, setRefreshing] = useState(false);
  // The invite whose answer is with the server; the others stay usable.
  const [busyId, setBusyId] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      const result = await listMyProjectInvites();
      setLoad({ status: 'ready', emailVerified: result.emailVerified, items: result.items });
    } catch (err) {
      setLoad((prev) =>
        prev.status === 'ready'
          ? prev
          : {
              status: 'error',
              message: apiErrorCopy(err, t, {
                fallbackKey: 'projectInvites.errors.load',
                audience: API_ERROR_AUDIENCES.PRODUCER,
              }),
            },
      );
    }
  }, [t]);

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

  const dropInvite = (inviteId: string) =>
    setLoad((prev) =>
      prev.status === 'ready' ? { ...prev, items: prev.items.filter((item) => item.id !== inviteId) } : prev,
    );

  /** A refused answer: the invite is no longer there to answer, so re-read. */
  const answer = async (invite: MyProjectInviteView, send: () => Promise<void>, fallbackKey: string) => {
    if (busyId) return;
    setBusyId(invite.id);
    try {
      await send();
    } catch (err) {
      toast.showServerError(projectTeamErrorMessage(err, t, fallbackKey));
      void refresh();
    } finally {
      setBusyId(null);
    }
  };

  const accept = (invite: MyProjectInviteView) =>
    void answer(
      invite,
      async () => {
        try {
          const project = await acceptProjectInvite(invite.id);
          toast.showSuccess(t('projectInvites.joined', { project: isolate(project.title) }));
        } catch (err) {
          // Already on the team (joined from another device): open it anyway.
          if (!(err instanceof ApiError && err.code === PROJECT_TEAM_ERROR_CODES.MemberExists)) throw err;
          toast.showInfo(t('projectInvites.alreadyMember'));
        }
        dropInvite(invite.id);
        router.replace({ pathname: '/projects/[id]', params: { id: invite.projectId } } as never);
      },
      'projectInvites.errors.accept',
    );

  // A row opens one sheet: what the invitation is (who, as what, what that
  // allows, when it runs out), then Accept or Decline. The sheet is the
  // confirmation, so Decline runs at once from it.
  const openInvite = (invite: MyProjectInviteView) => {
    if (busyId) return;
    const permission = t(`projectTeam.permission.${invite.permission}`);
    confirmSheet.show({
      anchor: `project-invite-${invite.id}`,
      title: invite.projectTitle,
      message: [
        t('projectInvites.invitedAs', { owner: isolate(invite.ownerName), permission }),
        t(`projectTeam.permissionHint.${invite.permission}`),
        t('projectInvites.expires', { date: formatDayYear(invite.expiresAt, lang) }),
      ].join(' '),
      actions: [
        { label: t('projectInvites.accept'), variant: 'primary', onPress: () => accept(invite) },
        {
          label: t('projectInvites.decline'),
          variant: 'destructive',
          onPress: () =>
            void answer(
              invite,
              async () => {
                await declineProjectInvite(invite.id);
                dropInvite(invite.id);
                toast.showInfo(t('projectInvites.declined'));
              },
              'projectInvites.errors.decline',
            ),
        },
      ],
      cancelLabel: t('common.cancel'),
    });
  };

  const title = t('projectInvites.title');

  if (load.status !== 'ready') {
    return (
      <ProjectPage title={title} backFallback="/(tabs)/projects">
        {load.status === 'loading' ? (
          <ProjectPageState error={null} errorTitle={title} />
        ) : (
          <View style={{ paddingHorizontal: space[4], paddingTop: space[2] }}>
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
          </View>
        )}
      </ProjectPage>
    );
  }

  return (
    <ProjectPage title={title} backFallback="/(tabs)/projects" underNavBar>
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
        {!load.emailVerified ? (
          <Stack gap={3}>
            <EmptyState message={t('projectInvites.unverified')} />
            <Notice message={t('projectInvites.unverifiedHint')} />
          </Stack>
        ) : load.items.length === 0 ? (
          <EmptyState message={t('projectInvites.emptyHint')} />
        ) : (
          <ListGroup>
            {load.items.map((invite) => {
              const permission = t(`projectTeam.permission.${invite.permission}`);
              const rowTitle = [isolate(invite.projectTitle), isolate(invite.ownerName)].join(' · ');
              const subtitle = [
                permission,
                t('projectInvites.expiresShort', { date: formatDayYear(invite.expiresAt, lang) }),
              ].join(' · ');
              return (
                <ConfirmAnchor key={invite.id} id={`project-invite-${invite.id}`}>
                  <ListRow
                    icon="paperplane"
                    title={rowTitle}
                    subtitle={subtitle}
                    disabled={busyId !== null}
                    trailing={busyId === invite.id ? <ActivityIndicator color={theme.text.secondary} /> : undefined}
                    onPress={() => openInvite(invite)}
                    accessibilityLabel={`${rowTitle}, ${subtitle}`}
                  />
                </ConfirmAnchor>
              );
            })}
          </ListGroup>
        )}
      </ScrollView>
    </ProjectPage>
  );
}
