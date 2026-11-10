import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, View } from 'react-native';

import { useConfirmSheet, useToast } from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { color, radius } from '@/src/design/tokens';
import { ApiError } from '@/src/lib/api';
import { updateProject } from '@/src/lib/project-client';
import { projectSaveErrorMessages } from '@/src/lib/project-save-error';
import { UploadError } from '@/src/lib/upload-asset';
import { uploadProjectCover } from '@/src/lib/upload-cover';
import type { ProjectView } from '@/src/shared/dto/project';

// =============================================================================
// ProjectCover — the one image a talent sees before they read anything.
// -----------------------------------------------------------------------------
// Editable on a DRAFT, REJECTED or live (PUBLISHED) project. The cover is
// moderated: on a live call a swap or removal sends the whole call back to
// review (QA 2026-11-02), so the card asks first. In review it is locked, and
// says so rather than showing a disabled button.
//
// ON-SET 2: the cover is media, so it leads the project screen with no card
// and no "COVER IMAGE" eyebrow; Add / Replace / Remove live in the project's
// "…" menu, never as buttons on the read view.
// =============================================================================

const COVER_ASPECT = 16 / 9;
const PICKER_QUALITY = 0.85;

export interface ProjectCoverControls {
  /** What to show: the optimistic pick, else the saved cover, else null. */
  shown: string | null;
  busy: boolean;
  /** Whether the server lets the cover change now (DRAFT, REJECTED, live). */
  editable: boolean;
  /** Pick and upload a new cover (asks first on a live call). */
  pick: () => void;
  /** Clear the cover (asks first on a live call). */
  remove: () => void;
}

/**
 * The cover's state and actions. The read view shows only the image; the
 * actions live in the project's "…" menu (ON-SET 2: no edit buttons on a
 * read view), so the screen owns the controls and passes them to both.
 */
export function useProjectCover(
  project: ProjectView | null,
  onChanged: (updated: ProjectView) => void,
): ProjectCoverControls {
  const { t } = useTranslation();
  const toast = useToast();
  const confirmSheet = useConfirmSheet();
  const [busy, setBusy] = useState(false);
  // Shown immediately so the producer sees their pick while the bytes move.
  const [preview, setPreview] = useState<string | null>(null);

  // Null while the screen is still loading: nothing to show or change. The
  // hook still runs so the screen can call it unconditionally.
  const status = project?.status;
  const isLive = status === 'PUBLISHED';
  const editable = status === 'DRAFT' || status === 'REJECTED' || isLive;
  const shown = preview ?? project?.coverUrl ?? null;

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
    if (busy || !project) return;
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
    if (busy || !project) return;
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

  return {
    shown,
    busy,
    editable,
    pick: () => guard(() => void pick()),
    remove: () => guard(() => void remove()),
  };
}

/** The cover as media: 16:9, no card, a spinner over it while uploading. */
export function ProjectCover({ cover }: { cover: ProjectCoverControls }) {
  const { t } = useTranslation();
  const theme = useTheme();
  if (!cover.shown) return null;
  return (
    <View
      style={{
        width: '100%',
        aspectRatio: COVER_ASPECT,
        borderRadius: radius.md,
        overflow: 'hidden',
        backgroundColor: theme.chip,
      }}
    >
      <Image
        source={{ uri: cover.shown }}
        style={{ width: '100%', height: '100%' }}
        contentFit="cover"
        cachePolicy="memory-disk"
        accessibilityLabel={t('projects.cover.label')}
      />
      {cover.busy ? (
        <View
          style={{
            position: 'absolute',
            top: 0,
            bottom: 0,
            start: 0,
            end: 0,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: color.scrim.strong,
          }}
        >
          <ActivityIndicator color={color.onMedia.primary} />
        </View>
      ) : null}
    </View>
  );
}
