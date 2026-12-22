import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { FormMessage, FormSheet, Input, OptionRow, SheetSectionLabel, Stack, Text } from '@/src/design/components';
import { space } from '@/src/design/tokens';
import { MEMBER_PERMISSION_ORDER, projectTeamErrorMessage, teamWriteNeedsRefresh } from '@/src/lib/project-team';
import { inviteToProject } from '@/src/lib/project-team-client';
import { PROJECT_INVITE_EMAIL_MAX_LENGTH, PROJECT_INVITE_TTL_DAYS } from '@/src/shared/constants/project-team';
import { CreateProjectInviteInput, type ProjectInviteView } from '@/src/shared/dto/project-team';
import type { ProjectMemberPermission } from '@/src/shared/enums';

// =============================================================================
// Invite to project — the owner's form sheet on the team screen: the email,
// then the role, each with a line on what it can do. Cancel leading, Send
// trailing (on once the email reads as one and a role is picked). A refusal
// (already invited, already a member, the team full, a send cap) stays in the
// sheet so the email can be fixed; the sheet closes on success. A refusal
// that means the team on screen is stale (the team full, the caller's
// standing changed, the project gone) also asks the screen to read it again.
// =============================================================================

interface InviteSheetProps {
  visible: boolean;
  projectId: string;
  onClose: () => void;
  onInvited: (invite: ProjectInviteView) => void;
  onStale: () => void;
}

export function InviteSheet({ visible, projectId, onClose, onInvited, onStale }: InviteSheetProps) {
  const { t } = useTranslation();
  const [email, setEmail] = useState('');
  const [permission, setPermission] = useState<ProjectMemberPermission | null>(null);
  const [busy, setBusy] = useState(false);
  const [refusal, setRefusal] = useState<string | null>(null);

  const parsed = permission ? CreateProjectInviteInput.safeParse({ email, permission }) : null;
  const input = parsed?.success ? parsed.data : null;

  const close = () => {
    setEmail('');
    setPermission(null);
    setRefusal(null);
    onClose();
  };

  const send = async () => {
    if (!input || busy) return;
    setBusy(true);
    setRefusal(null);
    try {
      const invite = await inviteToProject(projectId, input);
      setBusy(false);
      onInvited(invite);
      close();
    } catch (err) {
      setRefusal(projectTeamErrorMessage(err, t, 'projectTeam.errors.invite'));
      setBusy(false);
      if (teamWriteNeedsRefresh(err)) onStale();
    }
  };

  return (
    <FormSheet
      visible={visible}
      title={t('projectTeam.inviteSheet.title')}
      onCancel={close}
      busy={busy}
      verb={{ label: t('projectTeam.inviteSheet.send'), onPress: () => void send(), disabled: !input }}
    >
      <FormMessage message={refusal} />
      <Input
        label={t('projectTeam.inviteSheet.emailLabel')}
        placeholder={t('projectTeam.inviteSheet.emailPlaceholder')}
        value={email}
        onChangeText={(next) => {
          setEmail(next);
          setRefusal(null);
        }}
        keyboardType="email-address"
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="email"
        textContentType="emailAddress"
        maxLength={PROJECT_INVITE_EMAIL_MAX_LENGTH}
        editable={!busy}
      />
      <Stack gap={2} accessibilityRole="radiogroup">
        <SheetSectionLabel label={t('projectTeam.inviteSheet.roleLabel')} />
        {MEMBER_PERMISSION_ORDER.map((option) => (
          <OptionRow
            key={option}
            title={t(`projectTeam.permission.${option}`)}
            subtitle={t(`projectTeam.permissionHint.${option}`)}
            selected={permission === option}
            disabled={busy}
            onPress={() => {
              setPermission(option);
              setRefusal(null);
            }}
          />
        ))}
      </Stack>
      <Text variant="footnote" tone="secondary" style={{ paddingHorizontal: space[4] }}>
        {t('projectTeam.inviteSheet.footnote', { count: PROJECT_INVITE_TTL_DAYS })}
      </Text>
    </FormSheet>
  );
}
