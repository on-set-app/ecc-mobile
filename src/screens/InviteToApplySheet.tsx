import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { Button, Input, OptionRow, Stack, Tag, Text, useToast } from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { color, radius, space } from '@/src/design/tokens';
import { ApiError } from '@/src/lib/api';
import { createInvitation, INVITATION_ERROR_CODES } from '@/src/lib/invitation-client';
import { inviteRoleOptions, type InviteRoleOption } from '@/src/lib/invite-roles';
import { listOwnProjects, listOwnProjectStats } from '@/src/lib/project-client';
import { INVITATION_NOTE_MAX_LENGTH } from '@/src/shared/dto/invitation';
import type { ProjectStatus } from '@/src/shared/enums';
import { isolate } from '@/src/lib/bidi';

// =============================================================================
// InviteToApplySheet — producer invites a talent to apply to one of their
// open roles. Same bottom-sheet chrome as TalentSearchFilterSheet: scrim
// tap-to-close, grabber, ✕ / centered title header, scrollable body,
// sticky full-width CTA footer.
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
    <Modal
      visible={visible}
      animationType="slide"
      transparent
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <View style={{ flex: 1, justifyContent: 'flex-end' }}>
        {/* Scrim — tapping outside the sheet dismisses. */}
        <Pressable
          style={[StyleSheet.absoluteFill, { backgroundColor: color.scrim.strong }]}
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel={t('invitations.closeA11y', {
            defaultValue: 'Close invitation sheet',
          })}
        />
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
          <View
            style={{
              backgroundColor: theme.surface,
              borderTopLeftRadius: radius.lg,
              borderTopRightRadius: radius.lg,
              maxHeight: '88%',
              paddingBottom: Platform.OS === 'ios' ? space[8] : space[5],
            }}
          >
            {/* Grabber */}
            <View style={{ alignItems: 'center', paddingTop: space[2] }}>
              <View
                style={{
                  width: 36,
                  height: 4,
                  borderRadius: 2,
                  backgroundColor: theme.border,
                }}
              />
            </View>

            {/* Header: ✕ / centered title / spacer */}
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                paddingHorizontal: space[5],
                paddingTop: space[3],
                paddingBottom: space[3],
              }}
            >
              <Pressable
                onPress={onClose}
                hitSlop={10}
                accessibilityRole="button"
                accessibilityLabel={t('invitations.closeA11y', {
                  defaultValue: 'Close invitation sheet',
                })}
                style={{ width: 56, alignItems: 'flex-start' }}
              >
                <Svg width={18} height={18} viewBox="0 0 24 24" fill="none">
                  <Path
                    d="M6 6 L18 18 M18 6 L6 18"
                    stroke={theme.text.secondary}
                    strokeWidth={2}
                    strokeLinecap="round"
                  />
                </Svg>
              </Pressable>
              <Text variant="h3" tone="primary" weight="600" align="center" style={{ flex: 1 }}>
                {t('invitations.sheetTitle', { defaultValue: 'Invite to apply' })}
              </Text>
              <View style={{ width: 56 }} />
            </View>

            <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: theme.border }} />

            <ScrollView
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={{
                paddingHorizontal: space[5],
                paddingTop: space[4],
                paddingBottom: space[4],
              }}
            >
              <Stack gap={5}>
                <Text variant="body" tone="secondary">
                  {t('invitations.sheetSubtitle', {
                    defaultValue: 'Pick the role you want {{name}} to apply for.',
                    name: isolate(talentName),
                  })}
                </Text>

                {rolesLoad.status === 'loading' ? (
                  <View style={{ paddingVertical: space[6], alignItems: 'center' }}>
                    <ActivityIndicator color={theme.accent} />
                  </View>
                ) : rolesLoad.status === 'error' ? (
                  <Stack gap={3} style={{ alignItems: 'center', paddingVertical: space[4] }}>
                    <Text variant="body" tone="secondary" align="center">
                      {t('invitations.errors.rolesLoad', {
                        defaultValue: 'Could not load your roles.',
                      })}
                    </Text>
                    <Button
                      label={t('explore.retry')}
                      variant="secondary"
                      size="md"
                      onPress={loadRoles}
                    />
                  </Stack>
                ) : rolesLoad.roles.length === 0 ? (
                  <Stack gap={2} style={{ alignItems: 'center', paddingVertical: space[4] }}>
                    <Text variant="body" tone="primary" weight="600" align="center">
                      {t('invitations.noOpenRoles', {
                        defaultValue: 'No open roles to invite to.',
                      })}
                    </Text>
                    <Text variant="caption" tone="secondary" align="center">
                      {t('invitations.noOpenRolesHint', {
                        defaultValue:
                          'Publish a project with an open role first, then invite talents to it.',
                      })}
                    </Text>
                  </Stack>
                ) : (
                  <Stack gap={2}>
                    {rolesLoad.roles.map((role) => {
                      const isInvited = role.invited || invitedRoleIds.has(role.roleId);
                      return (
                        <OptionRow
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
                            isInvited ? (
                              <Tag label={t('invitations.invitedTag')} tone="neutral" size="sm" />
                            ) : undefined
                          }
                        />
                      );
                    })}
                  </Stack>
                )}

                <Stack gap={2}>
                  <Text
                    variant="caption"
                    tone="tertiary"
                    weight="600"
                    style={{ letterSpacing: 0.6 }}
                  >
                    {t('invitations.noteLabel', {
                      defaultValue: 'Note (optional)',
                    }).toUpperCase()}
                  </Text>
                  <Input
                    value={note}
                    onChangeText={setNote}
                    placeholder={t('invitations.notePlaceholder', {
                      defaultValue: 'Why they fit — the talent sees this with the invite.',
                    })}
                    multiline
                    numberOfLines={3}
                    maxLength={INVITATION_NOTE_MAX_LENGTH}
                  />
                </Stack>
              </Stack>
            </ScrollView>

            {/* Sticky footer CTA */}
            <View
              style={{
                paddingHorizontal: space[5],
                paddingTop: space[3],
                borderTopWidth: StyleSheet.hairlineWidth,
                borderTopColor: theme.border,
              }}
            >
              <Button
                label={t('invitations.sendCta', { defaultValue: 'Send invitation' })}
                variant="primary"
                size="lg"
                fullWidth
                loading={busy}
                disabled={!selectedRoleId || busy}
                onPress={() => void handleSubmit()}
              />
            </View>
          </View>
        </KeyboardAvoidingView>
      </View>
    </Modal>
  );
}
