import * as ImagePicker from 'expo-image-picker';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import {
  Button,
  Stack,
  Surface,
  Tag,
  Text,
  useToast,
  useConfirmSheet,
} from '@/src/design/components';
import { tapeStatusTone } from '@/src/design/status-tones';
import { space } from '@/src/design/tokens';
import { ApiError } from '@/src/lib/api';
import {
  cancelTapeRequest,
  declineTape,
  submitTape,
  TAPE_ERROR_CODES,
} from '@/src/lib/tape-client';
import { formatDayYear } from '@/src/lib/date-format';
import { isTapeOverdue } from '@/src/lib/tape-dates';
import type { TapeViewer } from '@/src/lib/tape-reel';
import { dueText } from './tape-due';
import { uploadTapeVideo } from '@/src/lib/upload-tape';
import { resolveVideoDurationMs } from '@/src/lib/video-duration';
import type { TapeRequestView } from '@/src/shared/dto/tape-request';
import { MEDIA_MAX_VIDEO_DURATION_MS } from '@/src/shared/dto/media';
import { TapeRequestStatuses } from '@/src/shared/enums';
import { VerifiedMark } from '@/src/screens/search/RoleCard';

import { SlateCard } from './studio/SlateCard';
import { TapePosterTile } from './TapePosterTile';
import { TapeReelViewer } from './TapeReelViewer';
import { TapeSidesBlock } from './TapeSidesBlock';

// =============================================================================
// TapeRequestCard — Sprint 11 self-tape request, rendered on both seats.
// -----------------------------------------------------------------------------
// PRODUCER:
//   REQUESTED → brief + due date + "Cancel request" (confirm Alert)
//   SUBMITTED → poster tile (opens the full-screen reel viewer) + submitted date
//   DECLINED  → talent's reason (or a no-reason note)
//   CANCELLED → muted note
// TALENT:
//   REQUESTED → producer + role context, brief, due (overdue tint),
//               "Record / upload tape" (picker → ≤60s pre-check →
//               uploadTapeVideo → submitTape) and "Decline" (confirm Alert)
//   SUBMITTED → "Tape submitted" + the same poster tile
//
// ON-SET 2: one status Tag at the top trailing edge; the producer's
// verification is a check next to the name; the due date is a footnote, not
// a second tag. No uppercase eyebrows.
//
// Actions run in here; the host screen owns the list. `onUpdated` swaps the
// fresh view in, `onStale` fires on TAPE_REQUEST_INVALID_TRANSITION (the
// request changed under us — refetch the list to recover).
// =============================================================================

export type { TapeViewer };

interface Props {
  readonly request: TapeRequestView;
  readonly viewer: TapeViewer;
  /**
   * Every tape request on the application, so the viewer pages through all
   * delivered tapes (newest first). Defaults to this request alone.
   */
  readonly reelTapes?: readonly TapeRequestView[];
  readonly onUpdated: (updated: TapeRequestView) => void;
  /** The request changed server-side (409 invalid transition) — refetch. */
  readonly onStale: () => void;
}

