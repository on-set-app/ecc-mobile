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

import { Button, Input, OptionRow, Stack, Text, useToast } from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { color, radius, space } from '@/src/design/tokens';
import { ApiError } from '@/src/lib/api';
import { createInvitation, INVITATION_ERROR_CODES } from '@/src/lib/invitation-client';
import { listOwnProjects } from '@/src/lib/project-client';
import { INVITATION_NOTE_MAX_LENGTH } from '@/src/shared/dto/invitation';
import type { ProjectStatus } from '@/src/shared/enums';
import { isolate } from '@/src/lib/bidi';

// =============================================================================
// InviteToApplySheet — producer invites a talent to apply to one of their
// open roles. Same bottom-sheet chrome as TalentSearchFilterSheet: scrim
// tap-to-close, grabber, ✕ / centered title header, scrollable body,
// sticky full-width CTA footer.
//
// Body: the producer's open roles (PUBLISHED projects, closedAt null),
// single-select, plus an optional note (server cap: 300 chars). Success
// and "already invited" both resolve with a toast + close — from the
// producer's seat those are equally final.
// =============================================================================

// Only roles on PUBLISHED projects are invitable — the backend rejects the
// rest with INVITATION_NOT_ALLOWED, so don't offer them.
const INVITABLE_PROJECT_STATUS: ProjectStatus = 'PUBLISHED';

interface OpenRoleOption {
  roleId: string;
  roleTitle: string;
  projectTitle: string;
}

type RolesLoad =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'ready'; roles: OpenRoleOption[] };

interface Props {
  visible: boolean;
  /** Talent profile id (route param of the profile being viewed). */
  talentId: string;
  /** Shown under the title so the producer knows who they're inviting. */
  talentName: string;
  onClose: () => void;
}

export function InviteToApplySheet({ visible, talentId, talentName, onClose }: Props) {
  const { t } = useTranslation();
  const theme = useTheme();
  const toast = useToast();

  const [rolesLoad, setRolesLoad] = useState<RolesLoad>({ status: 'loading' });
  const [selectedRoleId, setSelectedRoleId] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  const loadRoles = useCallback(async () => {
    setRolesLoad({ status: 'loading' });
    try {
      const projects = await listOwnProjects({ status: INVITABLE_PROJECT_STATUS });
      const roles = projects.flatMap((project) =>
        project.roles
          .filter((role) => role.closedAt === null)
          .map((role) => ({
            roleId: role.id,
            roleTitle: role.title,
            projectTitle: project.title,
          })),
      );
      setRolesLoad({ status: 'ready', roles });
    } catch {
      setRolesLoad({ status: 'error' });
    }
  }, []);

  // Re-seed on every open: fresh role list, cleared draft. The Modal stays
  // mounted across open/close so state would otherwise leak between talents.
  useEffect(() => {
    if (!visible) return;
    setSelectedRoleId(null);
    setNote('');
    setBusy(false);
    void loadRoles();
  }, [visible, loadRoles]);

  const handleSubmit = async () => {
    if (!selectedRoleId || busy) return;
    setBusy(true);
    try {
      await createInvitation({
        roleId: selectedRoleId,
        talentId,
        note: note.trim() || undefined,
      });
      toast.showSuccess(
        t('invitations.sendSuccess', {
          defaultValue: 'Invitation sent. {{name}} will be notified.',
          name: isolate(talentName),
        }),
      );
      onClose();
    } catch (err) {
      if (err instanceof ApiError && err.code === INVITATION_ERROR_CODES.Exists) {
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
                      onPress={() => void loadRoles()}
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
                    {rolesLoad.roles.map((role) => (
                      <OptionRow
                        key={role.roleId}
                        title={role.roleTitle}
                        subtitle={role.projectTitle}
                        selected={selectedRoleId === role.roleId}
                        onPress={() => setSelectedRoleId(role.roleId)}
                      />
                    ))}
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
