import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, RefreshControl, ScrollView, View } from 'react-native';

import {
  Avatar,
  Button,
  ScreenHeader,
  ScreenShell,
  Stack,
  Surface,
  Text,
  useConfirmSheet,
  useToast,
} from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { size, space } from '@/src/design/tokens';
import { ApiError } from '@/src/lib/api';
import { API_ERROR_AUDIENCES, apiErrorCopy } from '@/src/lib/api-error-copy';
import { isolate } from '@/src/lib/bidi';
import { formatDayYear } from '@/src/lib/date-format';
import { projectTeamErrorMessage } from '@/src/lib/project-team';
import { acceptProjectInvite, declineProjectInvite, listMyProjectInvites } from '@/src/lib/project-team-client';
import { safeBack } from '@/src/lib/safe-back';
import { PROJECT_TEAM_ERROR_CODES, type MyProjectInviteView } from '@/src/shared/dto/project-team';

// =============================================================================
// Project invitations (UX phase B6) — /project-invites.
// -----------------------------------------------------------------------------
// The invited producer's inbox: one card per pending invite (the project,
// who invited them and as what, what that role can do, when it runs out) with
// Accept and Decline. Accept joins and opens the project; Decline asks first.
// Reached from the PROJECT_TEAM_INVITE notice (its actionRoute) and from the
// Projects tab's invitations row. Invites go to the sign-in email, so until
// it is verified the list is empty and the screen says how to fix that.
// =============================================================================

type Load =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; emailVerified: boolean; items: MyProjectInviteView[] };

export function ProjectInvitesScreen() {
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

  const confirmDecline = (invite: MyProjectInviteView) => {
    confirmSheet.show({
      title: t('projectInvites.declineTitle'),
      message: t('projectInvites.declineBody', { owner: isolate(invite.ownerName) }),
      actions: [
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

  const header = (
    <ScreenHeader title={t('projectInvites.title')} onBack={() => safeBack(router, '/(tabs)/projects')} />
  );

  if (load.status !== 'ready') {
    return (
      <ScreenShell>
        <View style={{ paddingHorizontal: space[4], paddingTop: space[2] }}>{header}</View>
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: space[6] }}>
          {load.status === 'loading' ? (
            <ActivityIndicator color={theme.text.secondary} accessibilityLabel={t('common.loading')} />
          ) : (
            <Stack gap={3} style={{ alignItems: 'center' }}>
              <Text variant="callout" tone="secondary" align="center">
                {load.message}
              </Text>
              <Button
                label={t('common.retry')}
                variant="secondary"
                size="md"
                onPress={() => {
                  setLoad({ status: 'loading' });
                  void refresh();
                }}
              />
            </Stack>
          )}
        </View>
      </ScreenShell>
    );
  }

  const empty = !load.emailVerified
    ? { title: t('projectInvites.unverified'), body: t('projectInvites.unverifiedHint') }
    : load.items.length === 0
      ? { title: t('projectInvites.empty'), body: t('projectInvites.emptyHint') }
      : null;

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
        {header}
        {empty ? (
          <Stack gap={2} style={{ alignItems: 'center', paddingTop: space[10], paddingHorizontal: space[4] }}>
            <Text variant="title3" align="center">
              {empty.title}
            </Text>
            <Text variant="callout" tone="secondary" align="center">
              {empty.body}
            </Text>
          </Stack>
        ) : (
          load.items.map((invite) => (
            <InviteCard
              key={invite.id}
              invite={invite}
              lang={lang}
              busy={busyId === invite.id}
              disabled={busyId !== null}
              onAccept={() => accept(invite)}
              onDecline={() => confirmDecline(invite)}
            />
          ))
        )}
      </ScrollView>
    </ScreenShell>
  );
}

/** One invite: the project, who and as what, what that role does, the expiry. */
function InviteCard({
  invite,
  lang,
  busy,
  disabled,
  onAccept,
  onDecline,
}: {
  invite: MyProjectInviteView;
  lang: 'en' | 'ar';
  busy: boolean;
  disabled: boolean;
  onAccept: () => void;
  onDecline: () => void;
}) {
  const { t } = useTranslation();
  const permission = t(`projectTeam.permission.${invite.permission}`);
  const project = isolate(invite.projectTitle);
  return (
    <Surface padding={4}>
      <Stack gap={3}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[3] }}>
          <Avatar name={invite.ownerName} photoUrl={invite.ownerLogoUrl} size={size.iconBox} />
          <View style={{ flex: 1, gap: 2 }}>
            <Text variant="headline" numberOfLines={2}>
              {invite.projectTitle}
            </Text>
            <Text variant="subhead" tone="secondary">
              {t('projectInvites.invitedAs', { owner: isolate(invite.ownerName), permission })}
            </Text>
          </View>
        </View>
        <Text variant="footnote" tone="secondary">
          {`${t(`projectTeam.permissionHint.${invite.permission}`)} ${t('projectInvites.expires', {
            date: formatDayYear(invite.expiresAt, lang),
          })}`}
        </Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[2] }}>
          <Button
            label={t('projectInvites.accept')}
            variant="tinted"
            size="sm"
            loading={busy}
            disabled={disabled}
            onPress={onAccept}
            accessibilityLabel={t('projectInvites.acceptA11y', { project })}
          />
          <Button
            label={t('projectInvites.decline')}
            variant="ghost"
            size="sm"
            disabled={disabled}
            onPress={onDecline}
            accessibilityLabel={t('projectInvites.declineA11y', { project })}
          />
        </View>
      </Stack>
    </Surface>
  );
}
