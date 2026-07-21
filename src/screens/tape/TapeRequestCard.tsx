import * as ImagePicker from 'expo-image-picker';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, View } from 'react-native';

import {
  Button,
  Stack,
  Surface,
  Tag,
  type TagTone,
  Text,
  useToast,
} from '@/src/design/components';
import { space } from '@/src/design/tokens';
import { ApiError } from '@/src/lib/api';
import {
  cancelTapeRequest,
  declineTape,
  submitTape,
  TAPE_ERROR_CODES,
} from '@/src/lib/tape-client';
import { formatTapeDate, isTapeOverdue } from '@/src/lib/tape-dates';
import { uploadTapeVideo } from '@/src/lib/upload-tape';
import type { TapeRequestView } from '@/src/shared/dto/tape-request';
import { MEDIA_MAX_VIDEO_DURATION_MS } from '@/src/shared/dto/media';
import { TapeRequestStatuses, type TapeRequestStatus } from '@/src/shared/enums';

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

const STATUS_TONE: Record<TapeRequestStatus, TagTone> = {
  REQUESTED: 'accent',
  SUBMITTED: 'success',
  DECLINED: 'danger',
  CANCELLED: 'neutral',
};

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
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);

  const isRequested = request.status === TapeRequestStatuses.Requested;
  const overdue = isRequested && isTapeOverdue(request.dueAt);

  const handleActionError = (err: unknown, fallback: string) => {
    if (err instanceof ApiError && err.code === TAPE_ERROR_CODES.InvalidTransition) {
      toast.showInfo(t('tape.errors.stale'));
      onStale();
      return;
    }
    toast.showServerError(err instanceof ApiError ? err.message : fallback);
  };

  // ----- Producer: cancel ----------------------------------------------------

  const onCancelRequest = () => {
    Alert.alert(
      t('tape.cancelConfirmTitle'),
      t('tape.cancelConfirmBody'),
      [
        { text: t('tape.keepCta'), style: 'cancel' },
        {
          text: t('tape.cancelCta'),
          style: 'destructive',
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
    );
  };

  // ----- Talent: decline -----------------------------------------------------

  const onDecline = () => {
    Alert.alert(
      t('tape.declineConfirmTitle'),
      t('tape.declineConfirmBody'),
      [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('tape.declineCta'),
          style: 'destructive',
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
    );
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
      const uploaded = await uploadTapeVideo({
        uri: picked.uri,
        durationMs: picked.duration ?? undefined,
      });
      const updated = await submitTape(request.id, {
        tapeKey: uploaded.tapeKey,
        ...(uploaded.thumbKey !== null ? { thumbKey: uploaded.thumbKey } : {}),
        ...(uploaded.durationMs !== null ? { durationMs: uploaded.durationMs } : {}),
      });
      onUpdated(updated);
      toast.showInfo(t('tape.submitSuccess'));
    } catch (err) {
      handleActionError(err, t('tape.errors.submitFailed'));
    } finally {
      setUploading(false);
    }
  };

  // ----- Render --------------------------------------------------------------

  return (
    <Surface padding={4} radiusKey="lg" variant="solid">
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
            tone={STATUS_TONE[request.status]}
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
            {request.videoUrl ? (
              <TapeInlinePlayer
                videoUrl={request.videoUrl}
                thumbUrl={request.thumbUrl}
                durationMs={request.durationMs}
              />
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
          <Stack direction="row" gap={2}>
            <View style={{ flex: 1 }}>
              <Button
                label={uploading ? t('tape.uploading') : t('tape.submitCta')}
                variant="primary"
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
        ) : null}
      </Stack>
    </Surface>
  );
}