export function TapeRequestCard({ request, viewer, reelTapes, onUpdated, onStale }: Props) {
  const { t, i18n } = useTranslation();
  const lang: 'en' | 'ar' = i18n.language === 'en' ? 'en' : 'ar';
  const router = useRouter();
  const toast = useToast();
  const confirmSheet = useConfirmSheet();
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [reelOpen, setReelOpen] = useState(false);

  const isRequested = request.status === TapeRequestStatuses.Requested;
  const overdue = isRequested && isTapeOverdue(request.dueAt);

  const handleActionError = (err: unknown, fallback: string) => {
    if (err instanceof ApiError && err.code === TAPE_ERROR_CODES.InvalidTransition) {
      toast.showWarning(t('tape.errors.stale'));
      onStale();
      return;
    }
    toast.showServerError(err instanceof ApiError ? err.message : fallback);
  };

  // ----- Producer: cancel ----------------------------------------------------

  const onCancelRequest = () => {
    confirmSheet.show({
      title: t('tape.cancelConfirmTitle'),
      message: t('tape.cancelConfirmBody'),
      cancelLabel: t('tape.keepCta'),
      actions: [
        {
          label: t('tape.cancelCta'),
          variant: 'destructive',
          onPress: () => {
            void (async () => {
              if (busy) return;
              setBusy(true);
              try {
                onUpdated(await cancelTapeRequest(request.id));
              } catch (err) {
                handleActionError(err, t('tape.errors.cancelFailed'));
              } finally {
                setBusy(false);
              }
            })();
          },
        },
      ],
    });
  };

  // ----- Talent: decline -----------------------------------------------------

  const onDecline = () => {
    confirmSheet.show({
      title: t('tape.declineConfirmTitle'),
      message: t('tape.declineConfirmBody'),
      cancelLabel: t('common.cancel'),
      actions: [
        {
          label: t('tape.declineCta'),
          variant: 'destructive',
          onPress: () => {
            void (async () => {
              if (busy) return;
              setBusy(true);
              try {
                onUpdated(await declineTape(request.id));
              } catch (err) {
                handleActionError(err, t('tape.errors.declineFailed'));
              } finally {
                setBusy(false);
              }
            })();
          },
        },
      ],
    });
  };

  // ----- Talent: pick → upload → submit --------------------------------------

  const onPickAndSubmit = async () => {
    if (uploading || busy) return;

    // Permission gate — same pattern as GalleryManager; web auto-grants.
    const perms = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (perms.status !== 'granted') {
      toast.showError(t('avatar.permissionDenied'));
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['videos'],
      videoMaxDuration: MEDIA_MAX_VIDEO_DURATION_MS / 1000,
    });
    if (result.canceled || result.assets.length === 0) return;
    const picked = result.assets[0];

    // Duration pre-check — reject BEFORE the upload, not after 100MB.
    if (picked.duration != null && picked.duration > MEDIA_MAX_VIDEO_DURATION_MS) {
      toast.showError(
        t('tape.tooLong', { seconds: MEDIA_MAX_VIDEO_DURATION_MS / 1000 }),
      );
      return;
    }

    setUploading(true);
    try {
      // The API requires the length; the web picker does not report it.
      const durationMs = await resolveVideoDurationMs(picked.uri, picked.duration);
      if (durationMs === null) {
        toast.showError(t('tape.errors.noDuration'));
        return;
      }
      if (durationMs > MEDIA_MAX_VIDEO_DURATION_MS) {
        toast.showError(t('tape.tooLong', { seconds: MEDIA_MAX_VIDEO_DURATION_MS / 1000 }));
        return;
      }
      const uploaded = await uploadTapeVideo({ uri: picked.uri, durationMs });
      const updated = await submitTape(request.id, {
        tapeKey: uploaded.tapeKey,
        ...(uploaded.thumbKey !== null ? { thumbKey: uploaded.thumbKey } : {}),
        durationMs,
      });
      onUpdated(updated);
      toast.showSuccess(t('tape.submitSuccess'));
    } catch (err) {
      handleActionError(err, t('tape.errors.submitFailed'));
    } finally {
      setUploading(false);
    }
  };

  // ----- Render --------------------------------------------------------------

  return (
    <Surface padding={4}>
      <Stack gap={3}>
        {/* Header: context line + status tag. */}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[1] }}>
          <Text
            variant={viewer === 'TALENT' ? 'subhead' : 'headline'}
            tone={viewer === 'TALENT' ? 'secondary' : 'primary'}
            numberOfLines={1}
            style={{ flexShrink: 1 }}
          >
            {viewer === 'TALENT'
              ? request.producer?.companyName ?? t('tape.unknownProducer')
              : t('tape.sectionTitle')}
          </Text>
          {viewer === 'TALENT' && request.producer?.verified ? (
            <VerifiedMark label={t('profile.verified')} size={14} />
          ) : null}
          <View style={{ flex: 1, minWidth: space[2] }} />
          <Tag
            label={t(`tape.status.${request.status}`, {
              defaultValue: request.status,
            })}
            tone={tapeStatusTone(request.status)}
            size="sm"
          />
        </View>

        {/* Talent seat: which role this tape is for. */}
        {viewer === 'TALENT' && request.role ? (
          <View style={{ gap: 2 }}>
            <Text variant="headline" numberOfLines={2} uiDirection>
              {request.role.title}
            </Text>
            <Text variant="subhead" tone="secondary" numberOfLines={1} uiDirection>
              {request.role.projectTitle}
            </Text>
          </View>
        ) : null}

        {/* Brief + sides + due date — for the open request on both seats. */}
        {isRequested ? (
          <>
            <Text variant="body" tone="primary">
              {request.instructions}
            </Text>
            {request.sides ? <TapeSidesBlock sides={request.sides} /> : null}
            {request.dueAt ? (
              <Text variant="footnote" tone={overdue ? 'danger' : 'secondary'}>
                {overdue
                  ? `${t('tape.overdue')} · ${dueText(request.dueAt, lang)}`
                  : t('tape.dueBy', { date: dueText(request.dueAt, lang) })}
              </Text>
            ) : null}
          </>
        ) : null}

        {/* SUBMITTED — poster tile + timestamp on both seats. */}
        {request.status === TapeRequestStatuses.Submitted ? (
          <Stack gap={3}>
            {/* The status tag above already says it was delivered; no
                second banner. ON-SET Phase 5: the slate sits ABOVE the tape so the
                producer reads who this is before pressing play — that is
                the whole point of replacing spoken slates. */}
            {request.slate ? <SlateCard slate={request.slate} /> : null}
            {/* Round 2 (W6): the tape plays full screen, reels-style, never
                inside the card. The viewer sends the producer's watched
                receipt when the tape actually starts playing. */}
            {request.videoUrl ? (
              <TapePosterTile
                thumbUrl={request.thumbUrl}
                durationMs={request.durationMs}
                onPress={() => setReelOpen(true)}
              />
            ) : null}
            {/* Expired tapes keep their row but lose their media. Say so,
                rather than rendering an empty frame. */}
            {!request.videoUrl && request.status === TapeRequestStatuses.Submitted ? (
              <Text variant="callout" tone="secondary">
                {t('tape.expired')}
              </Text>
            ) : null}
            {request.submittedAt ? (
              <Text variant="footnote" tone="secondary">
                {t('tape.submittedAtLabel', {
                  date: formatDayYear(request.submittedAt, lang),
                })}
              </Text>
            ) : null}
          </Stack>
        ) : null}

        {/* DECLINED — reason (producer cares most, shown to both). */}
        {request.status === TapeRequestStatuses.Declined ? (
          <Text variant="callout" tone="secondary">
            {request.declineReason
              ? t('tape.declinedReason', { reason: request.declineReason })
              : t('tape.declinedNoReason')}
          </Text>
        ) : null}

        {/* CANCELLED — muted note. */}
        {request.status === TapeRequestStatuses.Cancelled ? (
          <Text variant="footnote" tone="secondary">
            {t('tape.cancelledNote')}
          </Text>
        ) : null}

        {/* Actions on the open request. */}
        {isRequested && viewer === 'PRODUCER' ? (
          <Button
            label={t('tape.cancelCta')}
            variant="ghost"
            size="md"
            fullWidth
            disabled={busy}
            loading={busy}
            onPress={onCancelRequest}
          />
        ) : null}
        {isRequested && viewer === 'TALENT' ? (
          <Stack gap={2}>
            {/* ON-SET Phase 5: recording in the studio is now the primary
                path. The library import stays as a secondary route — some
                talent legitimately tape on a proper camera and transfer. */}
            <Button
              label={t('tape.recordCta')}
              variant="primary"
              size="md"
              fullWidth
              disabled={uploading || busy}
              onPress={() =>
                router.push({
                  pathname: '/tapes/record/[id]',
                  params: { id: request.id, applicationId: request.applicationId },
                })
              }
              accessibilityLabel={t('tape.recordA11y')}
            />
            <Stack direction="row" gap={2}>
              <View style={{ flex: 1 }}>
                <Button
                  label={uploading ? t('tape.uploading') : t('tape.submitCta')}
                  variant="secondary"
                  size="md"
                  fullWidth
                  disabled={uploading || busy}
                  loading={uploading}
                  onPress={() => void onPickAndSubmit()}
                  accessibilityLabel={t('tape.submitA11y')}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Button
                  label={t('tape.declineCta')}
                  variant="ghost"
                  size="md"
                  fullWidth
                  disabled={uploading || busy}
                  onPress={onDecline}
                  accessibilityLabel={t('tape.declineA11y')}
                />
              </View>
            </Stack>
          </Stack>
        ) : null}
      </Stack>

      <TapeReelViewer
        tapes={reelTapes ?? [request]}
        openTapeId={reelOpen ? request.id : null}
        viewer={viewer}
        onClose={() => setReelOpen(false)}
      />
    </Surface>
  );
}
