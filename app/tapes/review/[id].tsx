import { useVideoPlayer, VideoView } from 'expo-video';
import { useLocalSearchParams, useRouter } from 'expo-router';
import {
  useCallback,
  useMemo,
  useState,
} from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { Button, Stack, Surface, Text, useConfirmSheet, useToast } from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { radius, space } from '@/src/design/tokens';
import { ApiError } from '@/src/lib/api';
import { submitTape, TAPE_ERROR_CODES } from '@/src/lib/tape-client';
import { clearRequest, deleteTake, listTakes, type Take } from '@/src/lib/take-store';
import { uploadTapeVideo } from '@/src/lib/upload-tape';
import { resolveVideoDurationMs } from '@/src/lib/video-duration';
import { formatTakeClock } from '@/src/screens/tape/studio/recording-limits';
import { SlateCard } from '@/src/screens/tape/studio/SlateCard';
import type { TapeSlateSnapshot } from '@/src/shared/dto/tape-request';

// =============================================================================
// Self-tape studio — review & send (ON-SET Phase 5).
// -----------------------------------------------------------------------------
// The talent picks one of their local takes, sees the slate the producer
// will see, and sends. Sending is the only step that touches the network.
//
// The local takes are cleared ONLY after the server has confirmed the
// submit. If the upload fails the takes must still be there — a failed
// send that also destroys the performance is unforgivable.
// =============================================================================

