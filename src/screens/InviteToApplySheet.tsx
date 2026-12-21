import { useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Pressable, View } from 'react-native';

import { FormMessage, FormSheet, Input, ListGroup, Stack, Text, useToast } from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { MIN_TOUCH_TARGET, size, space } from '@/src/design/tokens';
import { ApiError } from '@/src/lib/api';
import { isolate } from '@/src/lib/bidi';
import { createInvitation } from '@/src/lib/invitation-client';
import {
  groupInviteRolesByProject,
  invitationRefusalKey,
  invitedWhen,
  isInviteRoleSelectable,
  type InviteRolesLoad,
} from '@/src/lib/invite-roles';
import { INVITATION_NOTE_MAX_LENGTH, type InviteRoleItem } from '@/src/shared/dto/invitation';
import { RadioListRow } from '@/src/screens/casting/CastingBits';

// =============================================================================
// InviteToApplySheet — producer invites a talent to apply to one of their
// open roles. A form sheet (R-22): Cancel / "Invite to apply" / Send. UI/UX
// step 4b: one line names who the role is for, each project is a titled
// group of its roles, and the footnote says the talent decides whether to
// apply and that a role already applied to or invited to can't be picked.
//
// The roles come from GET /invitations/roles (owned by the profile screen,
// which also uses them for its "Applied" state), grouped by project in
// server order. Opening the sheet fetches them again; if there is still no
// list, the sheet says so inline with a Retry. Each row says how this talent relates to it:
//   NONE     selectable (radio)
//   APPLIED  "Applied · View" — View opens the application; not selectable
//   INVITED  "Invited Mon"; not selectable
// A refusal (403 INVITATION_NOT_ALLOWED + reason, or an old 409) is said in
// its own words inside the sheet, and the list is fetched again so the row
// shows its new state.
// =============================================================================

const PRESSED_OPACITY = 0.6;

interface Props {
  visible: boolean;
  /** Talent profile id (route param of the profile being viewed). */
  talentId: string;
  /** Used in the success and refusal copy. */
  talentName: string;
  /** Never the 404 "hidden" state: the screen does not mount the sheet then. */
  roles: Exclude<InviteRolesLoad, { status: 'hidden' }>;
  /** Fetches the roles again; resolves false when that failed (the old list stays). */
  onReloadRoles: () => Promise<boolean>;
  onClose: () => void;
}

