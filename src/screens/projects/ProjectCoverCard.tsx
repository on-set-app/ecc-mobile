import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, View } from 'react-native';

import {
  Button,
  Stack,
  Surface,
  Text,
  useConfirmSheet,
  useToast,
} from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { radius } from '@/src/design/tokens';
import { ApiError } from '@/src/lib/api';
import { updateProject } from '@/src/lib/project-client';
import { projectSaveErrorMessages } from '@/src/lib/project-save-error';
import { UploadError } from '@/src/lib/upload-asset';
import { uploadProjectCover } from '@/src/lib/upload-cover';
import type { ProjectView } from '@/src/shared/dto/project';

// =============================================================================
// ProjectCoverCard — the one image a talent sees before they read anything.
// -----------------------------------------------------------------------------
// Editable on a DRAFT, REJECTED or live (PUBLISHED) project. The cover is
// moderated: on a live call a swap or removal sends the whole call back to
// review (QA 2026-11-02), so the card asks first. In review or closed it is
// locked, and says so rather than showing a disabled button.
// =============================================================================

const COVER_ASPECT = 16 / 9;
const PICKER_QUALITY = 0.85;

export interface ProjectCoverCardProps {
  project: ProjectView;
  onChanged: (updated: ProjectView) => void;
}

export function ProjectCoverCard({ project, onChanged }: ProjectCoverCardProps) {
  const { t } = useTranslation();
  const theme = useTheme();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  // Shown immediately so the producer sees their pick while the bytes move.
  const [preview, setPreview] = useState<string | null>(null);

  const isLive = project.status === 'PUBLISHED';
  const editable =
    project.status === 'DRAFT' || project.status === 'REJECTED' || isLive;
  const shown = preview ?? project.coverUrl;
  const confirmSheet = useConfirmSheet();

  /** On a live call, warn that the change sends it back to review. */
  const guard = (action: () => void) => {
    if (!isLive) {
      action();
      return;
    }
    confirmSheet.show({
      title: t('projects.new.liveEditConfirmTitle'),
      message: t('projects.cover.liveConfirmBody'),
      actions: [
        { label: t('projects.new.liveEditConfirmCta'), variant: 'primary', onPress: action },
      ],
      cancelLabel: t('common.cancel'),
    });
  };

  const pick = async () => {
    if (busy) return;
    const perms = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (perms.status !== 'granted') {
      toast.showError(t('avatar.permissionDenied'));
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: PICKER_QUALITY,
      allowsEditing: true,
      aspect: [16, 9],
    });
    if (result.canceled || result.assets.length === 0) return;

    const uri = result.assets[0].uri;
    setPreview(uri);
    setBusy(true);
    try {
      onChanged(await uploadProjectCover({ projectId: project.id, uri }));
    } catch (err) {
      // Drop the optimistic preview — leaving it up would tell the producer
      // the cover saved when it did not.
      setPreview(null);
      const lines = err instanceof ApiError ? projectSaveErrorMessages(err, t) : null;
      toast.showError(
        err instanceof UploadError
          ? err.message
          : (lines?.[0] ?? t('projects.cover.uploadFailed')),
      );
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const updated = await updateProject(project.id, { coverKey: null });
      setPreview(null);
      onChanged(updated);
    } catch {
      toast.showError(t('projects.cover.removeFailed'));
    } finally {
      setBusy(false);
    }
  };

  // Nothing to show and nothing to do: a published project that never got a
  // cover should not carry an empty frame forever.
  if (!editable && !shown) return null;

  return (
    <Surface padding={4} radiusKey="lg" variant="outlined">
      <Stack gap={3}>
        <Text variant="caption" tone="tertiary" weight="600" style={{ letterSpacing: 0.6 }}>
          {t('projects.cover.label').toUpperCase()}
        </Text>

        <View
          style={{
            width: '100%',
            aspectRatio: COVER_ASPECT,
            borderRadius: radius.md,
            overflow: 'hidden',
            backgroundColor: theme.chip,
            borderWidth: shown ? 0 : 1,
            borderColor: theme.border,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          {shown ? (
            <Image
              source={{ uri: shown }}
              style={{ width: '100%', height: '100%' }}
              contentFit="cover"
              cachePolicy="memory-disk"
              accessibilityLabel={t('projects.cover.label')}
            />
          ) : (
            <Text variant="caption" tone="tertiary">
              {t('projects.cover.empty')}
            </Text>
          )}
          {busy ? (
            <View
              style={{
                position: 'absolute',
                top: 0,
                left: 0,
                right: 0,
                bottom: 0,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: 'rgba(0,0,0,0.35)',
              }}
            >
              <ActivityIndicator color={theme.accent} />
            </View>
          ) : null}
        </View>

        {editable ? (
          <Stack direction="row" gap={2}>
            <View style={{ flex: 1 }}>
              <Button
                label={shown ? t('projects.cover.replace') : t('projects.cover.add')}
                variant="secondary"
                size="md"
                fullWidth
                disabled={busy}
                onPress={() => guard(() => void pick())}
              />
            </View>
            {shown ? (
              <Button
                label={t('projects.cover.remove')}
                variant="ghost"
                size="md"
                disabled={busy}
                onPress={() => guard(() => void remove())}
              />
            ) : null}
          </Stack>
        ) : (
          <Text variant="caption" tone="tertiary">
            {t('projects.cover.lockedHint')}
          </Text>
        )}
      </Stack>
    </Surface>
  );
}