export default function ReviewTakeScreen() {
  const { id, applicationId } = useLocalSearchParams<{
    id: string;
    applicationId?: string;
  }>();
  const { t } = useTranslation();
  const theme = useTheme();
  const router = useRouter();
  const toast = useToast();
  const confirmSheet = useConfirmSheet();

  const [takes, setTakes] = useState<Take[]>(() => listTakes(id));
  const [selectedId, setSelectedId] = useState<string | null>(
    () => listTakes(id).at(-1)?.id ?? null,
  );
  const [sending, setSending] = useState(false);
  const [slate, setSlate] = useState<TapeSlateSnapshot | null>(null);

  const selected = useMemo(
    () => takes.find((take) => take.id === selectedId) ?? null,
    [takes, selectedId],
  );

  const player = useVideoPlayer(selected?.uri ?? null, (p) => {
    p.loop = false;
  });

  const refresh = useCallback(() => {
    const next = listTakes(id);
    setTakes(next);
    setSelectedId((current) =>
      next.some((take) => take.id === current) ? current : (next.at(-1)?.id ?? null),
    );
  }, [id]);

  // The initial state already reads the takes; re-read only when the
  // request id changes (adjusted during render, not in an effect).
  const [loadedId, setLoadedId] = useState(id);
  if (loadedId !== id) {
    setLoadedId(id);
    refresh();
  }

  const onDelete = useCallback(
    (takeId: string) => {
      confirmSheet.show({
        title: t('tapes.review.deleteTitle'),
        message: t('tapes.review.deleteBody'),
        cancelLabel: t('common.cancel'),
        actions: [
          {
            label: t('common.delete'),
            variant: 'destructive',
            onPress: () => {
              deleteTake(id, takeId);
              refresh();
            },
          },
        ],
      });
    },
    [confirmSheet, id, refresh, t],
  );

  const onSend = useCallback(async () => {
    if (!selected || sending) return;
    setSending(true);
    try {
      // The API requires the length; a take whose length is unknown (web
      // import) is measured from the file first.
      const durationMs = await resolveVideoDurationMs(selected.uri, selected.durationMs);
      if (durationMs === null) {
        toast.showError(t('tape.errors.noDuration'));
        return;
      }
      const uploaded = await uploadTapeVideo({ uri: selected.uri, durationMs });
      const updated = await submitTape(id, {
        tapeKey: uploaded.tapeKey,
        ...(uploaded.thumbKey ? { thumbKey: uploaded.thumbKey } : {}),
        durationMs,
      });
      setSlate(updated.slate);
      // Confirmed by the server — only now is it safe to drop the takes.
      clearRequest(id);
      toast.showSuccess(t('tapes.review.sent'));
      router.replace('/(tabs)/tapes');
    } catch (err) {
      const code = err instanceof ApiError ? err.code : undefined;
      const message =
        code === TAPE_ERROR_CODES.InvalidTransition
          ? t('tapes.review.stale')
          : t('tapes.review.sendFailed');
      toast.showError(message);
    } finally {
      setSending(false);
    }
  }, [id, router, selected, sending, t, toast]);

  const goRecord = useCallback(() => {
    router.push({ pathname: '/tapes/record/[id]', params: { id, applicationId } });
  }, [applicationId, id, router]);

  if (takes.length === 0) {
    return (
      <Stack gap={4} style={styles.empty}>
        <Text variant="h1">{t('tapes.review.emptyTitle')}</Text>
        <Text variant="body" tone="tertiary">
          {t('tapes.review.emptyBody')}
        </Text>
        <Button label={t('tapes.review.recordFirst')} onPress={goRecord} />
      </Stack>
    );
  }

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <Stack gap={4}>
        {selected ? (
          <View style={styles.playerWrap}>
            <VideoView
              player={player}
              style={styles.player}
              nativeControls
              contentFit="contain"
            />
          </View>
        ) : null}

        {/* Take rail */}
        <Stack gap={2}>
          <Text variant="label">
            {t('tapes.review.takes', { count: takes.length })}
          </Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            <View style={styles.rail}>
              {takes.map((take, index) => {
                const isSelected = take.id === selectedId;
                return (
                  <Pressable
                    key={take.id}
                    accessibilityRole="button"
                    accessibilityState={{ selected: isSelected }}
                    accessibilityLabel={t('tapes.review.takeN', { n: index + 1 })}
                    onPress={() => setSelectedId(take.id)}
                    onLongPress={() => onDelete(take.id)}
                    style={[
                      styles.take,
                      { borderColor: theme.border },
                      isSelected && { borderColor: theme.accent, borderWidth: 2 },
                    ]}
                  >
                    <Text variant="label">
                      {t('tapes.review.takeN', { n: index + 1 })}
                    </Text>
                    <Text variant="bodySm" tone="tertiary">
                      {formatTakeClock(Math.round(take.durationMs / 1000))}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </ScrollView>
          <Text variant="bodySm" tone="tertiary">
            {t('tapes.review.longPressHint')}
          </Text>
        </Stack>

        {/* The slate the producer will see. Before sending we have no
            server-built slate, so this is only shown after a submit
            round-trip — we never fabricate one client-side. */}
        {slate ? (
          <SlateCard slate={slate} preview />
        ) : (
          <Surface style={styles.slateNote}>
            <Text variant="bodySm" tone="tertiary">
              {t('tapes.review.slateNote')}
            </Text>
          </Surface>
        )}

        <Stack gap={2}>
          <Button
            label={sending ? t('tapes.review.sending') : t('tapes.review.send')}
            onPress={() => void onSend()}
            disabled={!selected || sending}
          />
          <Button
            label={t('tapes.review.newTake')}
            variant="secondary"
            onPress={goRecord}
            disabled={sending}
          />
        </Stack>
      </Stack>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: space[4] },
  empty: { padding: space[6], flex: 1, justifyContent: 'center' },
  playerWrap: {
    borderRadius: radius.lg,
    overflow: 'hidden',
    backgroundColor: '#000',
  },
  player: { width: '100%', aspectRatio: 9 / 16, maxHeight: 420 },
  rail: { flexDirection: 'row', gap: space[2] },
  take: {
    paddingHorizontal: space[3],
    paddingVertical: space[2],
    borderRadius: radius.md,
    borderWidth: 1,
    minWidth: 84,
  },
  slateNote: { padding: space[3], borderRadius: radius.md },
});
