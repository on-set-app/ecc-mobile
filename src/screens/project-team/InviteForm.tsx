import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { Button, FormMessage, Input, Section, Segment, Stack, Text } from '@/src/design/components';
import { space } from '@/src/design/tokens';
import { MEMBER_PERMISSION_ORDER, projectTeamErrorMessage, teamWriteNeedsRefresh } from '@/src/lib/project-team';
import { inviteToProject } from '@/src/lib/project-team-client';
import { PROJECT_INVITE_EMAIL_MAX_LENGTH, PROJECT_INVITE_TTL_DAYS } from '@/src/shared/constants/project-team';
import { CreateProjectInviteInput, type ProjectInviteView } from '@/src/shared/dto/project-team';
import type { ProjectMemberPermission } from '@/src/shared/enums';

// =============================================================================
// Invite collaborator — the owner's form on the team screen, as the design
// draws it: the email, the permission (Editor first, with a line on what it
// can do), and "Send invite". The email is checked when Send is pressed, one
// message under the field. A refusal (already invited, already a member, the
// team full, a send cap) shows above the button; the form clears on success.
// A refusal that means the team on screen is stale (the team full, the
// caller's standing changed, the project gone) asks the screen to read it
// again.
// =============================================================================

interface InviteFormProps {
  projectId: string;
  onInvited: (invite: ProjectInviteView) => void;
  onStale: () => void;
}

export function InviteForm({ projectId, onInvited, onStale }: InviteFormProps) {
  const { t } = useTranslation();
  const [email, setEmail] = useState('');
  const [permission, setPermission] = useState<ProjectMemberPermission>(MEMBER_PERMISSION_ORDER[0]);
  const [busy, setBusy] = useState(false);
  const [emailError, setEmailError] = useState<string | null>(null);
  const [refusal, setRefusal] = useState<string | null>(null);

  const send = async () => {
    if (busy) return;
    const parsed = CreateProjectInviteInput.safeParse({ email, permission });
    if (!parsed.success) {
      setEmailError(t(email.trim() ? 'projectTeam.inviteSheet.emailInvalid' : 'projectTeam.inviteSheet.emailRequired'));
      return;
    }
    setBusy(true);
    setRefusal(null);
    try {
      const invite = await inviteToProject(projectId, parsed.data);
      setBusy(false);
      setEmail('');
      onInvited(invite);
    } catch (err) {
      setRefusal(projectTeamErrorMessage(err, t, 'projectTeam.errors.invite'));
      setBusy(false);
      if (teamWriteNeedsRefresh(err)) onStale();
    }
  };

  return (
    <Section title={t('projectTeam.inviteSheet.title')}>
      <Stack gap={3}>
        <Input
            label={t('projectTeam.inviteSheet.emailLabel')}
            placeholder={t('projectTeam.inviteSheet.emailPlaceholder')}
            value={email}
            onChangeText={(next) => {
              setEmail(next);
              setEmailError(null);
              setRefusal(null);
            }}
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="email"
            textContentType="emailAddress"
            maxLength={PROJECT_INVITE_EMAIL_MAX_LENGTH}
            editable={!busy}
            returnKeyType="send"
            onSubmitEditing={() => void send()}
            error={emailError ?? undefined}
          />
        <Stack gap={2}>
          <Text variant="subhead" weight="600">
            {t('projectTeam.inviteSheet.roleLabel')}
          </Text>
          <Segment<ProjectMemberPermission>
            value={permission}
            onChange={(next) => {
              setPermission(next);
              setRefusal(null);
            }}
            options={MEMBER_PERMISSION_ORDER.map((option) => ({
              value: option,
              label: t(`projectTeam.permission.${option}`),
            }))}
          />
          <Text variant="footnote" tone="secondary" style={{ paddingHorizontal: space[1] }}>
            {t(`projectTeam.permissionHint.${permission}`)}
          </Text>
        </Stack>
        <FormMessage message={refusal} />
        <Button
          label={t('projectTeam.inviteSheet.send')}
          variant="primary"
          size="lg"
          fullWidth
          loading={busy}
          disabled={busy}
          onPress={() => void send()}
        />
        <Text variant="footnote" tone="secondary" style={{ paddingHorizontal: space[1] }}>
          {t('projectTeam.inviteSheet.footnote', { count: PROJECT_INVITE_TTL_DAYS })}
        </Text>
      </Stack>
    </Section>
  );
}