export function InviteToApplySheet({ visible, talentId, talentName, roles, onReloadRoles, onClose }: Props) {
  const { t, i18n } = useTranslation();
  const lang: 'en' | 'ar' = i18n.language === 'en' ? 'en' : 'ar';
  const toast = useToast();
  const router = useRouter();
  const theme = useTheme();

  const [selectedRoleId, setSelectedRoleId] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  // State updates land a render later; a second tap on Send must not.
  const sendingRef = useRef(false);
  const [refusal, setRefusal] = useState<string | null>(null);

  // Re-seed on every open: cleared draft. The Modal stays mounted across
  // open/close so state would otherwise leak between talents. The reset
  // happens while rendering (adjust-on-change); the refetch is the effect.
  const [wasVisible, setWasVisible] = useState(visible);
  if (wasVisible !== visible) {
    setWasVisible(visible);
    if (visible) {
      setSelectedRoleId(null);
      setNote('');
      setBusy(false);
      setRefusal(null);
    }
  }
  useEffect(() => {
    // Quietly fresh on open: the list on screen may be minutes old.
    if (visible) void onReloadRoles();
  }, [visible, onReloadRoles]);

  // A pick that a refetch turned into APPLIED / INVITED (or removed) is dropped.
  const items = roles.status === 'ready' ? roles.data.items : [];
  const selected = items.find((r) => r.roleId === selectedRoleId && isInviteRoleSelectable(r)) ?? null;
  const groups = groupInviteRolesByProject(items);
  const name = isolate(talentName);

  const handleSubmit = async () => {
    if (!selected || busy || sendingRef.current) return;
    sendingRef.current = true;
    setBusy(true);
    setRefusal(null);
    try {
      await createInvitation({ roleId: selected.roleId, talentId, note: note.trim() || undefined });
      toast.showSuccess(t('invitations.sendSuccess', { name }));
      void onReloadRoles();
      sendingRef.current = false;
      onClose();
    } catch (err) {
      const key = err instanceof ApiError ? invitationRefusalKey(err) : null;
      if (key) {
        setRefusal(t(key, { name }));
        setSelectedRoleId(null);
        await onReloadRoles();
      } else {
        toast.showServerError(err instanceof ApiError ? err.message : t('invitations.errors.sendFailed'));
      }
      sendingRef.current = false;
      setBusy(false);
    }
  };

  const openApplication = (applicationId: string) => {
    onClose();
    router.push({ pathname: '/applications/[id]', params: { id: applicationId } } as never);
  };

  return (
    <FormSheet
      visible={visible}
      title={t('invitations.sheetTitle')}
      onCancel={onClose}
      scrimLabel={t('invitations.closeA11y')}
      busy={busy}
      verb={{
        label: t('invitations.sendVerb'),
        onPress: () => void handleSubmit(),
        disabled: !selected,
        busy,
      }}
    >
      <Text variant="callout" tone="secondary">
        {t('invitations.sheetSubtitle', { name })}
      </Text>
      <FormMessage message={refusal} />

      {roles.status === 'loading' ? (
        <View style={{ paddingVertical: space[6], alignItems: 'center' }}>
          <ActivityIndicator color={theme.text.secondary} />
        </View>
      ) : roles.status === 'error' ? (
        <FormMessage
          message={t('invitations.errors.rolesLoad')}
          action={{ label: t('explore.retry'), onPress: () => void onReloadRoles() }}
        />
      ) : groups.length === 0 ? (
        <Stack gap={1} style={{ alignItems: 'center', paddingVertical: space[4] }}>
          <Text variant="headline" align="center">
            {t('invitations.noOpenRoles')}
          </Text>
          <Text variant="footnote" tone="secondary" align="center">
            {t('invitations.noOpenRolesHint')}
          </Text>
        </Stack>
      ) : (
        <Stack gap={4}>
          {groups.map((group) => (
            <ListGroup key={group.projectId} header={group.projectTitle}>
              {group.roles.map((role) =>
                isInviteRoleSelectable(role) ? (
                  <RadioListRow
                    key={role.roleId}
                    title={role.roleTitle}
                    selected={selected?.roleId === role.roleId}
                    onPress={() => setSelectedRoleId(role.roleId)}
                  />
                ) : (
                  <TakenRoleRow key={role.roleId} role={role} lang={lang} onViewApplication={openApplication} />
                ),
              )}
            </ListGroup>
          ))}
          <Text variant="footnote" tone="secondary" style={{ paddingHorizontal: space[4] }}>
            {t('invitations.roles.footnote')}
          </Text>
        </Stack>
      )}

      <Stack gap={2}>
        <Input
          label={t('invitations.noteLabel')}
          value={note}
          onChangeText={setNote}
          placeholder={t('invitations.notePlaceholder')}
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

/**
 * A role this talent already applied to or was invited to: shown so the
 * producer sees it, never pickable. The row tells a screen reader why;
 * "View" is a button of its own.
 */
function TakenRoleRow({
  role,
  lang,
  onViewApplication,
}: {
  role: InviteRoleItem;
  lang: 'en' | 'ar';
  onViewApplication: (applicationId: string) => void;
}) {
  const { t } = useTranslation();
  const applicationId = role.relation === 'APPLIED' ? role.applicationId : null;
  const when = role.invitedAt ? invitedWhen(role.invitedAt, lang) : null;
  const status =
    role.relation === 'APPLIED'
      ? t('invitations.roles.applied')
      : when
        ? t(when.kind === 'weekday' ? 'invitations.roles.invitedOnWeekday' : 'invitations.roles.invitedOnDate', {
            date: when.text,
          })
        : t('invitations.invitedTag');
  const roleTitle = isolate(role.roleTitle);
  const a11yLabel =
    role.relation === 'APPLIED'
      ? t('invitations.roles.appliedA11y', { role: roleTitle })
      : t('invitations.roles.invitedA11y', { role: roleTitle, status });

  return (
    <View
      style={{
        minHeight: size.row,
        flexDirection: 'row',
        alignItems: 'center',
        gap: space[2],
        paddingHorizontal: space[4],
        paddingVertical: space[1],
      }}
    >
      <View
        accessible
        accessibilityRole="radio"
        accessibilityLabel={a11yLabel}
        accessibilityState={{ checked: false, disabled: true }}
        style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: space[3] }}
      >
        <Text variant="rowTitle" tone="secondary" style={{ flex: 1 }}>
          {role.roleTitle}
        </Text>
        <Text variant="subhead" tone="secondary">
          {applicationId ? `${status} ·` : status}
        </Text>
      </View>
      {applicationId ? (
        <Pressable
          onPress={() => onViewApplication(applicationId)}
          accessibilityRole="button"
          accessibilityLabel={t('invitations.roles.viewA11y', { role: roleTitle })}
          style={({ pressed }) => ({
            minHeight: MIN_TOUCH_TARGET,
            minWidth: MIN_TOUCH_TARGET,
            alignItems: 'center',
            justifyContent: 'center',
            opacity: pressed ? PRESSED_OPACITY : 1,
          })}
        >
          <Text variant="subhead" tone="accent" weight="600">
            {t('invitations.roles.view')}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}
