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
  markTapeWatched,
  TAPE_ERROR_CODES,
} from '@/src/lib/tape-client';
import { formatTapeDate, isTapeOverdue } from '@/src/lib/tape-dates';
import { uploadTapeVideo } from '@/src/lib/upload-tape';
import { resolveVideoDurationMs } from '@/src/lib/video-duration';
import type { TapeRequestView } from '@/src/shared/dto/tape-request';
import { MEDIA_MAX_VIDEO_DURATION_MS } from '@/src/shared/dto/media';
import { TapeRequestStatuses } from '@/src/shared/enums';

import { SlateCard } from './studio/SlateCard';
import { TapeInlinePlayer } from './TapeInlinePlayer';
import { TapeSidesBlock } from './TapeSidesBlock';

// =============================================================================
// TapeRequestCard — Sprint 11 self-tape request, rendered on both seats.
// -----------------------------------------------------------------------------
// PRODUCER:
//   REQUESTED → brief + due date + "Cancel request" (confirm Alert)
//   SUBMITTED → inline tape player + submitted date
//   DECLINED  → talent's reason (or a no-reason note)
//   CANCELLED → muted note
// TALENT:
//   REQUESTED → producer + role context, brief, due (overdue tint),
//               "Record / upload tape" (picker → ≤60s pre-check →
//               uploadTapeVideo → submitTape) and "Decline" (confirm Alert)
//   SUBMITTED → "Tape submitted" + the same inline player
//
// Actions run in here; the host screen owns the list. `onUpdated` swaps the
// fresh view in, `onStale` fires on TAPE_REQUEST_INVALID_TRANSITION (the
// request changed under us — refetch the list to recover).
// =============================================================================

export type TapeViewer = 'PRODUCER' | 'TALENT';

interface Props {
  readonly request: TapeRequestView;
  readonly viewer: TapeViewer;
  readonly onUpdated: (updated: TapeRequestView) => void;
  /** The request changed server-side (409 invalid transition) — refetch. */
  readonly onStale: () => void;
}

export function TapeRequestCard({ request, viewer, onUpdated, onStale }: Props) {
  const { t, i18n } = useTranslation();
  const lang: 'en' | 'ar' = i18n.language === 'en' ? 'en' : 'ar';
  const router = useRouter();
  const toast = useToast();
  const confirmSheet = useConfirmSheet();
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);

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
    <Surface padding={4} radiusKey="lg" variant="outlined">
      <Stack gap={3}>
        {/* Header: context line + status tag. */}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[2] }}>
          <Text
            variant="caption"
            tone="secondary"
            weight="600"
            numberOfLines={1}
            style={{ flexShrink: 1 }}
          >
            {viewer === 'TALENT'
              ? request.producer?.companyName ?? t('tape.unknownProducer')
              : t('tape.sectionTitle')}
          </Text>
          {viewer === 'TALENT' && request.producer?.verified ? (
            <Tag label={t('profile.verified')} tone="success" size="sm" />
          ) : null}
          <View style={{ flex: 1 }} />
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
            <Text variant="h3" tone="primary" weight="600" numberOfLines={1}>
              {request.role.title}
            </Text>
            <Text
              variant="caption"
              tone="tertiary"
              weight="600"
              style={{ letterSpacing: 0.6 }}
              numberOfLines={1}
            >
              {request.role.projectTitle.toUpperCase()}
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
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[2] }}>
                <Tag
                  label={
                    overdue
                      ? t('tape.overdue')
                      : t('tape.dueBy', {
                          date: formatTapeDate(request.dueAt, lang),
                        })
                  }
                  tone={overdue ? 'danger' : 'neutral'}
                  size="sm"
                />
                {overdue ? (
                  <Text variant="caption" tone="danger" numberOfLines={1}>
                    {formatTapeDate(request.dueAt, lang)}
                  </Text>
                ) : null}
              </View>
            ) : null}
          </>
        ) : null}

        {/* SUBMITTED — inline player + timestamp on both seats. */}
        {request.status === TapeRequestStatuses.Submitted ? (
          <Stack gap={2}>
            {viewer === 'TALENT' ? (
              <Text variant="body" tone="primary" weight="600">
                {t('tape.submittedBanner')}
              </Text>
            ) : null}
            {/* ON-SET Phase 5: the slate sits ABOVE the player so the
                producer reads who this is before pressing play — that is
                the whole point of replacing spoken slates. */}
            {request.slate ? <SlateCard slate={request.slate} /> : null}
            {request.videoUrl ? (
              <TapeInlinePlayer
                videoUrl={request.videoUrl}
                thumbUrl={request.thumbUrl}
                durationMs={request.durationMs}
                onFirstPlay={
                  viewer === 'PRODUCER'
                    ? () => {
                        // Best-effort receipt. A talent's "watched" badge is
                        // worth less than playback working, so a failure
                        // here is swallowed rather than surfaced.
                        void markTapeWatched(request.id).catch(() => {});
                      }
                    : undefined
                }
              />
            ) : null}
            {/* Expired tapes keep their row but lose their media. Say so,
                rather than rendering an empty frame. */}
            {!request.videoUrl && request.status === TapeRequestStatuses.Submitted ? (
              <Text variant="bodySm" tone="tertiary">
                {t('tape.expired')}
              </Text>
            ) : null}
            {request.submittedAt ? (
              <Text variant="caption" tone="tertiary">
                {t('tape.submittedAtLabel', {
                  date: formatTapeDate(request.submittedAt, lang),
                })}
              </Text>
            ) : null}
          </Stack>
        ) : null}

        {/* DECLINED — reason (producer cares most, shown to both). */}
        {request.status === TapeRequestStatuses.Declined ? (
          <Text variant="body" tone="secondary">
            {request.declineReason
              ? t('tape.declinedReason', { reason: request.declineReason })
              : t('tape.declinedNoReason')}
          </Text>
        ) : null}

        {/* CANCELLED — muted note. */}
        {request.status === TapeRequestStatuses.Cancelled ? (
          <Text variant="caption" tone="tertiary">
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
    </Surface>
  );
}
